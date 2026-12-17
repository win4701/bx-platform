"use strict";

/* =========================================================
   BLOXIO MINING ROUTES
========================================================= */

const express = require("express");
const { requireAuth } = require("../Middleware/auth");
const idempotency = require("../Middleware/idempotency");
const { globalLimiter, financialLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveMiningModule() {
  try {
    return require("../modules/mining");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveMiningModule();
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

router.get("/status", requireAuth, globalLimiter, invokeOr501("getStatus"));
router.post("/start", requireAuth, financialLimiter, invokeOr501("startSession"));
router.post(
  "/claim",
  requireAuth,
  financialLimiter,
  idempotency({ required: false }),
  invokeOr501("claimRewards")
);
router.post("/upgrade", requireAuth, financialLimiter, invokeOr501("upgradeRig"));

module.exports = router;
