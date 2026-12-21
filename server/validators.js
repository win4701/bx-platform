import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/validators.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const VALIDATOR_STATUSES = new Set([
  "pending",
  "active",
  "jailed",
  "inactive",
  "suspended",
  "exited",
]);

let validatorStore = null;
let auditLogger = null;
let validatorService = null;

class ValidatorError extends Error {
  constructor(message, statusCode = 400, code = "VALIDATOR_ERROR") {
    super(message);
    this.name = "ValidatorError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.validatorStore !== undefined) {
    validatorStore = options.validatorStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.validatorService !== undefined) {
    validatorService = options.validatorService;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireStore() {
  if (!validatorStore) {
    throw new ValidatorError(
      "Validator storage has not been initialized",
      503,
      "VALIDATOR_STORE_UNAVAILABLE"
    );
  }

  return validatorStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new ValidatorError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  return userId;
}

function requireAdmin(req) {
  const roles = Array.isArray(req.user?.roles)
    ? req.user.roles
    : [req.user?.role].filter(Boolean);

  if (!roles.includes("admin")) {
    throw new ValidatorError(
      "Administrator permission required",
      403,
      "FORBIDDEN"
    );
  }
}

function validateId(value, field = "validatorId") {
  if (typeof value !== "string" || !value.trim()) {
    throw new ValidatorError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 200) {
  if (typeof value !== "string") {
    throw new ValidatorError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new ValidatorError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function parsePagination(query) {
  const rawPage = Number.parseInt(query.page, 10) || 1;
  const page = Math.min(1000000, Math.max(1, rawPage));
  const requestedLimit =
    Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedLimit));

  return {
    page,
    limit,
    offset: Math.min(Number.MAX_SAFE_INTEGER, (page - 1) * limit),
  };
}

function normalizePositiveAmount(value, field, allowZero = true) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new ValidatorError(`${field} must be a decimal string or number`);
  }

  const amount = String(value).trim();

  if (
    amount.length > 78 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    (!allowZero && !/[1-9]/.test(amount))
  ) {
    throw new ValidatorError(`Invalid ${field}`);
  }

  return amount;
}

function sanitizeValidator(validator) {
  if (!validator || typeof validator !== "object") {
    return validator;
  }

  const {
    privateKey,
    encryptedPrivateKey,
    mnemonic,
    seedPhrase,
    secret,
    credentials,
    signingPayload,
    ...safeValidator
  } = validator;

  return safeValidator;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "validator",
    requestId: req.id || req.requestId || null,
    ip: req.ip,
    timestamp: new Date().toISOString(),
    details,
  };

  try {
    if (typeof auditLogger === "function") {
      await auditLogger(event);
    } else if (typeof auditLogger.record === "function") {
      await auditLogger.record(event);
    } else if (typeof auditLogger.log === "function") {
      await auditLogger.log(event);
    }
  } catch (error) {
    console.error("[validators] Audit logging failed:", error.message);
  }
}

function normalizeRegistrationInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidatorError("Request body must be an object");
  }

  const allowedFields = [
    "name",
    "address",
    "network",
    "commissionRate",
    "metadata",
  ];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new ValidatorError(`Field '${key}' is not allowed`);
    }
  }

  const result = {
    name: validateText(input.name, "name", 100),
    address: validateText(input.address, "address", 256),
    network: validateText(input.network, "network", 80).toLowerCase(),
  };

  if (!/^[a-zA-Z0-9:_-]{20,256}$/.test(result.address)) {
    throw new ValidatorError("Invalid validator address");
  }

  if (input.commissionRate !== undefined) {
    const rate = Number(input.commissionRate);

    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new ValidatorError(
        "commissionRate must be between 0 and 100"
      );
    }

    result.commissionRate = rate;
  } else {
    result.commissionRate = 0;
  }

  if (input.metadata !== undefined) {
    if (
      !input.metadata ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new ValidatorError("metadata must be an object");
    }

    if (
      Buffer.byteLength(JSON.stringify(input.metadata), "utf8") > 8192
    ) {
      throw new ValidatorError("metadata exceeds the maximum size");
    }

    result.metadata = input.metadata;
  }

  return result;
}

async function registerValidator(input, ownerId) {
  const store = requireStore();

  if (!ownerId) {
    throw new ValidatorError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (typeof store.create !== "function") {
    throw new ValidatorError(
      "Validator store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeRegistrationInput(input);

  if (typeof store.findByAddress === "function") {
    const existing = await store.findByAddress({
      network: normalized.network,
      address: normalized.address,
    });

    if (existing) {
      throw new ValidatorError(
        "Validator address is already registered",
        409,
        "VALIDATOR_ALREADY_EXISTS"
      );
    }
  }

  const now = new Date().toISOString();

  const validator = {
    id: crypto.randomUUID(),
    ownerId,
    ...normalized,
    status: "pending",
    totalStake: "0",
    delegatorCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const created = await store.create(validator);

  return sanitizeValidator(created || validator);
}

async function getValidatorById(validatorId) {
  const store = requireStore();
  const id = validateId(validatorId);

  if (typeof store.findById !== "function") {
    throw new ValidatorError(
      "Validator store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const validator = await store.findById(id);

  if (!validator) {
    throw new ValidatorError(
      "Validator not found",
      404,
      "VALIDATOR_NOT_FOUND"
    );
  }

  return sanitizeValidator(validator);
}

async function listValidators(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw new ValidatorError(
      "Validator store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeValidator),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeValidator)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function updateValidator(validatorId, input) {
  const store = requireStore();
  const id = validateId(validatorId);

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidatorError("Request body must be an object");
  }

  const allowedFields = ["name", "commissionRate", "metadata"];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new ValidatorError(`Field '${key}' is not allowed`);
    }
  }

  const updates = {};

  if (input.name !== undefined) {
    updates.name = validateText(input.name, "name", 100);
  }

  if (input.commissionRate !== undefined) {
    const rate = Number(input.commissionRate);

    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new ValidatorError(
        "commissionRate must be between 0 and 100"
      );
    }

    updates.commissionRate = rate;
  }

  if (input.metadata !== undefined) {
    if (
      !input.metadata ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new ValidatorError("metadata must be an object");
    }

    if (
      Buffer.byteLength(JSON.stringify(input.metadata), "utf8") > 8192
    ) {
      throw new ValidatorError("metadata exceeds the maximum size");
    }

    updates.metadata = input.metadata;
  }

  if (Object.keys(updates).length === 0) {
    throw new ValidatorError("No valid fields provided");
  }

  if (typeof store.update !== "function") {
    throw new ValidatorError(
      "Validator store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  await getValidatorById(id);

  const updated = await store.update(id, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new ValidatorError(
      "Validator could not be updated",
      409,
      "UPDATE_FAILED"
    );
  }

  return sanitizeValidator(updated);
}

async function setValidatorStatus(validatorId, status, actorId) {
  const store = requireStore();
  const id = validateId(validatorId);

  if (!VALIDATOR_STATUSES.has(status)) {
    throw new ValidatorError("Invalid validator status");
  }

  if (typeof store.update !== "function") {
    throw new ValidatorError(
      "Validator store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  await getValidatorById(id);

  const updated = await store.update(id, {
    status,
    statusUpdatedBy: actorId,
    statusUpdatedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new ValidatorError(
      "Validator status could not be updated",
      409,
      "UPDATE_FAILED"
    );
  }

  return sanitizeValidator(updated);
}

async function getValidatorStats() {
  const store = requireStore();

  if (typeof store.getStats !== "function") {
    throw new ValidatorError(
      "Validator store does not implement getStats()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  return store.getStats();
}

// GET /validators
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = parsePagination(req.query);
    const filters = { page, limit, offset };

    if (req.query.status) {
      if (!VALIDATOR_STATUSES.has(req.query.status)) {
        throw new ValidatorError("Invalid validator status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.network) {
      filters.network = validateText(
        req.query.network,
        "network",
        80
      ).toLowerCase();
    }

    const result = await listValidators(filters);

    res.json({
      success: true,
      data: result.items,
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    });
  })
);

// GET /validators/stats
router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const stats = await getValidatorStats();

    res.json({
      success: true,
      data: stats,
    });
  })
);

// GET /validators/:validatorId
router.get(
  "/:validatorId",
  asyncHandler(async (req, res) => {
    const validator = await getValidatorById(req.params.validatorId);

    res.json({
      success: true,
      data: validator,
    });
  })
);

// POST /validators
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const validator = await registerValidator(req.body, ownerId);

    await recordAudit("validator.registered", req, {
      validatorId: validator.id,
      network: validator.network,
    });

    res.status(201).json({
      success: true,
      data: validator,
    });
  })
);

// PATCH /validators/:validatorId
router.patch(
  "/:validatorId",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const current = await getValidatorById(req.params.validatorId);

    if (String(current.ownerId) !== String(ownerId)) {
      requireAdmin(req);
    }

    const validator = await updateValidator(
      req.params.validatorId,
      req.body
    );

    await recordAudit("validator.updated", req, {
      validatorId: validator.id,
    });

    res.json({
      success: true,
      data: validator,
    });
  })
);

// POST /validators/:validatorId/status
router.post(
  "/:validatorId/status",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const status = req.body?.status;

    const validator = await setValidatorStatus(
      req.params.validatorId,
      status,
      actorId
    );

    await recordAudit("validator.status_changed", req, {
      validatorId: validator.id,
      status: validator.status,
    });

    res.json({
      success: true,
      data: validator,
    });
  })
);

// GET /validators/:validatorId/chain-status
router.get(
  "/:validatorId/chain-status",
  asyncHandler(async (req, res) => {
    const validator = await getValidatorById(req.params.validatorId);

    if (
      !validatorService ||
      typeof validatorService.getChainStatus !== "function"
    ) {
      throw new ValidatorError(
        "Validator chain service is not configured",
        503,
        "VALIDATOR_SERVICE_UNAVAILABLE"
      );
    }

    const chainStatus = await validatorService.getChainStatus({
      validator: sanitizeValidator(validator),
    });

    res.json({
      success: true,
      data: chainStatus,
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[validators] Request failed:", error);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: error.code || "INTERNAL_SERVER_ERROR",
      message:
        statusCode >= 500 && statusCode !== 503
          ? "Internal server error"
          : error.message,
    },
  });
});



export const initialize = initialize;
export const registerValidator = registerValidator;
export const getValidatorById = getValidatorById;
export const listValidators = listValidators;
export const updateValidator = updateValidator;
export const setValidatorStatus = setValidatorStatus;
export const getValidatorStats = getValidatorStats;
export const sanitizeValidator = sanitizeValidator;
export const ValidatorError = ValidatorError;

Object.assign(router, {
  initialize: initialize,
  registerValidator: registerValidator,
  getValidatorById: getValidatorById,
  listValidators: listValidators,
  updateValidator: updateValidator,
  setValidatorStatus: setValidatorStatus,
  getValidatorStats: getValidatorStats,
  sanitizeValidator: sanitizeValidator,
  ValidatorError: ValidatorError
});
export default router;
