"use strict";

/* =========================================================
   BLOXIO CASINO ROUTES
========================================================= */

const express = require("express");
const { requireAuth } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { globalLimiter, financialLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveCasinoModule() {
  try {
    return require("../modules/casino");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveCasinoModule();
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

router.get("/games", globalLimiter, invokeOr501("getGames"));
router.post(
  "/bet",
  requireAuth,
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("placeBet")
);
router.get("/history", requireAuth, globalLimiter, invokeOr501("getHistory"));

module.exports = router;
