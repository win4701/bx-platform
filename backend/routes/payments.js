
"use strict";

/*
 * BLOXIO PAYMENTS API
 * Secure payment routes:
 * - NOWPayments deposits
 * - Signed payment webhooks
 * - Withdrawal requests
 * - Payment history
 */

const express = require("express");
const Joi = require("joi");

const router = express.Router();

const db = require("../database");
const auth = require("../middleware/auth");
const now = require("../services/nowPayments");
const ledger = require("../core/ledger");

/* =========================================================
   CONFIGURATION
========================================================= */

const SUPPORTED = new Set([
  "USDT",
  "USDC",
  "BTC",
  "ETH",
  "BNB",
  "LTC",
  "SOL",
  "ZEC",
  "AVAX",
  "TON"
]);

const MAX_DEPOSIT = "1000000";
const MAX_WITHDRAW = "500000";

/* =========================================================
   ERROR HANDLING
========================================================= */

function apiError(code, status = 400) {
  const error = new Error(code);
  error.code = code;
  error.status = status;
  return error;
}

function sendError(res, error, fallback = "request_failed") {
  const status = Number.isInteger(error?.status)
    ? error.status
    : 500;

  const code = status >= 500
    ? fallback
    : (error.code || error.message || fallback);

  return res.status(status).json({
    success: false,
    error: code
  });
}

/* =========================================================
   DECIMAL VALIDATION
   Financial values remain decimal strings.
========================================================= */

function decimal(value, options = {}) {
  const {
    maxDecimals = 18,
    maxValue
  } = options;

  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    throw apiError("invalid_amount");
  }

  const input = String(value).trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(input)) {
    throw apiError("invalid_amount");
  }

  const [whole, fraction = ""] = input.split(".");

  if (
    fraction.length > maxDecimals ||
    !/[1-9]/.test(input)
  ) {
    throw apiError("invalid_amount");
  }

  const normalized = fraction
    ? `${whole}.${fraction}`
    : whole;

  if (
    maxValue &&
    compareDecimal(normalized, maxValue) > 0
  ) {
    throw apiError("amount_limit_exceeded");
  }

  return normalized;
}

function compareDecimal(left, right) {
  const [leftWhole, leftFraction = ""] =
    String(left).split(".");

  const [rightWhole, rightFraction = ""] =
    String(right).split(".");

  const a = leftWhole.replace(/^0+(?=\d)/, "");
  const b = rightWhole.replace(/^0+(?=\d)/, "");

  if (a.length !== b.length) {
    return a.length > b.length ? 1 : -1;
  }

  if (a !== b) {
    return a > b ? 1 : -1;
  }

  const scale = Math.max(
    leftFraction.length,
    rightFraction.length
  );

  const af = leftFraction.padEnd(scale, "0");
  const bf = rightFraction.padEnd(scale, "0");

  if (af === bf) return 0;

  return af > bf ? 1 : -1;
}

function sameDecimal(a, b) {
  try {
    return (
      compareDecimal(
        decimal(String(a)),
        decimal(String(b))
      ) === 0
    );
  } catch {
    return false;
  }
}

/* =========================================================
   INPUT VALIDATION
========================================================= */

function validateAsset(value) {
  const asset = String(value || "")
    .trim()
    .toUpperCase();

  if (!SUPPORTED.has(asset)) {
    throw apiError("unsupported_coin");
  }

  return asset;
}

function getUserId(req) {
  const id = req.user?.id;

  if (
    id === undefined ||
    id === null ||
    !/^[1-9]\d*$/.test(String(id))
  ) {
    throw apiError("unauthorized", 401);
  }

  return String(id);
}

function getIdempotencyKey(req) {
  const key = String(
    req.get("Idempotency-Key") ||
    req.get("X-Idempotency-Key") ||
    ""
  ).trim();

  if (
    key &&
    (
      key.length > 150 ||
      !/^[A-Za-z0-9._:-]+$/.test(key)
    )
  ) {
    throw apiError("invalid_idempotency_key");
  }

  return key || null;
}

const createSchema = Joi.object({
  amount: Joi.alternatives().try(
    Joi.string().pattern(
      /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/
    ),
    Joi.number().positive()
  ).required(),

  asset: Joi.string()
    .uppercase()
    .valid(...SUPPORTED)
    .default("USDT")
}).unknown(false);

const withdrawSchema = Joi.object({
  amount: Joi.alternatives().try(
    Joi.string().pattern(
      /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/
    ),
    Joi.number().positive()
  ).required(),

  asset: Joi.string()
    .uppercase()
    .valid(...SUPPORTED)
    .required(),

  address: Joi.string()
    .trim()
    .min(10)
    .max(256)
    .required(),

  memo: Joi.string()
    .trim()
    .max(128)
    .allow("", null),

  network: Joi.string()
    .trim()
    .max(50)
    .allow("", null)
}).unknown(false);

/* =========================================================
   CREATE DEPOSIT
   POST /payments/create
========================================================= */

router.post("/create", auth, async (req, res) => {
  try {
    const userId = getUserId(req);

    const validation = createSchema.validate(req.body);

    if (validation.error) {
      throw apiError("invalid_request");
    }

    const amount = decimal(validation.value.amount, {
      maxDecimals: 2,
      maxValue: MAX_DEPOSIT
    });

    const asset = validateAsset(validation.value.asset);
    const idempotencyKey = getIdempotencyKey(req);

    /* Check previous request */

    if (idempotencyKey) {
      const existing = await db.query(
        `SELECT
           external_id,
           asset,
           amount,
           status,
           meta
         FROM payments
         WHERE idempotency_key = $1
           AND user_id = $2
         LIMIT 1`,
        [idempotencyKey, userId]
      );

      if (existing.rows.length) {
        const row = existing.rows[0];

        if (
          row.asset !== asset ||
          !sameDecimal(row.amount, amount)
        ) {
          throw apiError(
            "idempotency_key_conflict",
            409
          );
        }

        return res.json({
          success: true,
          payment_id: row.external_id,
          address: row.meta?.address || null,
          amount:
            row.meta?.pay_amount ||
            row.amount,
          currency:
            row.meta?.pay_currency ||
            row.asset,
          status: row.status,
          replayed: true
        });
      }
    }

    /* Create payment with provider */

    const payment = await now.createPayment({
      userId,
      amount,
      currency: asset
    });

    if (
      !payment?.payment_id ||
      !payment?.pay_address
    ) {
      throw apiError(
        "invalid_nowpayments_response",
        502
      );
    }

    /* Save payment */

    await db.query(
      `INSERT INTO payments (
         user_id,
         provider,
         external_id,
         type,
         asset,
         amount,
         status,
         idempotency_key,
         meta
       )
       VALUES (
         $1,
         'nowpayments',
         $2,
         'deposit',
         $3,
         $4::numeric,
         'pending',
         $5,
         $6::jsonb
       )`,
      [
        userId,
        String(payment.payment_id),
        asset,
        amount,
        idempotencyKey,
        JSON.stringify({
          order_id: payment.order_id || null,
          address: payment.pay_address,
          pay_amount: payment.pay_amount || null,
          pay_currency:
            payment.pay_currency || asset,
          price_currency:
            payment.price_currency || "usd"
        })
      ]
    );

    return res.status(201).json({
      success: true,
      payment_id: String(payment.payment_id),
      address: payment.pay_address,
      amount: payment.pay_amount,
      currency: payment.pay_currency,
      status: "pending"
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        error: "duplicate_request"
      });
    }

    return sendError(
      res,
      error,
      "payment_creation_failed"
    );
  }
});

/* =========================================================
   NOWPAYMENTS WEBHOOK
   POST /payments/webhook

   server.js uses express.json() globally.
   Signature verification is delegated to the provider
   service's verifySignature() implementation.
========================================================= */

router.post("/webhook", async (req, res) => {
  try {
    const signature = req.get("x-nowpayments-sig");
    const payment = req.body;

    if (
      !payment ||
      typeof payment !== "object" ||
      Array.isArray(payment) ||
      !now.verifySignature(payment, signature)
    ) {
      return res.status(401).send(
        "invalid_signature"
      );
    }

    if (!payment.payment_id) {
      return res.status(400).send(
        "invalid_payment"
      );
    }

    if (payment.payment_status !== "finished") {
      return res.status(200).send("ignored");
    }

    await db.transaction(async (tx) => {

      /* Lock payment row */

      const result = await tx.query(
        `SELECT
           id,
           user_id,
           provider,
           external_id,
           asset,
           amount,
           status,
           meta
         FROM payments
         WHERE provider = 'nowpayments'
           AND external_id = $1
         FOR UPDATE`,
        [String(payment.payment_id)]
      );

      if (!result.rows.length) {
        throw apiError("payment_not_found", 404);
      }

      const record = result.rows[0];

      /* Idempotent processing */

      if (record.status === "completed") {
        return;
      }

      if (
        record.status !== "pending" &&
        record.status !== "processing"
      ) {
        throw apiError("payment_not_payable", 409);
      }

      if (!record.user_id) {
        throw apiError("payment_user_missing", 409);
      }

      /* Validate currency */

      const paidCurrency = String(
        payment.pay_currency || ""
      ).toUpperCase();

      if (
        paidCurrency !==
        String(record.asset).toUpperCase()
      ) {
        throw apiError("currency_mismatch", 409);
      }

      /* Validate original payment amount */

      if (
        !sameDecimal(
          payment.price_amount,
          record.amount
        )
      ) {
        throw apiError(
          "price_amount_mismatch",
          409
        );
      }

      /* Validate actual paid amount */

      const paidAmount = decimal(
        payment.pay_amount
      );

      /* Validate order reference */

      if (
        payment.order_id &&
        record.meta?.order_id &&
        String(payment.order_id) !==
        String(record.meta.order_id)
      ) {
        throw apiError("order_id_mismatch", 409);
      }

      /* Credit wallet inside same transaction */

      await ledger.credit({
        userId: record.user_id,
        asset: record.asset,
        amount: paidAmount,
        reason: "nowpayments_deposit",
        tx
      });

      /* Mark payment completed */

      await tx.query(
        `UPDATE payments
         SET status = 'completed',
             meta = COALESCE(meta, '{}'::jsonb)
                    || $2::jsonb,
             updated_at = NOW()
         WHERE id = $1`,
        [
          record.id,
          JSON.stringify({
            pay_amount: paidAmount,
            pay_currency: paidCurrency,
            payin_hash:
              payment.payin_hash ||
              payment.tx_hash ||
              null,
            confirmed_at:
              new Date().toISOString()
          })
        ]
      );
    });

    return res.status(200).send("ok");

  } catch (error) {
    console.error("[PAYMENTS WEBHOOK]", {
      code: error.code || error.message,
      paymentId: req.body?.payment_id || null
    });

    return res.status(
      error.status === 404 ? 404 : 500
    ).send("webhook_processing_failed");
  }
});

/* =========================================================
   WITHDRAW REQUEST
   POST /payments/withdraw

   Funds are frozen until the withdrawal workflow
   approves and processes the request.
========================================================= */

router.post("/withdraw", auth, async (req, res) => {
  try {
    const userId = getUserId(req);

    const validation = withdrawSchema.validate(req.body);

    if (validation.error) {
      throw apiError("invalid_request");
    }

    const value = validation.value;

    const amount = decimal(value.amount, {
      maxDecimals: 18,
      maxValue: MAX_WITHDRAW
    });

    const asset = validateAsset(value.asset);
    const address = value.address.trim();
    const idempotencyKey = getIdempotencyKey(req);

    const result = await db.transaction(async (tx) => {

      /* Check duplicate request */

      if (idempotencyKey) {
        const existing = await tx.query(
          `SELECT
             id,
             user_id,
             asset,
             amount,
             status
           FROM withdraw_requests
           WHERE idempotency_key = $1
           FOR UPDATE`,
          [idempotencyKey]
        );

        if (existing.rows.length) {
          const row = existing.rows[0];

          if (
            String(row.user_id) !== userId ||
            row.asset !== asset ||
            !sameDecimal(row.amount, amount)
          ) {
            throw apiError(
              "idempotency_key_conflict",
              409
            );
          }

          return {
            id: row.id,
            status: row.status,
            replayed: true
          };
        }
      }

      /* Freeze funds */

      await ledger.freeze({
        userId,
        asset,
        amount,
        reason: "withdraw_request",
        tx
      });

      /* Create withdrawal request */

      const inserted = await tx.query(
        `INSERT INTO withdraw_requests (
           user_id,
           asset,
           amount,
           address,
           memo,
           network,
           status,
           idempotency_key
         )
         VALUES (
           $1,
           $2,
           $3::numeric,
           $4,
           $5,
           $6,
           'pending',
           $7
         )
         RETURNING id, status`,
        [
          userId,
          asset,
          amount,
          address,
          value.memo || null,
          value.network || null,
          idempotencyKey
        ]
      );

      return {
        id: inserted.rows[0].id,
        status: inserted.rows[0].status,
        replayed: false
      };
    });

    return res.status(
      result.replayed ? 200 : 201
    ).json({
      success: true,
      withdrawal_id: result.id,
      status: result.status,
      replayed: result.replayed
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        error: "duplicate_request"
      });
    }

    return sendError(
      res,
      error,
      "withdrawal_request_failed"
    );
  }
});

/* =========================================================
   PAYMENT HISTORY
   GET /payments/history
========================================================= */

router.get("/history", auth, async (req, res) => {
  try {
    const userId = getUserId(req);

    const rawLimit =
      req.query.limit === undefined
        ? "50"
        : String(req.query.limit);

    if (!/^\d+$/.test(rawLimit)) {
      throw apiError("invalid_limit");
    }

    const limit = Math.min(
      Math.max(Number(rawLimit), 1),
      100
    );

    const result = await db.query(
      `SELECT
         id,
         provider,
         type,
         amount,
         asset,
         status,
         meta,
         created_at,
         updated_at
       FROM payments
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [userId, limit]
    );

    return res.json({
      success: true,
      payments: result.rows
    });

  } catch (error) {
    return sendError(
      res,
      error,
      "history_failed"
    );
  }
});

/* =========================================================
   PROVIDER HEALTH
   GET /payments/health
========================================================= */

router.get("/health", (req, res) => {
  return res.json({
    success: true,
    provider: "nowpayments",
    enabled: Boolean(
      process.env.NOWPAY_API_KEY &&
      process.env.NOWPAY_IPN_SECRET
    ),
    timestamp: Date.now()
  });
});

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

/* Test helpers */

module.exports._test = {
  decimal,
  compareDecimal,
  sameDecimal,
  validateAsset
};
