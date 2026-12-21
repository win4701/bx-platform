import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/bridge.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const BRIDGE_STATUSES = new Set([
  "pending",
  "quoted",
  "processing",
  "confirming",
  "completed",
  "failed",
  "cancelled",
  "refunded",
]);

let bridgeStore = null;
let walletStore = null;
let bridgeService = null;
let auditLogger = null;

class BridgeError extends Error {
  constructor(message, statusCode = 400, code = "BRIDGE_ERROR") {
    super(message);
    this.name = "BridgeError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.bridgeStore !== undefined) {
    bridgeStore = options.bridgeStore;
  }

  if (options.walletStore !== undefined) {
    walletStore = options.walletStore;
  }

  if (options.bridgeService !== undefined) {
    bridgeService = options.bridgeService;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new BridgeError(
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
    throw new BridgeError(
      "Administrator permission required",
      403,
      "FORBIDDEN"
    );
  }
}

function requireBridgeStore() {
  if (!bridgeStore) {
    throw new BridgeError(
      "Bridge storage has not been initialized",
      503,
      "BRIDGE_STORE_UNAVAILABLE"
    );
  }

  return bridgeStore;
}

function validateId(value, field = "id") {
  if (typeof value !== "string" || !value.trim()) {
    throw new BridgeError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 256) {
  if (typeof value !== "string") {
    throw new BridgeError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new BridgeError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function normalizeAmount(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new BridgeError("amount must be a decimal string or number");
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new BridgeError("Numeric amount is unsafe; provide a decimal string");
  }

  const amount = String(value).trim();

  if (
    amount.length > 78 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    !/[1-9]/.test(amount)
  ) {
    throw new BridgeError("amount must be a positive decimal value");
  }

  return amount;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requestedLimit =
    Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedLimit));

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

function sanitizeBridgeTransfer(transfer) {
  if (!transfer || typeof transfer !== "object") {
    return transfer;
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
    ...safeTransfer
  } = transfer;

  return safeTransfer;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "bridge",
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
    console.error("[bridge] Audit logging failed:", error.message);
  }
}

function normalizeTransferInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new BridgeError("Request body must be an object");
  }

  const allowed = [
    "sourceNetwork",
    "destinationNetwork",
    "sourceAsset",
    "destinationAsset",
    "sourceWalletId",
    "destinationAddress",
    "amount",
    "idempotencyKey",
  ];

  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw new BridgeError(`Field '${key}' is not allowed`);
    }
  }

  const sourceNetwork = validateText(
    input.sourceNetwork,
    "sourceNetwork",
    80
  );

  const destinationNetwork = validateText(
    input.destinationNetwork,
    "destinationNetwork",
    80
  );

  if (sourceNetwork.toLowerCase() === destinationNetwork.toLowerCase()) {
    throw new BridgeError(
      "Source and destination networks must be different"
    );
  }

  const result = {
    sourceNetwork,
    destinationNetwork,
    sourceAsset: validateText(input.sourceAsset, "sourceAsset", 100),
    destinationAsset: validateText(
      input.destinationAsset,
      "destinationAsset",
      100
    ),
    sourceWalletId: validateId(input.sourceWalletId, "sourceWalletId"),
    destinationAddress: validateText(
      input.destinationAddress,
      "destinationAddress",
      256
    ),
    amount: normalizeAmount(input.amount),
    idempotencyKey:
      input.idempotencyKey === undefined
        ? crypto.randomUUID()
        : validateText(input.idempotencyKey, "idempotencyKey", 128),
  };

  if (!/^[a-zA-Z0-9:_-]{20,256}$/.test(result.destinationAddress)) {
    throw new BridgeError("Invalid destination address");
  }

  return result;
}

async function assertSourceWallet(walletId, ownerId, sourceNetwork) {
  if (!walletStore || typeof walletStore.findById !== "function") {
    throw new BridgeError(
      "Wallet storage is not configured",
      503,
      "WALLET_STORE_UNAVAILABLE"
    );
  }

  const wallet = await walletStore.findById(walletId);

  if (!wallet) {
    throw new BridgeError(
      "Source wallet not found",
      404,
      "WALLET_NOT_FOUND"
    );
  }

  if (String(wallet.ownerId) !== String(ownerId)) {
    throw new BridgeError("Access denied", 403, "FORBIDDEN");
  }

  if (wallet.status && wallet.status !== "active") {
    throw new BridgeError(
      "Source wallet is not active",
      409,
      "WALLET_NOT_ACTIVE"
    );
  }

  if (
    wallet.network &&
    wallet.network.toLowerCase() !== sourceNetwork.toLowerCase()
  ) {
    throw new BridgeError(
      "Source wallet network mismatch",
      400,
      "NETWORK_MISMATCH"
    );
  }

  return wallet;
}

async function createBridgeTransfer(input, ownerId) {
  const store = requireBridgeStore();

  if (!ownerId) {
    throw new BridgeError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (
    typeof store.create !== "function" ||
    typeof store.findByIdempotencyKey !== "function"
  ) {
    throw new BridgeError(
      "Bridge store must implement create() and findByIdempotencyKey()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  if (
    !bridgeService ||
    typeof bridgeService.getQuote !== "function"
  ) {
    throw new BridgeError(
      "Bridge quote service is not configured",
      503,
      "BRIDGE_SERVICE_UNAVAILABLE"
    );
  }

  const normalized = normalizeTransferInput(input);

  const existing = await store.findByIdempotencyKey({
    ownerId,
    idempotencyKey: normalized.idempotencyKey,
  });

  if (existing) {
    return sanitizeBridgeTransfer(existing);
  }

  const wallet = await assertSourceWallet(
    normalized.sourceWalletId,
    ownerId,
    normalized.sourceNetwork
  );

  const quote = await bridgeService.getQuote({
    sourceNetwork: normalized.sourceNetwork,
    destinationNetwork: normalized.destinationNetwork,
    sourceAsset: normalized.sourceAsset,
    destinationAsset: normalized.destinationAsset,
    amount: normalized.amount,
    destinationAddress: normalized.destinationAddress,
  });

  if (!quote || typeof quote !== "object") {
    throw new BridgeError(
      "Bridge service returned an invalid quote",
      502,
      "INVALID_BRIDGE_QUOTE"
    );
  }

  const now = new Date().toISOString();

  const transfer = {
    id: crypto.randomUUID(),
    ownerId,
    sourceWalletId: normalized.sourceWalletId,
    sourceAddress: wallet.address || null,
    sourceNetwork: normalized.sourceNetwork,
    destinationNetwork: normalized.destinationNetwork,
    sourceAsset: normalized.sourceAsset,
    destinationAsset: normalized.destinationAsset,
    destinationAddress: normalized.destinationAddress,
    amount: normalized.amount,
    idempotencyKey: normalized.idempotencyKey,
    quote: {
      quoteId: quote.quoteId || null,
      estimatedOutput: quote.estimatedOutput || null,
      fee: quote.fee || null,
      expiresAt: quote.expiresAt || null,
    },
    status: "quoted",
    sourceTxHash: null,
    destinationTxHash: null,
    failureReason: null,
    createdAt: now,
    updatedAt: now,
  };

  const created = await store.create(transfer);

  return sanitizeBridgeTransfer(created || transfer);
}

async function getBridgeTransferById(transferId) {
  const store = requireBridgeStore();
  const id = validateId(transferId, "transferId");

  if (typeof store.findById !== "function") {
    throw new BridgeError(
      "Bridge store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const transfer = await store.findById(id);

  if (!transfer) {
    throw new BridgeError(
      "Bridge transfer not found",
      404,
      "BRIDGE_TRANSFER_NOT_FOUND"
    );
  }

  return sanitizeBridgeTransfer(transfer);
}

async function listBridgeTransfers(options = {}) {
  const store = requireBridgeStore();

  if (typeof store.list !== "function") {
    throw new BridgeError(
      "Bridge store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeBridgeTransfer),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeBridgeTransfer)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function cancelBridgeTransfer(transferId, ownerId) {
  const store = requireBridgeStore();
  const transfer = await getBridgeTransferById(transferId);

  if (String(transfer.ownerId) !== String(ownerId)) {
    throw new BridgeError("Access denied", 403, "FORBIDDEN");
  }

  if (!["pending", "quoted"].includes(transfer.status)) {
    throw new BridgeError(
      "This bridge transfer can no longer be cancelled",
      409,
      "TRANSFER_NOT_CANCELLABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new BridgeError(
      "Bridge store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const updated = await store.update(transfer.id, {
    status: "cancelled",
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new BridgeError(
      "Bridge transfer could not be cancelled",
      409,
      "CANCEL_FAILED"
    );
  }

  return sanitizeBridgeTransfer(updated);
}

// GET /bridge
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const { page, limit, offset } = parsePagination(req.query);

    const filters = { ownerId, page, limit, offset };

    if (req.query.status) {
      if (!BRIDGE_STATUSES.has(req.query.status)) {
        throw new BridgeError("Invalid bridge status filter");
      }

      filters.status = req.query.status;
    }

    const result = await listBridgeTransfers(filters);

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

// GET /bridge/:transferId
router.get(
  "/:transferId",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await getBridgeTransferById(req.params.transferId);

    if (String(transfer.ownerId) !== String(ownerId)) {
      throw new BridgeError("Access denied", 403, "FORBIDDEN");
    }

    res.json({
      success: true,
      data: transfer,
    });
  })
);

// POST /bridge/quote
router.post(
  "/quote",
  asyncHandler(async (req, res) => {
    requireUser(req);

    if (
      !bridgeService ||
      typeof bridgeService.getQuote !== "function"
    ) {
      throw new BridgeError(
        "Bridge quote service is not configured",
        503,
        "BRIDGE_SERVICE_UNAVAILABLE"
      );
    }

    const input = normalizeTransferInput(req.body);

    const quote = await bridgeService.getQuote({
      sourceNetwork: input.sourceNetwork,
      destinationNetwork: input.destinationNetwork,
      sourceAsset: input.sourceAsset,
      destinationAsset: input.destinationAsset,
      amount: input.amount,
      destinationAddress: input.destinationAddress,
    });

    res.json({
      success: true,
      data: quote,
    });
  })
);

// POST /bridge
// Creates a quoted transfer request. It does not move assets.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await createBridgeTransfer(req.body, ownerId);

    await recordAudit("bridge.transfer_created", req, {
      transferId: transfer.id,
      sourceNetwork: transfer.sourceNetwork,
      destinationNetwork: transfer.destinationNetwork,
    });

    res.status(201).json({
      success: true,
      data: transfer,
      message: "Bridge transfer created; no assets have been moved.",
    });
  })
);

// POST /bridge/:transferId/submit
// Requires an explicitly configured processor and fresh quote validation.
router.post(
  "/:transferId/submit",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    requireAdmin(req);

    const store = requireBridgeStore();
    const transfer = await getBridgeTransferById(req.params.transferId);

    if (String(transfer.ownerId) !== String(ownerId)) {
      throw new BridgeError("Access denied", 403, "FORBIDDEN");
    }

    if (
      !bridgeService ||
      typeof bridgeService.submit !== "function"
    ) {
      throw new BridgeError(
        "Bridge execution service is not configured",
        503,
        "BRIDGE_EXECUTOR_UNAVAILABLE"
      );
    }

    if (transfer.status !== "quoted") {
      throw new BridgeError(
        "Only quoted transfers can be submitted",
        409,
        "INVALID_TRANSFER_STATE"
      );
    }

    if (typeof store.update !== "function") {
      throw new BridgeError(
        "Bridge store does not implement update()",
        503,
        "STORE_METHOD_UNAVAILABLE"
      );
    }

    const locked = await store.update(transfer.id, {
      status: "processing",
      updatedAt: new Date().toISOString(),
    });

    if (!locked) {
      throw new BridgeError(
        "Unable to lock bridge transfer",
        409,
        "TRANSFER_STATE_CONFLICT"
      );
    }

    try {
      const result = await bridgeService.submit(
        sanitizeBridgeTransfer(transfer)
      );

      const updated = await store.update(transfer.id, {
        status: "processing",
        sourceTxHash: result?.sourceTxHash || null,
        updatedAt: new Date().toISOString(),
      });

      await recordAudit("bridge.transfer_submitted", req, {
        transferId: transfer.id,
      });

      res.status(202).json({
        success: true,
        data: sanitizeBridgeTransfer(updated || {
          ...transfer,
          status: "processing",
          sourceTxHash: result?.sourceTxHash || null,
        }),
      });
    } catch (error) {
      // A timeout may occur after the source transaction was broadcast.
      // Do not blindly retry; reconcile the transaction with the network.
      await store.update(transfer.id, {
        status: "processing",
        failureReason: "Submission outcome requires reconciliation",
        updatedAt: new Date().toISOString(),
      });

      throw new BridgeError(
        "Bridge submission outcome is uncertain; reconcile before retrying",
        502,
        "BRIDGE_OUTCOME_UNCERTAIN"
      );
    }
  })
);

// POST /bridge/:transferId/cancel
router.post(
  "/:transferId/cancel",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await cancelBridgeTransfer(
      req.params.transferId,
      ownerId
    );

    await recordAudit("bridge.transfer_cancelled", req, {
      transferId: transfer.id,
    });

    res.json({
      success: true,
      data: transfer,
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[bridge] Request failed:", error);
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
export const createBridgeTransfer = createBridgeTransfer;
export const getBridgeTransferById = getBridgeTransferById;
export const listBridgeTransfers = listBridgeTransfers;
export const cancelBridgeTransfer = cancelBridgeTransfer;
export const sanitizeBridgeTransfer = sanitizeBridgeTransfer;
export const BridgeError = BridgeError;

Object.assign(router, {
  initialize: initialize,
  createBridgeTransfer: createBridgeTransfer,
  getBridgeTransferById: getBridgeTransferById,
  listBridgeTransfers: listBridgeTransfers,
  cancelBridgeTransfer: cancelBridgeTransfer,
  sanitizeBridgeTransfer: sanitizeBridgeTransfer,
  BridgeError: BridgeError
});
export default router;
