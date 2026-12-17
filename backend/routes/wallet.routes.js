"use strict";

/* =========================================================
   BLOXIO WALLET ROUTES
========================================================= */

const express = require("express");
const { requireAuth, requireVerifiedAccount } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { financialLimiter, globalLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveWalletModule() {
  try {
    return require("../modules/wallet");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveWalletModule();
      const fn = mod && typeof mod[handlerName] === "function" ? mod[handlerName] : null;
      if (fn) {
        return await fn(req, res, next);
      }
      return res.status(501).json({
        success: false,
        error: "ENDPOINT_NOT_WIRED",
        handler: handlerName
      });
    } catch (err) {
      return next(err);
    }
  };
}

router.get("/balances", requireAuth, globalLimiter, invokeOr501("getBalances"));
router.get("/transactions", requireAuth, globalLimiter, invokeOr501("getTransactions"));
router.post(
  "/transfer",
  requireAuth,
  requireVerifiedAccount,
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("transfer")
);
router.post(
  "/withdraw",
  requireAuth,
  requireVerifiedAccount,
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("requestWithdraw")
);

module.exports = router;
