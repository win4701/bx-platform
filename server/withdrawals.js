import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/withdrawals.js
"use strict";

const express = require("express");
const crypto = require("crypto");

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const WITHDRAWAL_STATUSES = new Set([
  "pending",
  "reviewing",
  "approved",
  "processing",
  "completed",
  "rejected",
  "cancelled",
  "failed",
]);

const NETWORKS = new Set([
  "ethereum",
  "polygon",
  "bsc",
  "bitcoin",
  "solana",
  "avalanche",
  "arbitrum",
  "optimism",
  "base",
  "custom",
]);

let withdrawalStore = null;
let walletStore = null;
let auditLogger = null;
let withdrawalProcessor = null;
let authorizationService = null;

class WithdrawalError extends Error {
  constructor(message, statusCode = 400, code = "WITHDRAWAL_ERROR") {
    super(message);
    this.name = "WithdrawalError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.withdrawalStore !== undefined) {
    withdrawalStore = options.withdrawalStore;
  }

  if (options.walletStore !== undefined) {
    walletStore = options.walletStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.withdrawalProcessor !== undefined) {
    withdrawalProcessor = options.withdrawalProcessor;
  }

  if (options.authorizationService !== undefined) {
    authorizationService = options.authorizationService;
  }

  return module.exports;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireStore() {
  if (!withdrawalStore) {
    throw new WithdrawalError(
      "Withdrawal storage has not been initialized",
      503,
      "WITHDRAWAL_STORE_UNAVAILABLE"
    );
  }

  return withdrawalStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new WithdrawalError(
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
    throw new WithdrawalError(
      "Administrator permission required",
      403,
      "FORBIDDEN"
    );
  }
}

function validateId(value, field = "withdrawalId") {
  if (typeof value !== "string" || !value.trim()) {
    throw new WithdrawalError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 256) {
  if (typeof value !== "string") {
    throw new WithdrawalError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new WithdrawalError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function normalizeAmount(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new WithdrawalError(
      "amount must be a decimal string or number"
    );
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new WithdrawalError("Pass financial amounts as decimal strings to preserve precision");
  }
  const amount = String(value).trim();

  if (
    amount.length > 78 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    !/[1-9]/.test(amount)
  ) {
    throw new WithdrawalError(
      "amount must be a positive decimal value"
    );
  }

  return amount;
}

function normalizeNetwork(value) {
  const network = validateText(value, "network", 50).toLowerCase();

  if (!NETWORKS.has(network)) {
    throw new WithdrawalError("Unsupported blockchain network");
  }

  return network;
}

function normalizeAddress(value) {
  const address = validateText(value, "destinationAddress", 256);

  // This is only a basic input filter. Chain-specific address
  // validation must be performed by the blockchain integration.
  if (!/^[a-zA-Z0-9:_-]+$/.test(address) || address.length < 20) {
    throw new WithdrawalError("Invalid destination address");
  }

  return address;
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

function sanitizeWithdrawal(withdrawal) {
  if (!withdrawal || typeof withdrawal !== "object") {
    return withdrawal;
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
    ...safeWithdrawal
  } = withdrawal;

  return safeWithdrawal;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "withdrawal",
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
    console.error("[withdrawals] Audit logging failed:", error.message);
  }
}

async function assertWalletOwnership(walletId, ownerId) {
  if (!walletStore || typeof walletStore.findById !== "function") {
    throw new WithdrawalError(
      "Wallet storage is not configured",
      503,
      "WALLET_STORE_UNAVAILABLE"
    );
  }

  const wallet = await walletStore.findById(walletId);

  if (!wallet) {
    throw new WithdrawalError(
      "Wallet not found",
      404,
      "WALLET_NOT_FOUND"
    );
  }

  if (String(wallet.ownerId) !== String(ownerId)) {
    throw new WithdrawalError("Access denied", 403, "FORBIDDEN");
  }

  if (wallet.status && wallet.status !== "active") {
    throw new WithdrawalError(
      "Wallet is not active",
      409,
      "WALLET_NOT_ACTIVE"
    );
  }

  return wallet;
}

function normalizeCreateInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new WithdrawalError("Request body must be an object");
  }

  const allowedFields = [
    "walletId",
    "destinationAddress",
    "amount",
    "assetId",
    "network",
    "memo",
    "idempotencyKey",
  ];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new WithdrawalError(`Field '${key}' is not allowed`);
    }
  }

  const normalized = {
    walletId: validateId(input.walletId, "walletId"),
    destinationAddress: normalizeAddress(input.destinationAddress),
    amount: normalizeAmount(input.amount),
    network: normalizeNetwork(input.network),
    idempotencyKey:
      input.idempotencyKey === undefined
        ? crypto.randomUUID()
        : validateText(input.idempotencyKey, "idempotencyKey", 128),
  };

  if (input.assetId !== undefined && input.assetId !== null) {
    normalized.assetId = validateId(input.assetId, "assetId");
  }

  if (input.memo !== undefined) {
    if (typeof input.memo !== "string" || input.memo.length > 500) {
      throw new WithdrawalError(
        "memo must be a string up to 500 characters"
      );
    }

    normalized.memo = input.memo.trim();
  }

  return normalized;
}

async function createWithdrawal(input, ownerId) {
  const store = requireStore();

  if (!ownerId) {
    throw new WithdrawalError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (
    typeof store.create !== "function" ||
    typeof store.findByIdempotencyKey !== "function"
  ) {
    throw new WithdrawalError(
      "Withdrawal store must implement create() and findByIdempotencyKey()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeCreateInput(input);
  const wallet = await assertWalletOwnership(
    normalized.walletId,
    ownerId
  );

  if (
    wallet.network &&
    wallet.network.toLowerCase() !== normalized.network
  ) {
    throw new WithdrawalError(
      "Withdrawal network does not match wallet network",
      400,
      "NETWORK_MISMATCH"
    );
  }

  // Idempotency keys must be unique per owner. The database should
  // enforce this with a unique constraint to handle concurrent requests.
  const existing = await store.findByIdempotencyKey({
    ownerId,
    idempotencyKey: normalized.idempotencyKey,
  });

  if (existing) {
    return sanitizeWithdrawal(existing);
  }

  const now = new Date().toISOString();

  const withdrawal = {
    id: crypto.randomUUID(),
    ownerId,
    walletId: normalized.walletId,
    sourceAddress: wallet.address || null,
    destinationAddress: normalized.destinationAddress,
    amount: normalized.amount,
    assetId: normalized.assetId || null,
    network: normalized.network,
    memo: normalized.memo || "",
    idempotencyKey: normalized.idempotencyKey,
    status: "pending",
    fee: null,
    txHash: null,
    failureReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const created = await store.create(withdrawal);

  return sanitizeWithdrawal(created || withdrawal);
}

async function getWithdrawalById(withdrawalId) {
  const store = requireStore();
  const id = validateId(withdrawalId);

  if (typeof store.findById !== "function") {
    throw new WithdrawalError(
      "Withdrawal store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const withdrawal = await store.findById(id);

  if (!withdrawal) {
    throw new WithdrawalError(
      "Withdrawal not found",
      404,
      "WITHDRAWAL_NOT_FOUND"
    );
  }

  return sanitizeWithdrawal(withdrawal);
}

async function listWithdrawals(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw new WithdrawalError(
      "Withdrawal store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeWithdrawal),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeWithdrawal)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function cancelWithdrawal(withdrawalId, ownerId) {
  const store = requireStore();
  const withdrawal = await getWithdrawalById(withdrawalId);

  if (String(withdrawal.ownerId) !== String(ownerId)) {
    throw new WithdrawalError("Access denied", 403, "FORBIDDEN");
  }

  if (withdrawal.status !== "pending") {
    throw new WithdrawalError(
      "Only pending withdrawals can be cancelled",
      409,
      "WITHDRAWAL_NOT_CANCELLABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new WithdrawalError(
      "Withdrawal store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const updated = await store.update(withdrawal.id, {
    status: "cancelled",
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new WithdrawalError(
      "Withdrawal could not be cancelled",
      409,
      "CANCEL_FAILED"
    );
  }

  return sanitizeWithdrawal(updated);
}

async function reviewWithdrawal(withdrawalId, adminId, decision, reason = "") {
  const store = requireStore();
  const withdrawal = await getWithdrawalById(withdrawalId);

  if (!["approved", "rejected"].includes(decision)) {
    throw new WithdrawalError(
      "Decision must be approved or rejected"
    );
  }

  if (withdrawal.status !== "pending" && withdrawal.status !== "reviewing") {
    throw new WithdrawalError(
      "Withdrawal is no longer awaiting review",
      409,
      "INVALID_WITHDRAWAL_STATE"
    );
  }

  if (typeof store.update !== "function") {
    throw new WithdrawalError(
      "Withdrawal store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const updated = await store.update(withdrawal.id, {
    status: decision,
    failureReason: decision === "rejected" ? String(reason).slice(0, 500) : null,
    reviewedBy: adminId,
    reviewedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new WithdrawalError(
      "Withdrawal review failed",
      409,
      "REVIEW_FAILED"
    );
  }

  return sanitizeWithdrawal(updated);
}

// GET /withdrawals
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const { page, limit, offset } = parsePagination(req.query);

    const filters = { ownerId, page, limit, offset };

    if (req.query.status) {
      if (!WITHDRAWAL_STATUSES.has(req.query.status)) {
        throw new WithdrawalError("Invalid withdrawal status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.network) {
      filters.network = normalizeNetwork(req.query.network);
    }

    const result = await listWithdrawals(filters);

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

// GET /withdrawals/:withdrawalId
router.get(
  "/:withdrawalId",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const withdrawal = await getWithdrawalById(req.params.withdrawalId);

    if (String(withdrawal.ownerId) !== String(ownerId)) {
      throw new WithdrawalError("Access denied", 403, "FORBIDDEN");
    }

    res.json({
      success: true,
      data: withdrawal,
    });
  })
);

// POST /withdrawals
// Creates a request only. No funds are sent from this endpoint.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const withdrawal = await createWithdrawal(req.body, ownerId);

    await recordAudit("withdrawal.created", req, {
      withdrawalId: withdrawal.id,
      network: withdrawal.network,
      amount: withdrawal.amount,
    });

    res.status(201).json({
      success: true,
      data: withdrawal,
      message: "Withdrawal request created and awaiting review.",
    });
  })
);

// POST /withdrawals/:withdrawalId/cancel
router.post(
  "/:withdrawalId/cancel",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const withdrawal = await cancelWithdrawal(
      req.params.withdrawalId,
      ownerId
    );

    await recordAudit("withdrawal.cancelled", req, {
      withdrawalId: withdrawal.id,
    });

    res.json({
      success: true,
      data: withdrawal,
    });
  })
);

// POST /withdrawals/:withdrawalId/review
// Only an administrator can approve or reject a request.
router.post(
  "/:withdrawalId/review",
  asyncHandler(async (req, res) => {
    requireUser(req);
    requireAdmin(req);

    const decision = req.body?.decision;

    const withdrawal = await reviewWithdrawal(
      req.params.withdrawalId,
      getUserId(req),
      decision,
      req.body?.reason || ""
    );

    await recordAudit(`withdrawal.${decision}`, req, {
      withdrawalId: withdrawal.id,
    });

    res.json({
      success: true,
      data: withdrawal,
    });
  })
);

// POST /withdrawals/:withdrawalId/submit
// Sending requires an explicitly configured secure processor.
router.post(
  "/:withdrawalId/submit",
  asyncHandler(async (req, res) => {
    requireUser(req);
    requireAdmin(req);

    const store = requireStore();
    const withdrawal = await getWithdrawalById(req.params.withdrawalId);

    if (withdrawal.status !== "approved") {
      throw new WithdrawalError(
        "Only approved withdrawals can be submitted",
        409,
        "WITHDRAWAL_NOT_APPROVED"
      );
    }

    if (
      !withdrawalProcessor ||
      typeof withdrawalProcessor.submit !== "function"
    ) {
      throw new WithdrawalError(
        "Withdrawal processor is not configured",
        503,
        "WITHDRAWAL_PROCESSOR_UNAVAILABLE"
      );
    }

    if (typeof store.update !== "function") {
      throw new WithdrawalError(
        "Withdrawal store does not implement update()",
        503,
        "STORE_METHOD_UNAVAILABLE"
      );
    }

    const processing = await store.update(withdrawal.id, {
      status: "processing",
      updatedAt: new Date().toISOString(),
    });

    if (!processing) {
      throw new WithdrawalError(
        "Unable to mark withdrawal as processing",
        409,
        "STATE_CONFLICT"
      );
    }

    try {
      const result = await withdrawalProcessor.submit(
        sanitizeWithdrawal(withdrawal)
      );

      if (!result || typeof result.txHash !== "string" || !result.txHash) {
        throw new Error("Processor did not return a transaction hash");
      }

      const updated = await store.update(withdrawal.id, {
        status: "processing",
        txHash: result.txHash,
        updatedAt: new Date().toISOString(),
      });

      await recordAudit("withdrawal.submitted", req, {
        withdrawalId: withdrawal.id,
        txHash: result.txHash,
      });

      res.status(202).json({
        success: true,
        data: sanitizeWithdrawal(updated || {
          ...withdrawal,
          status: "processing",
          txHash: result.txHash,
        }),
      });
    } catch (error) {
      // A network timeout does not prove that broadcasting failed.
      // Keep the record in processing for reconciliation; do not blindly retry.
      await store.update(withdrawal.id, {
        status: "processing",
        failureReason: "Submission outcome requires reconciliation",
        updatedAt: new Date().toISOString(),
      });

      throw new WithdrawalError(
        "Submission outcome is uncertain; reconcile the blockchain transaction before retrying",
        502,
        "WITHDRAWAL_OUTCOME_UNCERTAIN"
      );
    }
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[withdrawals] Request failed:", error);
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

module.exports = router;

module.exports.initialize = initialize;
module.exports.createWithdrawal = createWithdrawal;
module.exports.getWithdrawalById = getWithdrawalById;
module.exports.listWithdrawals = listWithdrawals;
module.exports.cancelWithdrawal = cancelWithdrawal;
module.exports.reviewWithdrawal = reviewWithdrawal;
module.exports.sanitizeWithdrawal = sanitizeWithdrawal;
module.exports.WithdrawalError = WithdrawalError;
