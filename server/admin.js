import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Admin Routes
 * Version 4.2.0
 *
 * Requires:
 *   express
 *   ./auth
 *   ./permissions
 *
 * Business operations should delegate to existing modules.
 * Never trust admin roles or permissions supplied by clients.
 */

import express from "express";
import auth from "./auth.js";
import permissions from "./permissions.js";

const router = express.Router();

const ROUTE_PREFIX = "/admin";
const ADMIN_ROLE = process.env.BXS_ADMIN_ROLE || "admin";

// ---------------------------------------------------------
// Dependencies
// ---------------------------------------------------------

const services = {
  users: null,
  audit: null,
  monitoring: null,
  emergency: null,
};

function initialize(options = {}) {
  for (const name of Object.keys(services)) {
    if (options[name] !== undefined) {
      services[name] = options[name];
    }
  }

  return undefined;
}

function requireService(name) {
  const service = services[name];

  if (!service) {
    const error = new Error(
      `Admin service "${name}" has not been configured.`
    );
    error.status = 503;
    error.code = "ADMIN_SERVICE_UNAVAILABLE";
    throw error;
  }

  return service;
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function validateObject(value, label) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    const error = new Error(`${label} must be an object.`);
    error.status = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }
}

function validateId(value, label = "id") {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === ""
  ) {
    const error = new Error(`${label} is required.`);
    error.status = 400;
    error.code = "INVALID_ARGUMENT";
    throw error;
  }

  return String(value).trim();
}

function pagination(query = {}) {
  const rawPage = Number.parseInt(query.page, 10);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 1000000) : 1;
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || 20)
  );

  return { page, limit };
}

function auditAction(action) {
  return asyncHandler(async (req, res, next) => {
    res.once("finish", () => {
      const audit = services.audit;
      if (!audit) return;

      const record = {
        action,
        actorId: req.user?.id ?? req.user?._id ?? null,
        requestId: req.id || null,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        timestamp: new Date().toISOString(),
      };

      try {
        const result =
          typeof audit === "function"
            ? audit(record)
            : typeof audit.record === "function"
              ? audit.record(record)
              : null;

        if (result && typeof result.catch === "function") {
          result.catch((error) => {
            console.error("[BXS Admin] Audit recording failed:", error.message);
          });
        }
      } catch (error) {
        console.error("[BXS Admin] Audit recording failed:", error.message);
      }
    });

    next();
  });
}

// ---------------------------------------------------------
// Route protection
// ---------------------------------------------------------

router.use(auth.authenticate);
router.use(permissions.requireRole(ADMIN_ROLE));

// ---------------------------------------------------------
// Admin status
// ---------------------------------------------------------

router.get("/status", asyncHandler(async (req, res) => {
  const monitoring = services.monitoring;

  let monitoringStatus = { available: Boolean(monitoring) };

  if (monitoring && typeof monitoring.getStatus === "function") {
    monitoringStatus = await monitoring.getStatus();
  }

  res.json({
    success: true,
    data: {
      service: "BXS Admin API",
      version: "4.2.0",
      monitoring: monitoringStatus,
    },
    requestId: req.id || null,
  });
}));

// ---------------------------------------------------------
// Users
// ---------------------------------------------------------

router.get(
  "/users",
  permissions.requirePermission("users:read"),
  auditAction("admin.users.list"),
  asyncHandler(async (req, res) => {
    const users = requireService("users");
    const result = await users.list(pagination(req.query));

    res.json({ success: true, data: result });
  })
);

router.get(
  "/users/:userId",
  permissions.requirePermission("users:read"),
  auditAction("admin.users.read"),
  asyncHandler(async (req, res) => {
    const users = requireService("users");
    const userId = validateId(req.params.userId, "userId");
    const user = await users.getById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User not found." },
      });
    }

    res.json({ success: true, data: user });
  })
);

router.patch(
  "/users/:userId",
  permissions.requirePermission("users:write"),
  auditAction("admin.users.update"),
  asyncHandler(async (req, res) => {
    const users = requireService("users");
    const userId = validateId(req.params.userId, "userId");

    validateObject(req.body, "User update");

    // Prevent clients from modifying privilege fields through this route.
    const forbiddenFields = [
      "role",
      "roles",
      "permissions",
      "passwordHash",
      "privateKey",
      "seedPhrase",
    ];

    for (const field of forbiddenFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        return res.status(400).json({
          success: false,
          error: {
            code: "FORBIDDEN_FIELD",
            message: `Field "${field}" cannot be updated through this endpoint.`,
          },
        });
      }
    }

    const updated = await users.update(userId, req.body, {
      actorId: req.user.id ?? req.user._id,
    });

    res.json({ success: true, data: updated });
  })
);

router.post(
  "/users/:userId/disable",
  permissions.requirePermission("users:disable"),
  auditAction("admin.users.disable"),
  asyncHandler(async (req, res) => {
    const users = requireService("users");
    const userId = validateId(req.params.userId, "userId");

    if (String(req.user.id ?? req.user._id) === userId) {
      return res.status(400).json({
        success: false,
        error: {
          code: "SELF_DISABLE_NOT_ALLOWED",
          message: "You cannot disable your own account.",
        },
      });
    }

    const result = await users.disable(userId, {
      actorId: req.user.id ?? req.user._id,
      reason: req.body?.reason,
    });

    res.json({ success: true, data: result });
  })
);

// ---------------------------------------------------------
// Monitoring
// ---------------------------------------------------------

router.get(
  "/monitoring",
  permissions.requirePermission("monitoring:read"),
  auditAction("admin.monitoring.read"),
  asyncHandler(async (req, res) => {
    const monitoring = requireService("monitoring");

    if (typeof monitoring.getStatus !== "function") {
      return res.status(501).json({
        success: false,
        error: {
          code: "OPERATION_NOT_SUPPORTED",
          message: "Monitoring status is not implemented.",
        },
      });
    }

    const status = await monitoring.getStatus();
    res.json({ success: true, data: status });
  })
);

// ---------------------------------------------------------
// Emergency controls
// These operations must be implemented by the existing
// emergency service and must never be simulated here.
// ---------------------------------------------------------

router.post(
  "/emergency/:action",
  permissions.requirePermission("permissions:manage"),
  auditAction("admin.emergency.execute"),
  asyncHandler(async (req, res) => {
    const emergency = requireService("emergency");
    const action = validateId(req.params.action, "action");

    const allowedActions = new Set([
      "pause",
      "resume",
      "status",
    ]);

    if (!allowedActions.has(action)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_EMERGENCY_ACTION",
          message: "Unsupported emergency action.",
        },
      });
    }

    if (typeof emergency.execute !== "function") {
      return res.status(501).json({
        success: false,
        error: {
          code: "OPERATION_NOT_SUPPORTED",
          message: "Emergency operation is not implemented.",
        },
      });
    }

    const result = await emergency.execute(action, {
      actorId: req.user.id ?? req.user._id,
      requestId: req.id,
      reason: req.body?.reason,
    });

    res.json({ success: true, data: result });
  })
);

// ---------------------------------------------------------
// Admin API information
// ---------------------------------------------------------

router.get("/", (req, res) => {
  res.json({
    success: true,
    service: "BXS Admin API",
    version: "4.2.0",
  });
});


export const router = router;
export const initialize = initialize;

Object.assign(router, {
  router: router,
  initialize: initialize
});
export default router;
