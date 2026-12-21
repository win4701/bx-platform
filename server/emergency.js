import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const EMERGENCY_STATES = Object.freeze({
  ACTIVE: "active",
  INACTIVE: "inactive",
});

const EMERGENCY_ACTIONS = Object.freeze({
  ACTIVATE: "activate",
  DEACTIVATE: "deactivate",
});

let emergencyStore = null;
let auditLogger = null;
let emergencyService = null;

function initialize({
  store,
  emergencyStore: suppliedEmergencyStore,
  auditLogger: suppliedAuditLogger,
  emergencyService: suppliedEmergencyService,
} = {}) {
  emergencyStore = suppliedEmergencyStore || store || null;
  auditLogger = suppliedAuditLogger || null;
  emergencyService = suppliedEmergencyService || null;

  if (!emergencyStore) {
    throw new Error(
      "emergency.js requires an emergencyStore implementation"
    );
  }

  return router;
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getActor(req) {
  return req.user?.id || req.user?._id || null;
}

function requireAuthentication(req, res, next) {
  if (!req.user) {
    return next(httpError(401, "Authentication required"));
  }

  next();
}

function requireAdmin(req, res, next) {
  const role = String(req.user?.role || "").toLowerCase();

  if (!req.user) {
    return next(httpError(401, "Authentication required"));
  }

  if (!["admin", "superadmin", "owner"].includes(role)) {
    return next(httpError(403, "Administrator access required"));
  }

  next();
}

function requireReason(req, res, next) {
  const reason = req.body?.reason;

  if (
    typeof reason !== "string" ||
    reason.trim().length < 5 ||
    reason.trim().length > 1000
  ) {
    return next(
      httpError(400, "A reason between 5 and 1000 characters is required")
    );
  }

  req.emergencyReason = reason.trim();
  next();
}

function sanitizeEmergency(record) {
  if (!record) return null;

  return {
    id: String(record.id || record._id || ""),
    status: record.status || EMERGENCY_STATES.INACTIVE,
    reason: record.reason || null,
    activatedAt: record.activatedAt || null,
    deactivatedAt: record.deactivatedAt || null,
    activatedBy: record.activatedBy || null,
    deactivatedBy: record.deactivatedBy || null,
    updatedAt: record.updatedAt || null,
    metadata: record.metadata || {},
  };
}

async function writeAudit(req, action, details = {}) {
  if (!auditLogger) return;

  const event = {
    eventId: crypto.randomUUID(),
    action,
    actorId: getActor(req),
    resource: "emergency",
    ip: req.ip,
    userAgent: req.get("user-agent") || null,
    timestamp: new Date().toISOString(),
    details,
  };

  if (typeof auditLogger === "function") {
    await auditLogger(event);
    return;
  }

  if (typeof auditLogger.log === "function") {
    await auditLogger.log(event);
    return;
  }

  if (typeof auditLogger.record === "function") {
    await auditLogger.record(event);
  }
}

async function getCurrentState() {
  if (typeof emergencyStore.getCurrentState === "function") {
    return emergencyStore.getCurrentState();
  }

  if (typeof emergencyStore.getStatus === "function") {
    return emergencyStore.getStatus();
  }

  throw new Error(
    "emergencyStore must implement getCurrentState() or getStatus()"
  );
}

async function performEmergencyAction(action, req) {
  const actorId = getActor(req);
  const reason = req.emergencyReason;

  if (action === EMERGENCY_ACTIONS.ACTIVATE) {
    if (emergencyService?.activate) {
      return emergencyService.activate({
        actorId,
        reason,
        requestId: crypto.randomUUID(),
      });
    }

    if (typeof emergencyStore.activate === "function") {
      return emergencyStore.activate({
        actorId,
        reason,
        activatedAt: new Date(),
      });
    }
  }

  if (action === EMERGENCY_ACTIONS.DEACTIVATE) {
    if (emergencyService?.deactivate) {
      return emergencyService.deactivate({
        actorId,
        reason,
        requestId: crypto.randomUUID(),
      });
    }

    if (typeof emergencyStore.deactivate === "function") {
      return emergencyStore.deactivate({
        actorId,
        reason,
        deactivatedAt: new Date(),
      });
    }
  }

  throw new Error(
    `No implementation available for emergency action: ${action}`
  );
}

/**
 * GET /emergency/status
 * View current emergency status.
 */
router.get(
  "/status",
  requireAuthentication,
  asyncHandler(async (req, res) => {
    const state = await getCurrentState();

    res.json({
      success: true,
      data: sanitizeEmergency(state),
    });
  })
);

/**
 * POST /emergency/activate
 * Activate emergency mode.
 */
router.post(
  "/activate",
  requireAuthentication,
  requireAdmin,
  requireReason,
  asyncHandler(async (req, res) => {
    const current = await getCurrentState();

    if (current?.status === EMERGENCY_STATES.ACTIVE) {
      return res.status(409).json({
        success: false,
        message: "Emergency mode is already active",
        data: sanitizeEmergency(current),
      });
    }

    const result = await performEmergencyAction(
      EMERGENCY_ACTIONS.ACTIVATE,
      req
    );

    await writeAudit(req, "emergency.activate", {
      reason: req.emergencyReason,
    });

    res.status(200).json({
      success: true,
      message: "Emergency mode activated",
      data: sanitizeEmergency(result),
    });
  })
);

/**
 * POST /emergency/deactivate
 * Deactivate emergency mode.
 */
router.post(
  "/deactivate",
  requireAuthentication,
  requireAdmin,
  requireReason,
  asyncHandler(async (req, res) => {
    const current = await getCurrentState();

    if (current?.status !== EMERGENCY_STATES.ACTIVE) {
      return res.status(409).json({
        success: false,
        message: "Emergency mode is not active",
        data: sanitizeEmergency(current),
      });
    }

    const result = await performEmergencyAction(
      EMERGENCY_ACTIONS.DEACTIVATE,
      req
    );

    await writeAudit(req, "emergency.deactivate", {
      reason: req.emergencyReason,
    });

    res.status(200).json({
      success: true,
      message: "Emergency mode deactivated",
      data: sanitizeEmergency(result),
    });
  })
);

/**
 * GET /emergency/history
 * List previous emergency events.
 */
router.get(
  "/history",
  requireAuthentication,
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (typeof emergencyStore.listHistory !== "function") {
      throw httpError(501, "Emergency history is not supported");
    }

    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 20, 1),
      100
    );

    const cursor =
      typeof req.query.cursor === "string"
        ? req.query.cursor
        : undefined;

    const result = await emergencyStore.listHistory({
      limit,
      cursor,
    });

    const items = Array.isArray(result)
      ? result
      : result?.items || [];

    res.json({
      success: true,
      data: items.map(sanitizeEmergency),
      pagination: Array.isArray(result)
        ? { limit, nextCursor: null }
        : {
            limit,
            nextCursor: result?.nextCursor || null,
          },
    });
  })
);

/**
 * POST /emergency/check
 * Run an optional emergency-system health check.
 */
router.post(
  "/check",
  requireAuthentication,
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (typeof emergencyService?.healthCheck !== "function") {
      throw httpError(501, "Emergency health check is not configured");
    }

    const result = await emergencyService.healthCheck();

    res.json({
      success: true,
      data: result,
    });
  })
);

/**
 * GET /emergency/health
 * Basic module health endpoint.
 */
router.get("/health", (req, res) => {
  res.json({
    success: true,
    module: "emergency",
    initialized: Boolean(emergencyStore),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Error handler local to this router.
 */
router.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const status = Number.isInteger(err.status) ? err.status : 500;

  if (status >= 500) {
    console.error("[emergency.js]", err);
  }

  res.status(status).json({
    success: false,
    message:
      status >= 500
        ? "An internal server error occurred"
        : err.message,
  });
});


export const initialize = initialize;
export const EMERGENCY_STATES = EMERGENCY_STATES;

Object.assign(router, {
  initialize: initialize,
  EMERGENCY_STATES: EMERGENCY_STATES
});
export default router;
