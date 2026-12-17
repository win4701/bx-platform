"use strict";

/* =========================================================
   BLOXIO ADMIN ROUTES
========================================================= */

const express = require("express");
const { requireAdmin } = require("../Middleware/auth");
const { requireActiveAccount } = require("../Middleware/rbac");
const idempotency = require("../Middleware/idempotency");
const { financialLimiter, globalLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveAdminModule() {
  try {
    return require("../modules/admin");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveAdminModule();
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

router.use(requireAdmin, requireActiveAccount);

router.get("/overview", globalLimiter, invokeOr501("getOverview"));
router.get("/users", globalLimiter, invokeOr501("listUsers"));
router.post(
  "/withdrawals/:id/approve",
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("approveWithdrawal")
);
router.post(
  "/withdrawals/:id/reject",
  financialLimiter,
  idempotency({ required: true }),
  invokeOr501("rejectWithdrawal")
);

module.exports = router;
