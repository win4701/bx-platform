"use strict";

/* =========================================================
   BLOXIO PAYMENTS & IPN ROUTES
========================================================= */

const express = require("express");
const { requireAuth, requireVerifiedAccount } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { financialLimiter, globalLimiter } = require("../Config/rateLimit");
const nowPayments = require("../Services/nowPayments");

const router = express.Router();

router.get("/currencies", globalLimiter, async (_req, res, next) => {
  try {
    const currencies = await nowPayments.getCurrencies();
    return res.status(200).json({ ok: true, currencies });
  } catch (err) {
    return next(err);
  }
});

router.get("/estimate", globalLimiter, async (req, res, next) => {
  try {
    const { amount, from, to } = req.query || {};
    const estimate = await nowPayments.estimate({ amount, from, to });
    return res.status(200).json({ ok: true, estimate });
  } catch (err) {
    return next(err);
  }
});

router.post(
  "/deposit",
  requireAuth,
  requireVerifiedAccount,
  financialLimiter,
  idempotency({ required: true }),
  async (req, res, next) => {
    try {
      const { amount, currency, orderId, description, callbackUrl, priceCurrency } = req.body || {};
      const payment = await nowPayments.createPayment({
        userId: req.user.id,
        amount,
        currency,
        orderId,
        description,
        callbackUrl,
        priceCurrency
      });
      return res.status(201).json({ ok: true, payment });
    } catch (err) {
      return next(err);
    }
  }
);

router.post("/ipn/nowpayments", express.json(), async (req, res, next) => {
  try {
    const signature = req.headers["x-nowpayments-sig"];
    const isValid = nowPayments.verifySignature(req.body, signature);
    if (!isValid) {
      return res.status(401).json({ ok: false, error: "INVALID_IPN_SIGNATURE" });
    }

    return res.status(200).json({ ok: true, received: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
