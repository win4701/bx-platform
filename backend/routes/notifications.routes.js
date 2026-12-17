"use strict";

/* =========================================================
   BLOXIO NOTIFICATIONS ROUTES
========================================================= */

const express = require("express");
const { requireAuth } = require("../Middleware/auth");
const { globalLimiter } = require("../Config/rateLimit");

const router = express.Router();

function resolveNotificationsModule() {
  try {
    return require("../modules/notifications");
  } catch (_) {
    return null;
  }
}

function invokeOr501(handlerName) {
  return async (req, res, next) => {
    try {
      const mod = resolveNotificationsModule();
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

router.get("/", requireAuth, globalLimiter, invokeOr501("listNotifications"));
router.post("/:id/read", requireAuth, globalLimiter, invokeOr501("markAsRead"));
router.post("/read-all", requireAuth, globalLimiter, invokeOr501("markAllAsRead"));

module.exports = router;
