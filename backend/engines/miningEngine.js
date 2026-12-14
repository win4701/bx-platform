
"use strict";

const db = require("../database");
const ledger = require("../core/ledger");
const economy = require("../core/bxEconomy");

/* =========================================================
   BXS MINING ENGINE
   Compatible with schema.sql mining_sessions
========================================================= */

const INTERVAL_MS = 30_000;
const MAX_PER_TICK = "3";
const REWARD_RATE = "0.0002";
const MAX_HASHRATE = 1000;
const MIN_HASHRATE = 1;

const STATUS = Object.freeze({
  ACTIVE: "active",
  COMPLETED: "completed",
  CANCELLED: "cancelled"
});

let scheduler = null;
let processing = false;

/* =========================================================
   ERRORS / VALIDATION
========================================================= */

function miningError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function normalizeUserId(value) {
  const id = String(value ?? "");

  if (
    !/^[1-9]\d*$/.test(id) ||
    !Number.isSafeInteger(Number(id))
  ) {
    throw miningError("invalid_user_id");
  }

  return id;
}

function normalizeHashrate(value) {
  if (
    (typeof value !== "number" &&
      typeof value !== "string") ||
    !/^(?:[1-9]\d{0,3})(?:\.\d{1,8})?$/.test(
      String(value)
    )
  ) {
    throw miningError("invalid_hashrate");
  }

  const rate = Number(value);

  if (
    !Number.isFinite(rate) ||
    rate < MIN_HASHRATE ||
    rate > MAX_HASHRATE
  ) {
    throw miningError("hashrate_out_of_range");
  }

  return String(value);
}

/* =========================================================
   DECIMAL ARITHMETIC — 18 DIGITS
========================================================= */

const SCALE = 10n ** 18n;

function toUnits(value) {
  const text = String(value);

  if (
    !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(text)
  ) {
    throw miningError("invalid_decimal");
  }

  const [whole, fraction = ""] = text.split(".");

  return (
    BigInt(whole) * SCALE +
    BigInt(fraction.padEnd(18, "0") || "0")
  );
}

function fromUnits(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;

  const whole = absolute / SCALE;

  const fraction = String(
    absolute % SCALE
  )
    .padStart(18, "0")
    .replace(/0+$/, "");

  const result = fraction
    ? `${whole}.${fraction}`
    : String(whole);

  return negative ? `-${result}` : result;
}

function addDecimal(a, b) {
  return fromUnits(toUnits(a) + toUnits(b));
}

function subtractDecimal(a, b) {
  return fromUnits(toUnits(a) - toUnits(b));
}

function multiplyDecimal(a, b) {
  return fromUnits(
    (toUnits(a) * toUnits(b)) / SCALE
  );
}

function minDecimal(a, b) {
  return toUnits(a) <= toUnits(b)
    ? String(a)
    : String(b);
}

function maxZero(value) {
  return toUnits(value) > 0n
    ? String(value)
    : "0";
}

/* =========================================================
   REWARD CALCULATION
   Cumulative reward is calculated from started_at.
   Already-paid reward is stored in mining_sessions.reward.
========================================================= */

function calculateDueReward({
  power,
  elapsedSeconds,
  alreadyRewarded
}) {
  const elapsed = maxZero(
    String(elapsedSeconds)
  );

  const target = multiplyDecimal(
    multiplyDecimal(
      String(power),
      REWARD_RATE
    ),
    elapsed
  );

  const due = maxZero(
    subtractDecimal(
      target,
      String(alreadyRewarded || "0")
    )
  );

  return minDecimal(due, MAX_PER_TICK);
}

/* =========================================================
   START MINING
   Contract: startMining(userId, hashRate)
========================================================= */

async function startMining(userId, hashRate) {
  userId = normalizeUserId(userId);
  hashRate = normalizeHashrate(hashRate);

  return db.transaction(async (tx) => {
    await tx.query(
      `
        SELECT pg_advisory_xact_lock(
          hashtext($1)::bigint
        )
      `,
      [`bloxio:mining:user:${userId}`]
    );

    const active = await tx.query(
      `
        SELECT id
        FROM mining_sessions
        WHERE user_id = $1
          AND status = $2
        LIMIT 1
        FOR UPDATE
      `,
      [userId, STATUS.ACTIVE]
    );

    if (active.rows.length) {
      throw miningError("already_mining");
    }

    const inserted = await tx.query(
      `
        INSERT INTO mining_sessions (
          user_id,
          power,
          reward,
          status,
          started_at,
          created_at
        )
        VALUES (
          $1,
          $2::numeric,
          0,
          'active',
          NOW(),
          NOW()
        )
        RETURNING *
      `,
      [userId, hashRate]
    );

    return inserted.rows[0];
  });
}

/* =========================================================
   PROCESS ONE SESSION
   Reward credit and session update are atomic.
========================================================= */

async function processSession(sessionId) {
  return db.transaction(async (tx) => {
    const locked = await tx.query(
      `
        SELECT
          id,
          user_id,
          power,
          reward,
          status,
          EXTRACT(
            EPOCH FROM (NOW() - started_at)
          ) AS elapsed_seconds
        FROM mining_sessions
        WHERE id = $1
          AND status = 'active'
        FOR UPDATE SKIP LOCKED
      `,
      [sessionId]
    );

    if (!locked.rows.length) {
      return null;
    }

    const session = locked.rows[0];

    const due = calculateDueReward({
      power: String(session.power),
      elapsedSeconds: String(
        session.elapsed_seconds || "0"
      ),
      alreadyRewarded: String(
        session.reward || "0"
      )
    });

    if (toUnits(due) <= 0n) {
      return null;
    }

    /* Daily reward limit */

    const dailyCap = String(
      economy.CONFIG.miningDailyCap
    );

    const daily = await tx.query(
      `
        SELECT COALESCE(
          SUM(amount),
          0
        )::text AS total
        FROM wallet_transactions
        WHERE user_id = $1
          AND asset = 'BX'
          AND reason = 'mining_reward'
          AND created_at >=
            NOW() - INTERVAL '1 day'
      `,
      [session.user_id]
    );

    const alreadyPaidToday = String(
      daily.rows[0].total || "0"
    );

    const remainingDaily = maxZero(
      subtractDecimal(
        dailyCap,
        alreadyPaidToday
      )
    );

    const reward = minDecimal(
      due,
      remainingDaily
    );

    if (toUnits(reward) <= 0n) {
      return {
        sessionId: session.id,
        userId: String(session.user_id),
        amount: "0",
        capped: true
      };
    }

    /* BX supply protection */

    await tx.query(
      `
        SELECT pg_advisory_xact_lock(
          hashtext($1)::bigint
        )
      `,
      ["bloxio:mining:bx-supply"]
    );

    const supply = await tx.query(
      `
        SELECT COALESCE(
          SUM(balance),
          0
        )::text AS total
        FROM wallet_balances
        WHERE asset = 'BX'
      `
    );

    const currentSupply = String(
      supply.rows[0].total || "0"
    );

    const maxSupply = String(
      economy.MAX_SUPPLY
    );

    const remainingSupply = maxZero(
      subtractDecimal(
        maxSupply,
        currentSupply
      )
    );

    const payable = minDecimal(
      reward,
      remainingSupply
    );

    if (toUnits(payable) <= 0n) {
      return {
        sessionId: session.id,
        userId: String(session.user_id),
        amount: "0",
        supplyCapped: true
      };
    }

    /* Atomic wallet credit */

    await ledger.credit({
      userId: String(session.user_id),
      asset: "BX",
      amount: payable,
      reason: "mining_reward",
      tx
    });

    /* Atomic session update */

    const updatedReward = addDecimal(
      String(session.reward || "0"),
      payable
    );

    await tx.query(
      `
        UPDATE mining_sessions
        SET reward = $1::numeric
        WHERE id = $2
      `,
      [updatedReward, session.id]
    );

    return {
      sessionId: session.id,
      userId: String(session.user_id),
      amount: payable,
      totalReward: updatedReward
    };
  });
}

/* =========================================================
   PROCESS ACTIVE SESSIONS
========================================================= */

async function processMining() {
  if (processing) {
    return {
      skipped: true,
      reason: "already_processing"
    };
  }

  processing = true;

  try {
    const result = await db.query(
      `
        SELECT id
        FROM mining_sessions
        WHERE status = 'active'
        ORDER BY id ASC
        LIMIT 500
      `
    );

    const rewards = [];

    for (const row of result.rows) {
      try {
        const reward = await processSession(
          row.id
        );

        if (
          reward &&
          toUnits(reward.amount) > 0n
        ) {
          rewards.push(reward);

          sendWS(reward.userId, {
            type: "mining_reward",
            amount: reward.amount,
            totalReward: reward.totalReward
          });
        }
      } catch (error) {
        console.error(
          `[Mining] Session ${row.id} failed:`,
          error.message
        );
      }
    }

    return {
      processed: rewards.length,
      rewards
    };
  } finally {
    processing = false;
  }
}

/* =========================================================
   STOP MINING
========================================================= */

async function stopMining(userId) {
  userId = normalizeUserId(userId);

  return db.transaction(async (tx) => {
    const result = await tx.query(
      `
        UPDATE mining_sessions
        SET
          status = 'cancelled',
          ended_at = NOW()
        WHERE user_id = $1
          AND status = 'active'
        RETURNING *
      `,
      [userId]
    );

    if (!result.rows.length) {
      return {
        success: false,
        stopped: false,
        reason: "active_session_not_found"
      };
    }

    return {
      success: true,
      stopped: true,
      session: result.rows[0]
    };
  });
}

/* =========================================================
   MINING STATUS
========================================================= */

async function getMiningStatus(userId) {
  userId = normalizeUserId(userId);

  const result = await db.query(
    `
      SELECT
        id,
        user_id,
        power,
        reward,
        status,
        started_at,
        ended_at,
        created_at,
        CASE
          WHEN status = 'active'
          THEN EXTRACT(
            EPOCH FROM (NOW() - started_at)
          )
          ELSE 0
        END AS elapsed_seconds
      FROM mining_sessions
      WHERE user_id = $1
      ORDER BY id DESC
      LIMIT 1
    `,
    [userId]
  );

  return result.rows[0] || null;
}

/* =========================================================
   WEBSOCKET
========================================================= */

function sendWS(userId, data) {
  try {
    if (
      global.WS &&
      typeof global.WS.send === "function"
    ) {
      global.WS.send(String(userId), data);
      return;
    }

    if (
      global.WS_HUB &&
      typeof global.WS_HUB.send === "function"
    ) {
      global.WS_HUB.send(String(userId), data);
    }
  } catch (error) {
    console.error(
      "[Mining] WebSocket error:",
      error.message
    );
  }
}

/* =========================================================
   SCHEDULER
========================================================= */

function startMiningScheduler() {
  if (scheduler) {
    return scheduler;
  }

  console.log("[Mining] Scheduler started");

  scheduler = setInterval(() => {
    processMining().catch((error) => {
      console.error(
        "[Mining] Scheduler error:",
        error.message
      );
    });
  }, INTERVAL_MS);

  if (typeof scheduler.unref === "function") {
    scheduler.unref();
  }

  return scheduler;
}

function stopMiningScheduler() {
  if (!scheduler) {
    return false;
  }

  clearInterval(scheduler);
  scheduler = null;

  return true;
}

/* =========================================================
   SYSTEM QUEUE CONTRACT
   systemQueue expects service.process(data).
========================================================= */

const service = Object.freeze({
  process: processMining,
  error: null
});

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  service,

  process: processMining,
  processMining,
  processSession,

  startMiningScheduler,
  stopMiningScheduler,

  startMining,
  stopMining,
  getMiningStatus
};
