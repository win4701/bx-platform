"use strict";

/* =========================================================
   BLOXIO MARKET ROUTES
========================================================= */

const express = require("express");
const { optionalAuth } = require("../Middleware/auth");
const { globalLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveMarketModule() {
  try {
    return require("../modules/market");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveMarketModule();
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

router.get("/pairs", optionalAuth, globalLimiter, invokeOr501("getPairs"));
router.get("/ticker/:symbol", optionalAuth, globalLimiter, invokeOr501("getTicker"));
router.get("/orderbook/:symbol", optionalAuth, globalLimiter, invokeOr501("getOrderBook"));
router.get("/candles/:symbol", optionalAuth, globalLimiter, invokeOr501("getCandles"));

module.exports = router;
