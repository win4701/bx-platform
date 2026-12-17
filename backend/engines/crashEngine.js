"use strict";

/* =========================================================
   BXS CRASH ENGINE — ENTERPRISE MULTIPLAYER (HARDENED)
========================================================= */

const crypto = require("crypto");
const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const ws = require("../ws/wsHub");

const TICK_RATE = 100;
const START_DELAY = 5000;
const ROUND_GAP = 3000;
const MAX_PAYOUT = 1_000_000;

let interval = null;
let nextRoundTimer = null;
let running = false;

function hash(seed) {
  return crypto.createHash("sha256").update(String(seed)).digest("hex");
}

function generateCrash(seed) {
  const h = hash(seed);
  const int = parseInt(h.substring(0, 13), 16);
  const r = int / 0x1fffffffffffff;
  const clampedR = Math.min(r, 0.9999);
  const crash = Math.max(1, 1 / (1 - clampedR));
  return Number(crash.toFixed(2));
}

async function createRound() {
  const seed = crypto.randomBytes(32).toString("hex");
  const crashPoint = generateCrash(seed);

  const round = {
    id: Date.now(),
    seed,
    seedHash: hash(seed),
    crashPoint,
    multiplier: 1,
    active: true,
    startedAt: Date.now()
  };

  await redis.setCache("crash:current", round, 3600);

  await db.query(
    `INSERT INTO crash_rounds (id, seed_hash, crash_point, started_at, active)
     VALUES ($1, $2, $3, NOW(), true)`,
    [round.id, round.seedHash, crashPoint]
  );

  return round;
}

async function startRound() {
  if (!running) return;
  if (interval) {
    clearInterval(interval);
    interval = null;
  }

  const round = await createRound();
  await redis.setCache(`crash:players:${round.id}`, {}, 3600);

  ws.broadcast("casino", {
    type: "crash_start",
    round: round.id,
    seedHash: round.seedHash
  });

  runRound(round);
}

function runRound(initialRound) {
  if (interval) {
    clearInterval(interval);
    interval = null;
  }

  let currentRoundId = initialRound.id;

  interval = setInterval(async () => {
    try {
      const state = await redis.getCache("crash:current");
      if (!state || !state.active || state.id !== currentRoundId) {
        clearInterval(interval);
        interval = null;
        return;
      }

      state.multiplier = Number((Number(state.multiplier || 1) + 0.02).toFixed(2));
      await redis.setCache("crash:current", state, 3600);

      ws.broadcast("casino", {
        type: "crash_tick",
        round: state.id,
        multiplier: state.multiplier
      });

      await processAutoCashout(state);

      if (state.multiplier >= state.crashPoint) {
        clearInterval(interval);
        interval = null;
        await endRound(state);
      }
    } catch (err) {
      console.error("[CrashEngine] Tick error:", err.message);
    }
  }, TICK_RATE);
}

async function join({ userId, bet, autoCashout = null }) {
  const numericBet = Number(bet);
  if (!userId || !Number.isFinite(numericBet) || numericBet <= 0) {
    throw new Error("invalid_bet");
  }

  const parsedAuto =
    autoCashout === null || autoCashout === undefined
      ? null
      : Number(autoCashout);

  if (parsedAuto !== null && (!Number.isFinite(parsedAuto) || parsedAuto <= 1)) {
    throw new Error("invalid_auto_cashout");
  }

  const lockKey = `crash_join_lock:${userId}`;
  const locked = await redis?.lock?.(lockKey, 5);
  if (redis?.lock && !locked) {
    throw new Error("request_in_progress");
  }

  try {
    const round = await redis.getCache("crash:current");
    if (!round || !round.active) {
      throw new Error("round_not_active");
    }

    const playersKey = `crash:players:${round.id}`;
    const players = (await redis.getCache(playersKey)) || {};

    if (players[String(userId)]) {
      throw new Error("already_joined");
    }

    await ledger.debit({
      userId,
      asset: "BX",
      amount: numericBet,
      reason: "crash_bet"
    });

    players[String(userId)] = {
      bet: numericBet,
      autoCashout: parsedAuto,
      cashed: false,
      joinedAt: Date.now()
    };

    await redis.setCache(playersKey, players, 3600);

    ws.broadcast("casino", {
      type: "player_join",
      user: userId,
      bet: numericBet
    });
  } finally {
    try {
      await redis?.unlock?.(lockKey);
    } catch (_) {}
  }
}

async function cashout(userId) {
  if (!userId) return;

  const lockKey = `crash_cashout_lock:${userId}`;
  const locked = await redis?.lock?.(lockKey, 5);
  if (redis?.lock && !locked) {
    return;
  }

  try {
    const round = await redis.getCache("crash:current");
    if (!round || !round.active) {
      return;
    }

    const key = `crash:players:${round.id}`;
    const players = (await redis.getCache(key)) || {};
    const p = players[String(userId)];

    if (!p || p.cashed) {
      return;
    }

    p.cashed = true;
    const effectiveMultiplier = Math.min(Number(round.multiplier || 1), Number(round.crashPoint || 1));
    const rawPayout = Number(p.bet || 0) * effectiveMultiplier;
    const payout = Number(Math.min(rawPayout, MAX_PAYOUT).toFixed(8));

    await redis.setCache(key, players, 3600);

    await ledger.credit({
      userId,
      asset: "BX",
      amount: payout,
      reason: "crash_win"
    });

    await db.query(
      `INSERT INTO crash_bets (round_id, user_id, bet, payout, multiplier, cashed_out)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [round.id, userId, p.bet, payout, effectiveMultiplier]
    );

    ws.broadcast("casino", {
      type: "cashout",
      user: userId,
      payout,
      multiplier: effectiveMultiplier
    });
  } finally {
    try {
      await redis?.unlock?.(lockKey);
    } catch (_) {}
  }
}

async function processAutoCashout(round) {
  if (!round || !round.active) return;

  const players = (await redis.getCache(`crash:players:${round.id}`)) || {};
  for (const [userIdKey, p] of Object.entries(players)) {
    if (!p || p.cashed || p.autoCashout == null) {
      continue;
    }

    if (Number(round.multiplier) >= Number(p.autoCashout)) {
      await cashout(userIdKey);
    }
  }
}

async function endRound(round) {
  round.active = false;
  await redis.setCache("crash:current", round, 3600);

  const players = (await redis.getCache(`crash:players:${round.id}`)) || {};

  for (const [userIdKey, p] of Object.entries(players)) {
    if (!p || p.cashed) {
      continue;
    }

    await db.query(
      `INSERT INTO crash_bets (round_id, user_id, bet, payout, multiplier, cashed_out)
       VALUES ($1, $2, $3, 0, $4, false)`,
      [round.id, userIdKey, p.bet, round.crashPoint]
    );
  }

  await db.query(
    `UPDATE crash_rounds
     SET active = false, ended_at = NOW()
     WHERE id = $1`,
    [round.id]
  );

  ws.broadcast("casino", {
    type: "crash_end",
    round: round.id,
    crash: round.crashPoint
  });

  if (running) {
    nextRoundTimer = setTimeout(startRound, ROUND_GAP);
    if (typeof nextRoundTimer.unref === "function") {
      nextRoundTimer.unref();
    }
  }
}

function verify(seed) {
  return {
    seedHash: hash(seed),
    crashPoint: generateCrash(seed)
  };
}

function start() {
  if (running) return;
  running = true;
  console.log("💥 BXS Crash Engine LIVE");
  nextRoundTimer = setTimeout(startRound, START_DELAY);
  if (typeof nextRoundTimer.unref === "function") {
    nextRoundTimer.unref();
  }
}

function stop() {
  running = false;
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
  if (nextRoundTimer) {
    clearTimeout(nextRoundTimer);
    nextRoundTimer = null;
  }
}

module.exports = {
  start,
  stop,
  join,
  cashout,
  verify
};
