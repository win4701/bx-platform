"use strict";

/* =========================================================
   BLOXIO PAYMENTS API — HARDENED
========================================================= */

const express = require("express");
const Joi = require("joi");
const axios = require("axios");
const crypto = require("crypto");

const router = express.Router();

const db = require("../database");
const auth = require("../middleware/auth");
const ledger = require("../core/ledger");
const FraudEngine = require("../core/fraudEngine");

let redis = null;
let ws = null;

try {
  redis = require("../core/redis");
} catch {
  console.warn("[Payments] Redis unavailable");
}

try {
  ws = require("../ws/wsHub");
} catch {
  console.warn("[Payments] WS unavailable");
}

const fraud = new FraudEngine(db);

const NOWPAY_API = "https://api.nowpayments.io/v1";
const NOWPAY_KEY = process.env.NOWPAY_API_KEY;
const NOWPAY_IPN = process.env.NOWPAY_IPN_SECRET;
const NOWPAY_ENABLED = Boolean(NOWPAY_KEY && NOWPAY_IPN);

const SUPPORTED = ["USDT", "USDC", "BTC", "ETH", "BNB", "LTC", "SOL", "ZEC", "AVAX", "TON"];
const MAX_DEPOSIT = 1000000;
const MAX_WITHDRAW = 500000;

const createSchema = Joi.object({
  amount: Joi.number().positive().max(MAX_DEPOSIT).required(),
  asset: Joi.string().valid(...SUPPORTED).default("USDT")
});

const withdrawSchema = Joi.object({
  amount: Joi.number().positive().max(MAX_WITHDRAW).required(),
  asset: Joi.string().valid(...SUPPORTED).required(),
  address: Joi.string().trim().min(10).max(512).required()
});

function ok(res, data = {}) {
  return res.json({ success: true, ...data });
}

function fail(res, error = "error", code = 400) {
  return res.status(code).json({ success: false, error });
}

function verifyNowPaymentsSignature(req, ipnSecret) {
  const sig = String(req.headers["x-nowpayments-sig"] || "").trim();
  if (!sig || !ipnSecret) return false;

  const rawPayload = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(JSON.stringify(req.body || {}), "utf8");

  const expected = crypto.createHmac("sha512", ipnSecret).update(rawPayload).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sig, "utf8");

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function idempotency(req, res, next) {
  if (!redis || typeof redis.getCache !== "function" || typeof redis.setCache !== "function") {
    return next();
  }

  try {
    const key = req.headers["x-idempotency-key"];
    if (!key) return next();

    const cacheKey = `payments:idem:${String(key).slice(0, 128)}`;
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
  if (!redis || typeof redis.incr !== "function") {
    return next();
  }

  try {
    const key = `payments:rl:${req.user.id}`;
    const count = Number(await redis.incr(key));
    if (count === 1 && typeof redis.expire === "function") {
      await redis.expire(key, 1);
    }

    if (count > 5) {
      return fail(res, "rate_limited", 429);
    }

    return next();
  } catch {
    return next();
  }
}

router.post("/create", auth, idempotency, rateLimit, async (req, res) => {
  try {
    if (!NOWPAY_ENABLED) {
      return fail(res, "payments_disabled", 503);
    }

    const { error, value } = createSchema.validate(req.body);
    if (error) {
      return fail(res, error.details[0].message, 400);
    }

    const orderId = crypto.randomUUID();

    const response = await axios.post(
      `${NOWPAY_API}/payment`,
      {
        price_amount: value.amount,
        price_currency: "usd",
        pay_currency: value.asset,
        order_id: orderId
      },
      {
        headers: { "x-api-key": NOWPAY_KEY },
        timeout: 15000
      }
    );

    const p = response.data || {};

    await db.query(
      `INSERT INTO payments
         (user_id, type, provider, amount, asset, status, external_id, meta, created_at)
       VALUES ($1, 'deposit', 'nowpayments', $2::numeric, $3, 'pending', $4, $5::jsonb, NOW())`,
      [req.user.id, String(value.amount), value.asset, p.payment_id, JSON.stringify({ orderId })]
    );

    try {
      await ws?.sendToUser?.(req.user.id, {
        type: "deposit_created",
        asset: value.asset,
        amount: value.amount
      });
    } catch (_) {}

    return ok(res, {
      payment_id: p.payment_id,
      address: p.pay_address,
      amount: p.pay_amount,
      currency: p.pay_currency
    });
  } catch (e) {
    console.error("[Payments Create]", e.message);
    return fail(res, "payment_failed", 500);
  }
});

router.post("/webhook", async (req, res) => {
  try {
    if (!NOWPAY_ENABLED) {
      return res.status(503).send("disabled");
    }

    if (!verifyNowPaymentsSignature(req, NOWPAY_IPN)) {
      return res.status(401).send("invalid_signature");
    }

    const payment = req.body || {};
    const paymentId = String(payment.payment_id || "").trim();
    if (!paymentId) {
      return res.status(400).send("missing_payment_id");
    }

    if (redis?.getCache && redis?.setCache) {
      const replay = await redis.getCache(`webhook:${paymentId}`);
      if (replay) {
        return res.send("duplicate");
      }
      await redis.setCache(`webhook:${paymentId}`, true, 3600);
    }

    if (payment.payment_status !== "finished") {
      return res.send("pending");
    }

    const found = await db.query(
      `SELECT * FROM payments WHERE external_id = $1 LIMIT 1`,
      [paymentId]
    );

    if (!found.rows.length) {
      return res.send("not_found");
    }

    const p = found.rows[0];
    if (p.status === "completed") {
      return res.send("already_done");
    }

    const creditAmount = ledger.normalizeAmount(payment.pay_amount ?? p.amount, "amount");

    await db.transaction(async (tx) => {
      const lockedPayment = await tx.query(
        `SELECT id, status FROM payments WHERE id = $1 FOR UPDATE`,
        [p.id]
      );
      if (!lockedPayment.rows.length || lockedPayment.rows[0].status === "completed") {
        return;
      }

      await ledger.credit({
        userId: p.user_id,
        asset: p.asset,
        amount: creditAmount,
        reason: "deposit",
        tx
      });

      await tx.query(
        `UPDATE payments SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [p.id]
      );
    });

    try {
      await ws?.sendToUser?.(p.user_id, {
        type: "deposit_completed",
        asset: p.asset,
        amount: creditAmount
      });
    } catch (_) {}

    return res.send("ok");
  } catch (e) {
    console.error("[Payments Webhook]", e.message);
    return res.status(500).send("error");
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
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const r = await db.query(
      `SELECT id, provider, amount::text AS amount, asset, status, created_at
       FROM payments
       WHERE user_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [req.user.id, limit]
    );
    return ok(res, { payments: r.rows });
  } catch (e) {
    return fail(res, "history_failed", 500);
  }
});

router.get("/health", async (_req, res) => {
  return ok(res, {
    provider: "nowpayments",
    enabled: NOWPAY_ENABLED,
    redis: Boolean(redis),
    timestamp: Date.now()
  });
});

module.exports = router;
