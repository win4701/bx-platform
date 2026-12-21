import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Users API
 * Version 3
 *
 * Dependencies:
 *   npm install express bcryptjs
 *
 * Configure the database adapter with initialize().
 * Never store plaintext passwords or return password hashes.
 */

import express from "express";
import bcrypt from "bcryptjs";
import auth from "./auth.js";
import * as permissions from "./permissions.js";

const router = express.Router();

const config = {
  bcryptRounds: Math.min(15, Math.max(10, Number.parseInt(process.env.BCRYPT_ROUNDS || "12", 10) || 12)),
  defaultLimit: 20,
  maxLimit: 100,
  passwordMinLength: 12,
};

let userStore = null;
let auditLogger = null;

// ---------------------------------------------------------
// Initialization
// ---------------------------------------------------------

function initialize(options = {}) {
  if (options.userStore !== undefined) {
    userStore = options.userStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  return undefined;
}

function requireStore() {
  if (!userStore) {
    const error = new Error("Users database adapter is not configured.");
    error.status = 503;
    error.code = "USER_STORE_UNAVAILABLE";
    throw error;
  }

  return userStore;
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

// ---------------------------------------------------------
// Validation and safe serialization
// ---------------------------------------------------------

function normalizeEmail(email) {
  if (typeof email !== "string") {
    throw httpError(400, "INVALID_EMAIL", "A valid email is required.");
  }

  const normalized = email.trim().toLowerCase();

  if (
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    throw httpError(400, "INVALID_EMAIL", "A valid email is required.");
  }

  return normalized;
}

function validatePassword(password) {
  if (
    typeof password !== "string" ||
    password.length < config.passwordMinLength ||
    password.length > 128
  ) {
    throw httpError(
      400,
      "INVALID_PASSWORD",
      `Password must be between ${config.passwordMinLength} and 128 characters.`
    );
  }

  return password;
}

function validateUserId(id) {
  if (
    id === undefined ||
    id === null ||
    String(id).trim() === "" ||
    String(id).length > 128
  ) {
    throw httpError(400, "INVALID_USER_ID", "A valid user ID is required.");
  }

  return String(id).trim();
}

function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    config.maxLimit,
    Math.max(1, Number.parseInt(query.limit, 10) || config.defaultLimit)
  );

  return { page, limit };
}

function sanitizeUser(user) {
  if (!user) return null;

  const source =
    typeof user.toJSON === "function" ? user.toJSON() : { ...user };

  for (const key of [
    "password",
    "passwordHash",
    "password_hash",
    "privateKey",
    "private_key",
    "seedPhrase",
    "recoveryPhrase",
    "refreshToken",
    "resetToken",
    "mfaSecret",
  ]) {
    delete source[key];
  }

  return source;
}

function audit(action, req, metadata = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: req.user?.id ?? req.user?._id ?? null,
    requestId: req.id ?? null,
    timestamp: new Date().toISOString(),
    ...metadata,
  };

  try {
    const result =
      typeof auditLogger === "function"
        ? auditLogger(event)
        : auditLogger.record?.(event);

    if (result && typeof result.catch === "function") {
      result.catch((error) => {
        console.error("[BXS Users] Audit write failed:", error.message);
      });
    }
  } catch (error) {
    console.error("[BXS Users] Audit write failed:", error.message);
  }
}

// ---------------------------------------------------------
// Service functions
//
// The configured adapter should implement the relevant methods:
// create, findByEmail, findById, list, update, disable.
// ---------------------------------------------------------

async function create(payload) {
  const store = requireStore();

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw httpError(400, "INVALID_USER", "User data must be an object.");
  }

  const email = normalizeEmail(payload.email);
  const password = validatePassword(payload.password);

  if (typeof store.findByEmail !== "function" ||
      typeof store.create !== "function") {
    throw httpError(
      503,
      "USER_STORE_UNAVAILABLE",
      "User creation is not supported by the configured adapter."
    );
  }

  const existing = await store.findByEmail(email);

  if (existing) {
    throw httpError(409, "EMAIL_ALREADY_EXISTS", "Email is already registered.");
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

  // Whitelist public registration fields; ignore client-supplied roles,
  // permissions, status flags, and wallet ownership.
  const record = {
    email,
    passwordHash,
    ...(payload.displayName !== undefined
      ? (() => {
          if (typeof payload.displayName !== "string" || payload.displayName.trim().length > 100) {
            throw httpError(400, "INVALID_DISPLAY_NAME", "Display name must be a string up to 100 characters.");
          }
          return { displayName: payload.displayName.trim() };
        })()
      : {}),
  };

  const created = await store.create(record);

  return sanitizeUser(created);
}

async function getById(id) {
  const store = requireStore();
  const userId = validateUserId(id);

  if (typeof store.findById !== "function") {
    throw httpError(503, "USER_STORE_UNAVAILABLE", "User lookup is unavailable.");
  }

  const user = await store.findById(userId);
  return sanitizeUser(user);
}

async function list(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw httpError(503, "USER_STORE_UNAVAILABLE", "User listing is unavailable.");
  }

  const page = Math.min(1000000, Math.max(1, Number.parseInt(options.page, 10) || 1));
  const limit = Math.min(config.maxLimit, Math.max(1, Number.parseInt(options.limit, 10) || config.defaultLimit));

  const result = await store.list({ page, limit });

  if (Array.isArray(result)) {
    return result.map(sanitizeUser);
  }

  return {
    ...result,
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeUser)
      : [],
  };
}

async function update(id, payload, options = {}) {
  const store = requireStore();
  const userId = validateUserId(id);

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw httpError(400, "INVALID_USER_UPDATE", "Update data must be an object.");
  }

  if (typeof store.update !== "function") {
    throw httpError(503, "USER_STORE_UNAVAILABLE", "User updates are unavailable.");
  }

  const allowedFields = ["displayName", "avatarUrl", "locale"];
  const updateData = {};

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      if (typeof payload[field] !== "string" || payload[field].length > 500) {
        throw httpError(400, "INVALID_USER_FIELD", `Invalid field: ${field}.`);
      }

      updateData[field] = payload[field].trim();
    }
  }

  if (Object.keys(updateData).length === 0) {
    throw httpError(400, "EMPTY_UPDATE", "No permitted fields to update.");
  }

  const updated = await store.update(userId, updateData, {
    actorId: options.actorId,
  });

  return sanitizeUser(updated);
}

async function disable(id, options = {}) {
  const store = requireStore();
  const userId = validateUserId(id);

  if (typeof store.disable !== "function") {
    throw httpError(503, "USER_STORE_UNAVAILABLE", "User disabling is unavailable.");
  }

  const result = await store.disable(userId, {
    actorId: options.actorId,
    reason: typeof options.reason === "string"
      ? options.reason.slice(0, 500)
      : undefined,
  });

  return sanitizeUser(result);
}

// ---------------------------------------------------------
// Public registration
// If registration is already handled elsewhere, remove this route
// and use the existing registration flow.
// ---------------------------------------------------------

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const user = await create(req.body);

    res.status(201).json({
      success: true,
      data: user,
      requestId: req.id ?? null,
    });
  })
);

// ---------------------------------------------------------
// Authenticated self-service routes
// ---------------------------------------------------------

router.get(
  "/me",
  auth.authenticate,
  asyncHandler(async (req, res) => {
    const id = validateUserId(req.user.id ?? req.user._id);
    const user = await getById(id);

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
  "/me",
  auth.authenticate,
  asyncHandler(async (req, res) => {
    const id = validateUserId(req.user.id ?? req.user._id);
    const user = await update(id, req.body, { actorId: id });

    audit("users.profile.update", req, { targetUserId: id });

    res.json({ success: true, data: user });
  })
);

// ---------------------------------------------------------
// Administrative routes
// Keep these aligned with server/admin.js permissions.
// ---------------------------------------------------------

router.get(
  "/",
  auth.authenticate,
  permissions.requirePermission("users:read"),
  asyncHandler(async (req, res) => {
    const result = await list(parsePagination(req.query));
    res.json({ success: true, data: result });
  })
);

router.get(
  "/:userId",
  auth.authenticate,
  permissions.requirePermission("users:read"),
  asyncHandler(async (req, res) => {
    const user = await getById(req.params.userId);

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
  "/:userId",
  auth.authenticate,
  permissions.requirePermission("users:write"),
  asyncHandler(async (req, res) => {
    const targetId = validateUserId(req.params.userId);
    const user = await update(targetId, req.body, {
      actorId: req.user.id ?? req.user._id,
    });

    audit("users.admin.update", req, { targetUserId: targetId });

    res.json({ success: true, data: user });
  })
);

router.post(
  "/:userId/disable",
  auth.authenticate,
  permissions.requirePermission("users:disable"),
  asyncHandler(async (req, res) => {
    const targetId = validateUserId(req.params.userId);
    const actorId = validateUserId(req.user.id ?? req.user._id);

    if (targetId === actorId) {
      throw httpError(
        400,
        "SELF_DISABLE_NOT_ALLOWED",
        "You cannot disable your own account."
      );
    }

    const result = await disable(targetId, {
      actorId,
      reason: req.body?.reason,
    });

    audit("users.admin.disable", req, { targetUserId: targetId });

    res.json({ success: true, data: result });
  })
);

// ---------------------------------------------------------
// Exports
// ---------------------------------------------------------


export const router = router;
export const initialize = initialize;
export const create = create;
export const getById = getById;
export const list = list;
export const update = update;
export const disable = disable;
export const sanitizeUser = sanitizeUser;
export const config = Object.freeze(config);
export const version = "4.2.0";

Object.assign(router, {
  router: router,
  initialize: initialize,
  create: create,
  getById: getById,
  list: list,
  update: update,
  disable: disable,
  sanitizeUser: sanitizeUser,
  config: Object.freeze(config),
  version: "4.2.0"
});
export default router;
