import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/treasury.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const TRANSACTION_TYPES = new Set([
  "deposit",
  "withdrawal",
  "transfer",
  "fee",
  "reward",
  "adjustment",
]);

const TRANSACTION_STATUSES = new Set([
  "pending",
  "completed",
  "failed",
  "cancelled",
]);

let treasuryStore = null;
let auditLogger = null;
let treasuryService = null;

class TreasuryError extends Error {
  constructor(message, statusCode = 400, code = "TREASURY_ERROR") {
    super(message);
    this.name = "TreasuryError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.treasuryStore !== undefined) {
    treasuryStore = options.treasuryStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.treasuryService !== undefined) {
    treasuryService = options.treasuryService;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireStore() {
  if (!treasuryStore) {
    throw new TreasuryError(
      "Treasury storage has not been initialized",
      503,
      "TREASURY_STORE_UNAVAILABLE"
    );
  }

  return treasuryStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new TreasuryError(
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
    throw new TreasuryError(
      "Administrator permission required",
      403,
      "FORBIDDEN"
    );
  }
}

function validateId(value, field = "id") {
  if (typeof value !== "string" || !value.trim()) {
    throw new TreasuryError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 200) {
  if (typeof value !== "string") {
    throw new TreasuryError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new TreasuryError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function normalizeAmount(value, field = "amount") {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TreasuryError(`${field} must be a decimal string or number`);
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new TreasuryError("Pass financial amounts as decimal strings to preserve precision");
  }
  const amount = String(value).trim();

  if (
    amount.length > 78 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    !/[1-9]/.test(amount)
  ) {
    throw new TreasuryError(`${field} must be a positive decimal value`);
  }

  return amount;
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

function sanitizeTransaction(transaction) {
  if (!transaction || typeof transaction !== "object") {
    return transaction;
  }

  const {
    privateKey,
    encryptedPrivateKey,
    mnemonic,
    seedPhrase,
    secret,
    credentials,
    signingPayload,
    rawSignedTransaction,
    ...safeTransaction
  } = transaction;

  return safeTransaction;
}

function sanitizeTreasurySummary(summary) {
  if (!summary || typeof summary !== "object") {
    return summary;
  }

  const {
    privateKey,
    encryptedPrivateKey,
    mnemonic,
    seedPhrase,
    secret,
    credentials,
    ...safeSummary
  } = summary;

  return safeSummary;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "treasury",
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
    console.error("[treasury] Audit logging failed:", error.message);
  }
}

async function getTreasurySummary(options = {}) {
  const store = requireStore();

  if (typeof store.getSummary !== "function") {
    throw new TreasuryError(
      "Treasury store does not implement getSummary()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const summary = await store.getSummary(options);

  if (!summary) {
    throw new TreasuryError(
      "Treasury summary is unavailable",
      503,
      "TREASURY_SUMMARY_UNAVAILABLE"
    );
  }

  return sanitizeTreasurySummary(summary);
}

async function listTransactions(options = {}) {
  const store = requireStore();

  if (typeof store.listTransactions !== "function") {
    throw new TreasuryError(
      "Treasury store does not implement listTransactions()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.listTransactions(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeTransaction),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeTransaction)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function getTransactionById(transactionId) {
  const store = requireStore();
  const id = validateId(transactionId, "transactionId");

  if (typeof store.findTransactionById !== "function") {
    throw new TreasuryError(
      "Treasury store does not implement findTransactionById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const transaction = await store.findTransactionById(id);

  if (!transaction) {
    throw new TreasuryError(
      "Treasury transaction not found",
      404,
      "TRANSACTION_NOT_FOUND"
    );
  }

  return sanitizeTransaction(transaction);
}

async function createAdjustment(input, actorId) {
  const store = requireStore();

  if (!actorId) {
    throw new TreasuryError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (typeof store.createTransaction !== "function") {
    throw new TreasuryError(
      "Treasury store does not implement createTransaction()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TreasuryError("Request body must be an object");
  }

  const allowedFields = ["assetId", "amount", "direction", "reason"];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new TreasuryError(`Field '${key}' is not allowed`);
    }
  }

  const assetId = validateText(input.assetId, "assetId", 128);
  const amount = normalizeAmount(input.amount);

  if (!["credit", "debit"].includes(input.direction)) {
    throw new TreasuryError("direction must be credit or debit");
  }

  const reason = validateText(input.reason, "reason", 500);

  const transaction = {
    id: crypto.randomUUID(),
    type: "adjustment",
    assetId,
    amount,
    direction: input.direction,
    reason,
    status: "pending",
    createdBy: actorId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Record the adjustment as pending. Balance changes must be applied
  // by a transactional accounting service after approval.
  const created = await store.createTransaction(transaction);

  return sanitizeTransaction(created || transaction);
}

// GET /treasury/summary
router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    requireUser(req);
    requireAdmin(req);

    const summary = await getTreasurySummary();

    res.json({
      success: true,
      data: summary,
    });
  })
);

// GET /treasury/transactions
router.get(
  "/transactions",
  asyncHandler(async (req, res) => {
    requireUser(req);
    requireAdmin(req);

    const { page, limit, offset } = parsePagination(req.query);
    const filters = { page, limit, offset };

    if (req.query.type) {
      if (!TRANSACTION_TYPES.has(req.query.type)) {
        throw new TreasuryError("Invalid transaction type filter");
      }

      filters.type = req.query.type;
    }

    if (req.query.status) {
      if (!TRANSACTION_STATUSES.has(req.query.status)) {
        throw new TreasuryError("Invalid transaction status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.assetId) {
      filters.assetId = validateText(req.query.assetId, "assetId", 128);
    }

    const result = await listTransactions(filters);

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

// GET /treasury/transactions/:transactionId
router.get(
  "/transactions/:transactionId",
  asyncHandler(async (req, res) => {
    requireUser(req);
    requireAdmin(req);

    const transaction = await getTransactionById(
      req.params.transactionId
    );

    res.json({
      success: true,
      data: transaction,
    });
  })
);

// POST /treasury/adjustments
router.post(
  "/adjustments",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const transaction = await createAdjustment(req.body, actorId);

    await recordAudit("treasury.adjustment_created", req, {
      transactionId: transaction.id,
      assetId: transaction.assetId,
      direction: transaction.direction,
      amount: transaction.amount,
    });

    res.status(201).json({
      success: true,
      data: transaction,
      message: "Adjustment recorded as pending; no balance was changed.",
    });
  })
);

// POST /treasury/adjustments/:transactionId/approve
router.post(
  "/adjustments/:transactionId/approve",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const store = requireStore();

    if (
      !treasuryService ||
      typeof treasuryService.approveAdjustment !== "function"
    ) {
      throw new TreasuryError(
        "Treasury accounting service is not configured",
        503,
        "TREASURY_SERVICE_UNAVAILABLE"
      );
    }

    if (typeof store.findTransactionById !== "function") {
      throw new TreasuryError(
        "Treasury store does not implement findTransactionById()",
        503,
        "STORE_METHOD_UNAVAILABLE"
      );
    }

    const transactionId = validateId(
      req.params.transactionId,
      "transactionId"
    );

    const transaction = await store.findTransactionById(transactionId);

    if (!transaction || transaction.type !== "adjustment") {
      throw new TreasuryError(
        "Adjustment not found",
        404,
        "ADJUSTMENT_NOT_FOUND"
      );
    }

    if (transaction.status !== "pending") {
      throw new TreasuryError(
        "Only pending adjustments can be approved",
        409,
        "INVALID_TRANSACTION_STATE"
      );
    }

    // The service must atomically verify the current state, apply a
    // balanced ledger entry, and mark the adjustment approved.
    const approved = await treasuryService.approveAdjustment({
      transaction: sanitizeTransaction(transaction),
      approvedBy: actorId,
    });

    if (!approved) {
      throw new TreasuryError(
        "Adjustment approval failed",
        409,
        "APPROVAL_FAILED"
      );
    }

    await recordAudit("treasury.adjustment_approved", req, {
      transactionId,
    });

    res.json({
      success: true,
      data: sanitizeTransaction(approved),
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[treasury] Request failed:", error);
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
export const getTreasurySummary = getTreasurySummary;
export const listTransactions = listTransactions;
export const getTransactionById = getTransactionById;
export const createAdjustment = createAdjustment;
export const sanitizeTransaction = sanitizeTransaction;
export const TreasuryError = TreasuryError;

Object.assign(router, {
  initialize: initialize,
  getTreasurySummary: getTreasurySummary,
  listTransactions: listTransactions,
  getTransactionById: getTransactionById,
  createAdjustment: createAdjustment,
  sanitizeTransaction: sanitizeTransaction,
  TreasuryError: TreasuryError
});
export default router;
