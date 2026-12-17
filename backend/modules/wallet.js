"use strict";

/* =========================================================
   BLOXIO WALLET API — HARDENED FINANCIAL GATEWAY
========================================================= */

const express = require("express");
const Joi = require("joi");
const crypto = require("crypto");

const router = express.Router();

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const auth = require("../middleware/auth");
const FraudEngine = require("../core/fraudEngine");
const ws = require("../ws/wsHub");

const fraud = new FraudEngine(db);

const COINS = ["BX", "USDT", "TON", "BTC", "ETH", "BNB", "SOL", "ZEC", "TRX", "USDC", "LTC"];
const MAX_TRANSFER = 1_000_000;
const MAX_WITHDRAW = 500_000;

const transferSchema = Joi.object({
  to_user: Joi.alternatives().try(Joi.number().integer().positive(), Joi.string().pattern(/^[1-9]\d{0,18}$/)).required(),
  amount: Joi.number().positive().max(MAX_TRANSFER).required(),
  asset: Joi.string().valid(...COINS).required()
});

const withdrawSchema = Joi.object({
  asset: Joi.string().valid(...COINS).required(),
  amount: Joi.number().positive().max(MAX_WITHDRAW).required(),
  address: Joi.string().trim().min(10).max(512).required()
});

function ok(res, data = {}) {
  return res.json({ success: true, ...data });
}

function fail(res, error = "error", code = 400) {
  return res.status(code).json({ success: false, error });
}

async function idempotency(req, res, next) {
  const key = req.headers["x-idempotency-key"];
  if (!key || !redis?.getCache || !redis?.setCache) {
    return next();
  }

  try {
    const cacheKey = `wallet:idem:${String(key).slice(0, 128)}`;
    const exists = await redis.getCache(cacheKey);
    if (exists) {
      return fail(res, "duplicate_request", 409);
    }
    await redis.setCache(cacheKey, true, 60);
    return next();
  } catch {
    return next();
  }
}

async function rateLimit(req, res, next) {
  if (!redis?.incr) {
    return next();
  }

  try {
    const key = `wallet:rl:${req.user.id}`;
    const count = Number(await redis.incr(key));
    if (count === 1 && typeof redis.expire === "function") {
      await redis.expire(key, 1);
    }
    if (count > 10) {
      return fail(res, "rate_limited", 429);
    }
    return next();
  } catch {
    return next();
  }
}

router.get("/balance", auth, async (req, res) => {
  try {
    const r = await db.query(
      `SELECT asset, balance::text AS balance, locked::text AS locked
       FROM wallet_balances
       WHERE user_id = $1
       ORDER BY asset ASC`,
      [req.user.id]
    );

    const balances = {};
    for (const row of r.rows) {
      const availStr = String(row.balance ?? "0");
      const lockedStr = String(row.locked ?? "0");
      balances[row.asset] = {
        available: availStr,
        locked: lockedStr,
        total: String(Number(availStr) + Number(lockedStr))
      };
    }

    return ok(res, { balances });
  } catch (e) {
    return fail(res, "balance_failed", 500);
  }
});

router.post("/transfer", auth, idempotency, rateLimit, async (req, res) => {
  try {
    const { error, value } = transferSchema.validate(req.body);
    if (error) {
      return fail(res, error.details[0].message, 400);
    }

    const toUserId = String(value.to_user);
    if (toUserId === String(req.user.id)) {
      return fail(res, "self_transfer_not_allowed", 400);
    }

    const normalizedAmount = ledger.normalizeAmount(value.amount, "amount");

    const risk = await fraud.check({
      userId: req.user.id,
      amount: normalizedAmount,
      ip: req.ip,
      deviceId: req.headers["x-device-id"]
    });

    if (risk.blocked) {
      return fail(res, "risk_blocked", 403);
    }

    await db.transaction(async (tx) => {
      await ledger.transfer({
        fromUser: req.user.id,
        toUser: toUserId,
        asset: value.asset,
        amount: normalizedAmount,
        reason: "internal_transfer",
        tx
      });
    });

    try {
      await ws?.sendToUser?.(req.user.id, {
        type: "wallet_transfer",
        asset: value.asset,
        amount: normalizedAmount
      });
    } catch (_) {}

    return ok(res, { transferred: true });
  } catch (e) {
    return fail(res, e.message || "transfer_failed", 400);
  }
});

router.get("/deposit/:asset", auth, async (req, res) => {
  try {
    const asset = String(req.params.asset || "").toUpperCase();
    if (!COINS.includes(asset)) {
      return fail(res, "unsupported_asset", 400);
    }

    const r = await db.query(
      `SELECT deposit_address
       FROM wallets
       WHERE user_id = $1 AND asset = $2
       LIMIT 1`,
      [req.user.id, asset]
    );

    if (!r.rows.length) {
      const address = crypto.randomBytes(24).toString("hex");
      await db.query(
        `INSERT INTO wallets (user_id, asset, deposit_address)
         VALUES ($1, $2, $3)`,
        [req.user.id, asset, address]
      );
      return ok(res, { asset, address });
    }

    return ok(res, { asset, address: r.rows[0].deposit_address });
  } catch (e) {
    return fail(res, "deposit_failed", 500);
  }
});

router.post("/withdraw", auth, idempotency, rateLimit, async (req, res) => {
  try {
    const { error, value } = withdrawSchema.validate(req.body);
    if (error) {
      return fail(res, error.details[0].message, 400);
    }

    const normalizedAmount = ledger.normalizeAmount(value.amount, "amount");

    const risk = await fraud.check({
      userId: req.user.id,
      amount: normalizedAmount,
      wallet: value.address,
      ip: req.ip,
      deviceId: req.headers["x-device-id"]
    });

    if (risk.blocked) {
      return fail(res, "withdraw_blocked", 403);
    }

    await db.transaction(async (tx) => {
      const user = await tx.query(
        `SELECT id, banned, frozen FROM users WHERE id = $1 FOR UPDATE`,
        [req.user.id]
      );
      if (!user.rows.length) {
        throw new Error("user_not_found");
      }
      if (user.rows[0].banned || user.rows[0].frozen) {
        throw new Error("account_restricted");
      }

      await ledger.freeze({
        userId: req.user.id,
        asset: value.asset,
        amount: normalizedAmount,
        reason: "withdraw_request",
        tx
      });

      await tx.query(
        `INSERT INTO withdrawals (user_id, asset, amount, address, status, ip_address, created_at)
         VALUES ($1, $2, $3::numeric, $4, 'pending', $5, NOW())`,
        [req.user.id, value.asset, normalizedAmount, value.address, req.ip || null]
      );
    });

    try {
      await ws?.sendToUser?.(req.user.id, {
        type: "withdraw_submitted",
        asset: value.asset,
        amount: normalizedAmount
      });
    } catch (_) {}

    return ok(res, { submitted: true });
  } catch (e) {
    return fail(res, e.message || "withdraw_failed", 400);
  }
});

router.get("/history", auth, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const r = await db.query(
      `SELECT asset, amount::text AS amount, type, reason, created_at
       FROM wallet_transactions
       WHERE user_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [req.user.id, limit]
    );
    return ok(res, { history: r.rows });
  } catch (e) {
    return fail(res, "history_failed", 500);
  }
});

router.get("/health", async (_req, res) => {
  return ok(res, { status: "ok", time: Date.now() });
});

module.exports = router;
