import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/transfers.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_AMOUNT_LENGTH = 78;

const TRANSFER_STATUSES = new Set([
  "pending",
  "processing",
  "completed",
  "failed",
  "cancelled",
]);

const ALLOWED_NETWORKS = new Set([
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

let transferStore = null;
let walletStore = null;
let auditLogger = null;
let transferProcessor = null;

class TransferError extends Error {
  constructor(message, statusCode = 400, code = "TRANSFER_ERROR") {
    super(message);
    this.name = "TransferError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.transferStore !== undefined) {
    transferStore = options.transferStore;
  }

  if (options.walletStore !== undefined) {
    walletStore = options.walletStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.transferProcessor !== undefined) {
    transferProcessor = options.transferProcessor;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireTransferStore() {
  if (!transferStore) {
    throw new TransferError(
      "Transfer storage has not been initialized",
      503,
      "TRANSFER_STORE_UNAVAILABLE"
    );
  }

  return transferStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new TransferError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  return userId;
}

function validateId(value, field = "transferId") {
  if (typeof value !== "string" || !value.trim()) {
    throw new TransferError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 256) {
  if (typeof value !== "string") {
    throw new TransferError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new TransferError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

/**
 * Keep monetary values as decimal strings.
 * Never use floating-point numbers for financial amounts.
 */
function normalizeAmount(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TransferError("amount must be a decimal string or number");
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new TransferError("Pass financial amounts as decimal strings to preserve precision");
  }
  const amount = String(value).trim();

  if (
    amount.length > MAX_AMOUNT_LENGTH ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    !/[1-9]/.test(amount)
  ) {
    throw new TransferError("amount must be a positive decimal value");
  }

  return amount;
}

function normalizeAddress(value, field) {
  const address = validateText(value, field, 256);

  if (!/^[a-zA-Z0-9:_-]+$/.test(address) || address.length < 20) {
    throw new TransferError(`Invalid ${field}`);
  }

  return address;
}

function normalizeNetwork(value) {
  const network = validateText(value, "network", 50).toLowerCase();

  if (!ALLOWED_NETWORKS.has(network)) {
    throw new TransferError("Unsupported network");
  }

  return network;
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

function sanitizeTransfer(transfer) {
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
    resource: "transfer",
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
    console.error("[transfers] Audit logging failed:", error.message);
  }
}

function normalizeCreateInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TransferError("Request body must be an object");
  }

  const allowedFields = [
    "fromWalletId",
    "toAddress",
    "amount",
    "assetId",
    "network",
    "memo",
  ];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new TransferError(`Field '${key}' is not allowed`);
    }
  }

  const result = {
    fromWalletId: validateId(input.fromWalletId, "fromWalletId"),
    toAddress: normalizeAddress(input.toAddress, "toAddress"),
    amount: normalizeAmount(input.amount),
    network: normalizeNetwork(input.network),
  };

  if (input.assetId !== undefined && input.assetId !== null) {
    result.assetId = validateId(input.assetId, "assetId");
  }

  if (input.memo !== undefined) {
    if (typeof input.memo !== "string" || input.memo.length > 500) {
      throw new TransferError("memo must be a string up to 500 characters");
    }

    result.memo = input.memo.trim();
  }

  return result;
}

async function assertWalletOwnership(walletId, ownerId) {
  if (!walletStore || typeof walletStore.findById !== "function") {
    throw new TransferError(
      "Wallet storage is not configured",
      503,
      "WALLET_STORE_UNAVAILABLE"
    );
  }

  const wallet = await walletStore.findById(walletId);

  if (!wallet) {
    throw new TransferError("Source wallet not found", 404, "WALLET_NOT_FOUND");
  }

  if (String(wallet.ownerId) !== String(ownerId)) {
    throw new TransferError("Access denied", 403, "FORBIDDEN");
  }

  if (wallet.status && wallet.status !== "active") {
    throw new TransferError(
      "Source wallet is not active",
      409,
      "WALLET_NOT_ACTIVE"
    );
  }

  if (
    typeof wallet.network === "string" &&
    wallet.network.toLowerCase() !== "custom" &&
    wallet.network.toLowerCase() !== "bitcoin" &&
    wallet.network.toLowerCase() !== "solana" &&
    wallet.network.toLowerCase() !== "ethereum" &&
    wallet.network.toLowerCase() !== "polygon" &&
    wallet.network.toLowerCase() !== "bsc" &&
    wallet.network.toLowerCase() !== "avalanche" &&
    wallet.network.toLowerCase() !== "arbitrum" &&
    wallet.network.toLowerCase() !== "optimism" &&
    wallet.network.toLowerCase() !== "base"
  ) {
    throw new TransferError(
      "Source wallet network is not supported",
      400,
      "UNSUPPORTED_WALLET_NETWORK"
    );
  }

  if (
    wallet.network &&
    wallet.network.toLowerCase() !==
      normalizeNetwork(wallet.network)
  ) {
    throw new TransferError("Invalid source wallet network");
  }

  return wallet;
}

async function createTransfer(input, ownerId) {
  const store = requireTransferStore();

  if (!ownerId) {
    throw new TransferError("Authentication required", 401, "UNAUTHORIZED");
  }

  if (typeof store.create !== "function") {
    throw new TransferError(
      "Transfer store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeCreateInput(input);
  const sourceWallet = await assertWalletOwnership(
    normalized.fromWalletId,
    ownerId
  );

  if (
    sourceWallet.network &&
    sourceWallet.network.toLowerCase() !== normalized.network
  ) {
    throw new TransferError(
      "Transfer network does not match source wallet network",
      400,
      "NETWORK_MISMATCH"
    );
  }

  const now = new Date().toISOString();

  const transfer = {
    id: crypto.randomUUID(),
    ownerId,
    fromWalletId: normalized.fromWalletId,
    fromAddress: sourceWallet.address,
    toAddress: normalized.toAddress,
    amount: normalized.amount,
    assetId: normalized.assetId || null,
    network: normalized.network,
    memo: normalized.memo || "",
    status: "pending",
    txHash: null,
    failureReason: null,
    createdAt: now,
    updatedAt: now,
  };

  // Persist the request first. This does not itself send funds.
  const created = await store.create(transfer);

  return sanitizeTransfer(created || transfer);
}

async function getTransferById(transferId) {
  const store = requireTransferStore();
  const id = validateId(transferId);

  if (typeof store.findById !== "function") {
    throw new TransferError(
      "Transfer store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const transfer = await store.findById(id);

  if (!transfer) {
    throw new TransferError("Transfer not found", 404, "TRANSFER_NOT_FOUND");
  }

  return sanitizeTransfer(transfer);
}

async function listTransfers(options = {}) {
  const store = requireTransferStore();

  if (typeof store.list !== "function") {
    throw new TransferError(
      "Transfer store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeTransfer),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeTransfer)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function cancelTransfer(transferId, ownerId) {
  const store = requireTransferStore();
  const transfer = await getTransferById(transferId);

  if (String(transfer.ownerId) !== String(ownerId)) {
    throw new TransferError("Access denied", 403, "FORBIDDEN");
  }

  if (transfer.status !== "pending") {
    throw new TransferError(
      "Only pending transfers can be cancelled",
      409,
      "TRANSFER_NOT_CANCELLABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new TransferError(
      "Transfer store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const updated = await store.update(transfer.id, {
    status: "cancelled",
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new TransferError(
      "Transfer could not be cancelled",
      409,
      "CANCEL_FAILED"
    );
  }

  return sanitizeTransfer(updated);
}

// GET /transfers
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const { page, limit, offset } = parsePagination(req.query);

    const filters = {
      ownerId,
      page,
      limit,
      offset,
    };

    if (req.query.status) {
      if (!TRANSFER_STATUSES.has(req.query.status)) {
        throw new TransferError("Invalid transfer status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.network) {
      filters.network = normalizeNetwork(req.query.network);
    }

    const result = await listTransfers(filters);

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

// GET /transfers/:transferId
router.get(
  "/:transferId",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await getTransferById(req.params.transferId);

    if (String(transfer.ownerId) !== String(ownerId)) {
      throw new TransferError("Access denied", 403, "FORBIDDEN");
    }

    res.json({
      success: true,
      data: transfer,
    });
  })
);

// POST /transfers
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await createTransfer(req.body, ownerId);

    await recordAudit("transfer.created", req, {
      transferId: transfer.id,
      network: transfer.network,
      amount: transfer.amount,
    });

    res.status(201).json({
      success: true,
      data: transfer,
      message: "Transfer request created; funds have not been sent yet.",
    });
  })
);

// POST /transfers/:transferId/cancel
router.post(
  "/:transferId/cancel",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const transfer = await cancelTransfer(
      req.params.transferId,
      ownerId
    );

    await recordAudit("transfer.cancelled", req, {
      transferId: transfer.id,
    });

    res.json({
      success: true,
      data: transfer,
    });
  })
);

// POST /transfers/:transferId/submit
// Requires an explicitly configured processor that securely signs and
// broadcasts transactions. No blockchain transaction is sent by default.
router.post(
  "/:transferId/submit",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const store = requireTransferStore();

    const transfer = await getTransferById(req.params.transferId);

    if (String(transfer.ownerId) !== String(ownerId)) {
      throw new TransferError("Access denied", 403, "FORBIDDEN");
    }

    if (transfer.status !== "pending") {
      throw new TransferError(
        "Only pending transfers can be submitted",
        409,
        "TRANSFER_NOT_SUBMITTABLE"
      );
    }

    if (
      !transferProcessor ||
      typeof transferProcessor.submit !== "function"
    ) {
      throw new TransferError(
        "Blockchain transfer processor is not configured",
        503,
        "TRANSFER_PROCESSOR_UNAVAILABLE"
      );
    }

    if (typeof store.update !== "function") {
      throw new TransferError(
        "Transfer store does not implement update()",
        503,
        "STORE_METHOD_UNAVAILABLE"
      );
    }

    // Mark processing before invoking the external processor.
    // Production implementations should also use DB transactions,
    // idempotency keys and a durable job/queue to avoid duplicate sends.
    const processing = await store.update(transfer.id, {
      status: "processing",
      updatedAt: new Date().toISOString(),
    });

    if (!processing) {
      throw new TransferError(
        "Unable to lock transfer for processing",
        409,
        "TRANSFER_STATE_CONFLICT"
      );
    }

    try {
      const result = await transferProcessor.submit(
        sanitizeTransfer(transfer)
      );

      if (!result || typeof result.txHash !== "string" || !result.txHash) {
        throw new TransferError(
          "Processor did not return a transaction hash",
          502,
          "INVALID_PROCESSOR_RESPONSE"
        );
      }

      const updated = await store.update(transfer.id, {
        status: "processing",
        txHash: result.txHash,
        updatedAt: new Date().toISOString(),
      });

      await recordAudit("transfer.submitted", req, {
        transferId: transfer.id,
        txHash: result.txHash,
      });

      res.status(202).json({
        success: true,
        data: sanitizeTransfer(updated || {
          ...transfer,
          status: "processing",
          txHash: result.txHash,
        }),
      });
    } catch (error) {
      // Do not automatically retry a broadcast here: the transaction
      // may have reached the network even if the response was lost.
      await store.update(transfer.id, {
        status: "processing",
        failureReason: "Submission outcome requires reconciliation",
        updatedAt: new Date().toISOString(),
      });

      throw new TransferError(
        "Transfer submission outcome is uncertain; reconcile with the network before retrying",
        502,
        "TRANSFER_OUTCOME_UNCERTAIN"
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
    console.error("[transfers] Request failed:", error);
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
export const createTransfer = createTransfer;
export const getTransferById = getTransferById;
export const listTransfers = listTransfers;
export const cancelTransfer = cancelTransfer;
export const sanitizeTransfer = sanitizeTransfer;
export const TransferError = TransferError;

Object.assign(router, {
  initialize: initialize,
  createTransfer: createTransfer,
  getTransferById: getTransferById,
  listTransfers: listTransfers,
  cancelTransfer: cancelTransfer,
  sanitizeTransfer: sanitizeTransfer,
  TransferError: TransferError
});
export default router;
