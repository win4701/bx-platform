// backend/modules/casino.js
"use strict";

const express = require("express");
const Joi = require("joi");
const crypto = require("crypto");

const router = express.Router();

const redis = require("../core/redis");
const casino = require("../engines/casinoEngine");
const crash = require("../engines/crashEngine");
const FraudEngine = require("../core/fraudEngine");
const auth = require("../middleware/auth");
const ws = require("../ws/wsHub");
const db = require("../database");
const { addJob } = require("../queues/systemQueue");

const fraud = new FraudEngine(db);
const BET_LIMIT = 100_000;

const playSchema = Joi.object({
  game: Joi.string().trim().min(1).max(64).required(),
  bet: Joi.number().positive().max(BET_LIMIT).required(),
  data: Joi.object().default({})
});

function ok(res, data = {}) {
  return res.json({ success: true, ...data });
}

function fail(res, error = "error", code = 400) {
  return res.status(code).json({ success: false, error });
}

async function idempotency(req, res, next) {
  const key = req.headers["x-idempotency-key"];
  if (!key || !redis?.getCache || !redis?.setCache) return next();

  try {
    const cacheKey = `idem:${String(key).slice(0, 128)}`;
    const exists = await redis.getCache(cacheKey);
    if (exists) return fail(res, "duplicate_request", 409);
    await redis.setCache(cacheKey, true, 60);
    return next();
  } catch {
    return next();
  }
}

async function rateLimit(req, res, next) {
  if (!redis?.incr) return next();

  try {
    const key = `casino:rl:${req.user.id}`;
    const count = Number(await redis.incr(key));
    if (count === 1 && typeof redis.expire === "function") {
      await redis.expire(key, 1);
    }
    if (count > 5) return fail(res, "rate_limited", 429);
    return next();
  } catch {
    return next();
  }
}

router.post("/play", auth, idempotency, rateLimit, async (req, res) => {
  try {
    const { error, value } = playSchema.validate(req.body);
    if (error) return fail(res, error.details[0].message, 400);

    const { game, bet, data } = value;

    const risk = await fraud.check({
      userId: req.user.id,
      amount: bet,
      ip: req.ip,
      deviceId: req.headers["x-device-id"]
    });

    if (risk.blocked) {
      return fail(res, "risk_blocked", 403);
    }

    let mode = "queue";
    let result = null;

    try {
      await addJob("casino_play", {
        requestId: crypto.randomUUID(),
        userId: req.user.id,
        game,
        bet,
        data
      });
    } catch {
      mode = "direct";
      result = await casino.processGame({
        userId: req.user.id,
        game,
        bet,
        data
      });
    }

    try {
      await ws?.sendToUser?.(req.user.id, {
        type: "casino_request",
        game,
        mode
      });
    } catch (_) {}

    return ok(res, { mode, result });
  } catch (e) {
    console.error("[Casino API]", e.message);
    return fail(res, e.message || "casino_play_failed", 400);
  }
});

router.post("/crash/join", auth, rateLimit, async (req, res) => {
  try {
    const { bet, autoCashout } = req.body || {};
    if (!Number.isFinite(Number(bet)) || Number(bet) <= 0) {
      return fail(res, "invalid_bet", 400);
    }

    await crash.join({
      userId: req.user.id,
      bet: Number(bet),
      autoCashout
    });

    return ok(res);
  } catch (e) {
    return fail(res, e.message || "crash_join_failed", 400);
  }
});

router.post("/crash/cashout", auth, async (req, res) => {
  try {
    await crash.cashout(req.user.id);
    return ok(res);
  } catch (e) {
    return fail(res, e.message || "crash_cashout_failed", 400);
  }
});

router.get("/history", auth, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const r = await db.query(
      `SELECT game, bet::text AS bet, payout::text AS payout, multiplier, result, nonce, created_at
       FROM casino_sessions
       WHERE user_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [req.user.id, limit]
    );
    return ok(res, { sessions: r.rows });
  } catch {
    return fail(res, "history_failed", 500);
  }
});

router.post("/verify", async (req, res) => {
  try {
    const { serverSeed, clientSeed, nonce } = req.body || {};
    const result = casino.verify({ serverSeed, clientSeed, nonce });
    return ok(res, { result });
  } catch (e) {
    return fail(res, e.message || "verify_failed", 400);
  }
});

router.get("/games", (_req, res) => {
  return ok(res, {
    games: [
      "dice",
      "coinflip",
      "limbo",
      "crash",
      "roulette",
      "blackjack",
      "mines",
      "plinko",
      "slots",
      "hi-lo",
      "wheel",
      "keno"
    ]
  });
});

router.get("/health", async (_req, res) => {
  return ok(res, {
    status: "ok",
    ws: ws?.getStats?.() || null,
    time: Date.now()
  });
});

module.exports = router;
