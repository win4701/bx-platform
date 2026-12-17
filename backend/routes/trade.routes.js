"use strict";

/* =========================================================
   BLOXIO TRADE ROUTES
========================================================= */

const express = require("express");
const { requireAuth } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { financialLimiter, globalLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveTradeModule() {
  try {
    return require("../modules/trade");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveTradeModule();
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

router.get("/orders", requireAuth, globalLimiter, invokeOr501("listOrders"));
router.post(
  "/orders",
  requireAuth,
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("placeOrder")
);
router.delete(
  "/orders/:orderId",
  requireAuth,
  financialLimiter,
  invokeOr501("cancelOrder")
);
router.get("/history", requireAuth, globalLimiter, invokeOr501("getTradeHistory"));

module.exports = router;
