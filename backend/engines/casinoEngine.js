
"use strict";

/**
 * BLOXIO CASINO ENGINE
 * CommonJS | PostgreSQL | Provably Fair | Transaction-safe Ledger
 *
 * Required migration:
 * Create casino_seeds table and its constraints before deployment.
 */

const crypto = require("crypto");

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const risk = require("../core/riskEngine");
const ws = require("../ws/wsHub");
const ai = require("../core/aiEngine");
const whale = require("../core/whaleTracker");
const config = require("../config");

const HOUSE_EDGE = 0.01;
const MAX_PAYOUT = "1000000";
const ASSET = "BX";
const SCALE = 10n ** 18n;
const MAX_BET = String(config.trading?.maxBet ?? 500);
const MAX_WIN = String(config.trading?.maxWin ?? 5000);

// ============================================================
// DECIMAL ARITHMETIC
// ============================================================

function toUnits(value, name = "amount") {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    throw new Error(`invalid_${name}`);
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(`invalid_${name}`);
  }

  const text = String(value).trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(text)) {
    throw new Error(`invalid_${name}`);
  }

  const [whole, fraction = ""] = text.split(".");
  const padded = fraction.padEnd(18, "0");

  return BigInt(whole) * SCALE + BigInt(padded);
}

function fromUnits(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;

  const whole = absolute / SCALE;
  const fraction = (absolute % SCALE)
    .toString()
    .padStart(18, "0")
    .replace(/0+$/, "");

  const result = fraction
    ? `${whole}.${fraction}`
    : whole.toString();

  return negative ? `-${result}` : result;
}

function multiplyUnits(amount, multiplier) {
  const multiplierUnits = toUnits(
    Number(multiplier).toFixed(18),
    "multiplier"
  );

  return (amount * multiplierUnits) / SCALE;
}

function finiteNumber(value, name) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(`invalid_${name}`);
  }

  return number;
}

function validateUserId(userId) {
  const id = String(userId ?? "");

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error("authentication_required");
  }

  if (!Number.isSafeInteger(Number(id))) {
    throw new Error("invalid_user_id");
  }

  return id;
}

// ============================================================
// PROVABLY FAIR RNG
// ============================================================

function hmac(serverSeed, clientSeed, nonce) {
  return crypto
    .createHmac("sha256", serverSeed)
    .update(`${clientSeed}:${nonce}`)
    .digest("hex");
}

function rng({ serverSeed, clientSeed, nonce }) {
  if (
    typeof serverSeed !== "string" ||
    !serverSeed ||
    typeof clientSeed !== "string" ||
    !clientSeed ||
    !Number.isSafeInteger(Number(nonce)) ||
    Number(nonce) < 0
  ) {
    throw new Error("invalid_fairness_state");
  }

  // 13 hexadecimal digits = 52 bits.
  const hash = hmac(
    serverSeed,
    clientSeed,
    Number(nonce)
  );

  const value = BigInt(`0x${hash.slice(0, 13)}`);
  const max = (1n << 52n) - 1n;

  return Number(value) / Number(max);
}

// ============================================================
// GAME LOGIC
// ============================================================

function play({ game, r, data = {} }) {
  if (!Number.isFinite(r) || r < 0 || r > 1) {
    throw new Error("invalid_random_value");
  }

  switch (game) {
    case "coinflip": {
      if (!["heads", "tails"].includes(data.side)) {
        throw new Error("invalid_coinflip_side");
      }

      const result = r >= 0.5 ? "heads" : "tails";

      return {
        result,
        win: result === data.side,
        multiplier: 2 * (1 - HOUSE_EDGE)
      };
    }

    case "dice": {
      const target = data.target == null
        ? 50
        : finiteNumber(data.target, "target");

      if (target <= 0 || target >= 100) {
        throw new Error("invalid_dice_target");
      }

      const rawRoll = r * 100;
      const roll = Number(rawRoll.toFixed(2));

      return {
        result: roll,
        win: rawRoll > target,
        multiplier:
          (100 / (100 - target)) * (1 - HOUSE_EDGE)
      };
    }

    case "crash": {
      const cashout = finiteNumber(data.cashout, "cashout");

      if (cashout < 1.01 || cashout > 1000) {
        throw new Error("invalid_cashout");
      }

      const crash = r >= 1
        ? 1000
        : Math.min(1000, 1 / (1 - r));

      const result = Number(crash.toFixed(2));

      return {
        result,
        win: crash >= cashout,
        multiplier: cashout * (1 - HOUSE_EDGE)
      };
    }

    default:
      throw new Error("unsupported_game");
  }
}

// ============================================================
// RISK VALIDATION
// ============================================================

async function checkRisk(userId, wager) {
  const amount = Number(fromUnits(wager));

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("invalid_bet");
  }

  const maxBet = Number(MAX_BET);

  if (!Number.isFinite(maxBet) || maxBet <= 0) {
    throw new Error("invalid_risk_configuration");
  }

  if (amount > maxBet) {
    throw new Error("BET_LIMIT_EXCEEDED");
  }

  if (typeof risk.getUserRisk === "function") {
    const score = await risk.getUserRisk(userId);

    if (score > 5 && amount > maxBet / 2) {
      throw new Error("BET_LIMIT_EXCEEDED");
    }
  }

  const dailyLimit = Number(
    config.trading?.maxDailyBet ?? 10000
  );

  if (!Number.isFinite(dailyLimit) || dailyLimit <= 0) {
    throw new Error("invalid_daily_limit_configuration");
  }

  const result = await db.query(
    `SELECT COALESCE(SUM(bet), 0) AS total
       FROM casino_sessions
      WHERE user_id = $1
        AND created_at >= NOW() - INTERVAL '1 day'`,
    [userId]
  );

  const dailyTotal = Number(result.rows[0]?.total || 0);

  if (dailyTotal + amount > dailyLimit) {
    throw new Error("DAILY_LIMIT_EXCEEDED");
  }
}

// ============================================================
// SAFE POST-COMMIT SIDE EFFECTS
// ============================================================

function safeSideEffect(label, callback) {
  return Promise.resolve()
    .then(callback)
    .catch(error => {
      console.error(
        `[CasinoEngine] ${label} failed after commit:`,
        error.message
      );

      return null;
    });
}

// ============================================================
// GAME PROCESSING
// ============================================================

async function processGame({
  userId,
  game,
  bet,
  data = {}
}) {
  userId = validateUserId(userId);

  if (
    typeof game !== "string" ||
    !["coinflip", "dice", "crash"].includes(game)
  ) {
    throw new Error("unsupported_game");
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error("invalid_game_data");
  }

  const wager = toUnits(bet, "bet");

  if (wager <= 0n) {
    throw new Error("invalid_bet");
  }

  await checkRisk(userId, wager);

  const cacheKey = `casino:seed:${userId}`;

  const committed = await db.transaction(async client => {
    // Create the seed record once per user.
    await client.query(
      `INSERT INTO casino_seeds
        (user_id, server_seed, client_seed, nonce)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [
        userId,
        crypto.randomBytes(32).toString("hex"),
        crypto.randomBytes(16).toString("hex")
      ]
    );

    // Serialize concurrent wagers for the same user.
    const seedResult = await client.query(
      `SELECT server_seed, client_seed, nonce
         FROM casino_seeds
        WHERE user_id = $1
        FOR UPDATE`,
      [userId]
    );

    if (!seedResult.rows.length) {
      throw new Error("casino_seed_unavailable");
    }

    const row = seedResult.rows[0];

    const state = {
      serverSeed: row.server_seed,
      clientSeed: row.client_seed,
      nonce: Number(row.nonce)
    };

    if (
      !Number.isSafeInteger(state.nonce) ||
      state.nonce < 0
    ) {
      throw new Error("invalid_fairness_nonce");
    }

    const randomValue = rng(state);

    const gameResult = play({
      game,
      r: randomValue,
      data
    });

    let payout = gameResult.win
      ? multiplyUnits(wager, gameResult.multiplier)
      : 0n;

    const payoutLimit = toUnits(MAX_PAYOUT, "max_payout");

    if (payout > payoutLimit) {
      payout = payoutLimit;
    }

    const payoutText = fromUnits(payout);
    const payoutNumber = Number(payoutText);

    if (!Number.isFinite(payoutNumber) || payout < 0n) {
      throw new Error("invalid_payout");
    }

    if (typeof risk.checkWin === "function") {
      risk.checkWin(payoutNumber);
    }

    if (payoutNumber > Number(MAX_WIN)) {
      throw new Error("WIN_LIMIT_EXCEEDED");
    }

    // Both ledger operations use the same PostgreSQL transaction.
    await ledger.debit({
      userId,
      asset: ASSET,
      amount: fromUnits(wager),
      reason: "casino_bet",
      tx: client
    });

    if (payout > 0n) {
      await ledger.credit({
        userId,
        asset: ASSET,
        amount: payoutText,
        reason: "casino_win",
        tx: client
      });
    }

    const serverSeedHash = crypto
      .createHash("sha256")
      .update(state.serverSeed)
      .digest("hex");

    await client.query(
      `INSERT INTO casino_sessions
        (
          user_id,
          game,
          bet,
          payout,
          multiplier,
          result,
          server_seed_hash,
          server_seed,
          client_seed,
          nonce,
          created_at
        )
       VALUES
        ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, NOW())`,
      [
        userId,
        game,
        fromUnits(wager),
        payoutText,
        gameResult.multiplier.toFixed(18),
        JSON.stringify({
          result: gameResult.result,
          win: gameResult.win
        }),
        serverSeedHash,
        state.serverSeed,
        state.clientSeed,
        state.nonce
      ]
    );

    await client.query(
      `UPDATE casino_seeds
          SET nonce = nonce + 1
        WHERE user_id = $1`,
      [userId]
    );

    return {
      state,
      gameResult,
      payout: payoutText,
      nonce: state.nonce,
      serverSeedHash
    };
  });

  // Redis is only a cache; PostgreSQL remains authoritative.
  await safeSideEffect(
    "seed cache invalidation",
    () => redis.delCache(cacheKey)
  );

  const payoutNumber = Number(committed.payout);
  const betNumber = Number(fromUnits(wager));

  await Promise.all([
    safeSideEffect(
      "AI memory",
      () => ai.recordGame({
        userId,
        game,
        bet: betNumber,
        payout: payoutNumber
      })
    ),

    safeSideEffect(
      "whale tracking",
      () => whale.track({
        userId,
        game,
        bet: betNumber,
        payout: payoutNumber
      })
    ),

    safeSideEffect(
      "casino realtime event",
      () => ws.publish("casino", {
        type: "game",
        user: userId,
        game,
        bet: betNumber,
        payout: payoutNumber
      })
    ),

    payoutNumber >= betNumber * 10
      ? safeSideEffect(
          "big win event",
          () => ws.publish("casino", {
            type: "big_win",
            user: userId,
            game,
            payout: payoutNumber
          })
        )
      : Promise.resolve()
  ]);

  return {
    game,
    result: committed.gameResult.result,
    win: committed.gameResult.win,
    bet: fromUnits(wager),
    payout: committed.payout,
    multiplier: committed.gameResult.multiplier,
    nonce: committed.nonce,
    serverSeedHash: committed.serverSeedHash,
    clientSeed: committed.state.clientSeed
  };
}

// ============================================================
// SERVER SEED ROTATION
// ============================================================

async function rotateSeed(userId) {
  userId = validateUserId(userId);

  const newServerSeed = crypto.randomBytes(32).toString("hex");
  const newClientSeed = crypto.randomBytes(16).toString("hex");

  const previous = await db.transaction(async client => {
    const result = await client.query(
      `SELECT server_seed, client_seed, nonce
         FROM casino_seeds
        WHERE user_id = $1
        FOR UPDATE`,
      [userId]
    );

    if (!result.rows.length) {
      throw new Error("casino_seed_unavailable");
    }

    const oldState = result.rows[0];

    await client.query(
      `UPDATE casino_seeds
          SET server_seed = $1,
              client_seed = $2,
              nonce = 0
        WHERE user_id = $3`,
      [newServerSeed, newClientSeed, userId]
    );

    return oldState;
  });

  await safeSideEffect(
    "seed cache invalidation",
    () => redis.delCache(`casino:seed:${userId}`)
  );

  return {
    success: true,
    revealedServerSeed: previous.server_seed,
    previousClientSeed: previous.client_seed,
    previousNonce: Number(previous.nonce),
    newServerSeedHash: crypto
      .createHash("sha256")
      .update(newServerSeed)
      .digest("hex"),
    newClientSeed
  };
}

// ============================================================
// FAIRNESS VERIFICATION
// ============================================================

function verify({ serverSeed, clientSeed, nonce }) {
  if (
    typeof serverSeed !== "string" ||
    !serverSeed ||
    typeof clientSeed !== "string" ||
    !clientSeed
  ) {
    throw new Error("invalid_fairness_seeds");
  }

  const n = Number(nonce);

  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error("invalid_fairness_nonce");
  }

  return rng({
    serverSeed,
    clientSeed,
    nonce: n
  });
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  processGame,
  rotateSeed,
  verify,
  play,
  rng
};
