"use strict";

/* =========================================================
   BLOXIO AIRDROP ROUTES
========================================================= */

const express = require("express");
const { requireAuth } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { globalLimiter, financialLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveAirdropModule() {
  try {
    return require("../modules/airdrop");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveAirdropModule();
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

router.get("/campaigns", globalLimiter, invokeOr501("getCampaigns"));
router.get("/status", requireAuth, globalLimiter, invokeOr501("getUserStatus"));
router.post(
  "/claim",
  requireAuth,
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("claimReward")
);

module.exports = router;
