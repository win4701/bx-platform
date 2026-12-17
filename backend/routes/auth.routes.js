"use strict";

/* =========================================================
   BLOXIO AUTH ROUTES
========================================================= */

const express = require("express");
const { requireAuth, optionalAuth } = require("../Middleware/auth");
const { globalLimiter, authLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveAuthModule() {
  try {
    return require("../modules/auth");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName, defaultStatus = 501) {
  return async (req, res, next) => {
    try {
      const mod = resolveAuthModule();
      const fn = mod && typeof mod[handlerName] === "function" ? mod[handlerName] : null;
      if (fn) {
        return await fn(req, res, next);
      }
      return res.status(defaultStatus).json({
        success: false,
        error: "ENDPOINT_NOT_WIRED",
        handler: handlerName
      });
    } catch (err) {
      return next(err);
    }
  };
}

router.post("/register", authLimiter, invokeOr501("register"));
router.post("/login", authLimiter, invokeOr501("login"));
router.post("/logout", optionalAuth, invokeOr501("logout"));
router.post("/refresh", authLimiter, invokeOr501("refreshToken"));
router.post("/verify-email", authLimiter, invokeOr501("verifyEmail"));
router.post("/resend-verification", requireAuth, authLimiter, invokeOr501("resendVerification"));
router.get("/me", requireAuth, globalLimiter, invokeOr501("getProfile"));

module.exports = router;
