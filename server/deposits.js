import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/deposits.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const DEPOSIT_STATUSES = new Set([
  "pending",
  "confirming",
  "completed",
  "failed",
  "expired",
]);

const SUPPORTED_NETWORKS = new Set([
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

let depositStore = null;
let walletStore = null;
let auditLogger = null;
let depositProcessor = null;

class DepositError extends Error {
  constructor(message, statusCode = 400, code = "DEPOSIT_ERROR") {
    super(message);
    this.name = "DepositError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.depositStore !== undefined) {
    depositStore = options.depositStore;
  }

  if (options.walletStore !== undefined) {
    walletStore = options.walletStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.depositProcessor !== undefined) {
    depositProcessor = options.depositProcessor;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireStore() {
  if (!depositStore) {
    throw new DepositError(
      "Deposit storage has not been initialized",
      503,
      "DEPOSIT_STORE_UNAVAILABLE"
    );
  }

  return depositStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new DepositError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  return userId;
}

function validateId(value, field = "depositId") {
  if (typeof value !== "string" || !value.trim()) {
    throw new DepositError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 256) {
  if (typeof value !== "string") {
    throw new DepositError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new DepositError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function normalizeAmount(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new DepositError("amount must be a decimal string or number");
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new DepositError("Numeric amount is unsafe; provide a decimal string");
  }

  const amount = String(value).trim();

  if (
    amount.length > 78 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
    !/[1-9]/.test(amount)
  ) {
    throw new DepositError("amount must be a positive decimal value");
  }

  return amount;
}

function normalizeNetwork(value) {
  const network = validateText(value, "network", 50).toLowerCase();

  if (!SUPPORTED_NETWORKS.has(network)) {
    throw new DepositError("Unsupported blockchain network");
  }

  return network;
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

function sanitizeDeposit(deposit) {
  if (!deposit || typeof deposit !== "object") {
    return deposit;
  }

  const {
    privateKey,
    encryptedPrivateKey,
    mnemonic,
    seedPhrase,
    secret,
    credentials,
    signingPayload,
    ...safeDeposit
  } = deposit;

  return safeDeposit;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "deposit",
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
    console.error("[deposits] Audit logging failed:", error.message);
  }
}

async function getOwnedWallet(walletId, ownerId) {
  if (!walletStore || typeof walletStore.findById !== "function") {
    throw new DepositError(
      "Wallet storage is not configured",
      503,
      "WALLET_STORE_UNAVAILABLE"
    );
  }

  const wallet = await walletStore.findById(walletId);

  if (!wallet) {
    throw new DepositError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }

  if (String(wallet.ownerId) !== String(ownerId)) {
    throw new DepositError("Access denied", 403, "FORBIDDEN");
  }

  if (wallet.status && wallet.status !== "active") {
    throw new DepositError(
      "Wallet is not active",
      409,
      "WALLET_NOT_ACTIVE"
    );
  }

  return wallet;
}

function normalizeCreateInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new DepositError("Request body must be an object");
  }

  const allowedFields = [
    "walletId",
    "network",
    "assetId",
  ];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new DepositError(`Field '${key}' is not allowed`);
    }
  }

  const normalized = {
    walletId: validateId(input.walletId, "walletId"),
    network: normalizeNetwork(input.network),
  };

  if (input.assetId !== undefined && input.assetId !== null) {
    normalized.assetId = validateId(input.assetId, "assetId");
  }

  return normalized;
}

async function createDeposit(input, ownerId) {
  const store = requireStore();

  if (!ownerId) {
    throw new DepositError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (typeof store.create !== "function") {
    throw new DepositError(
      "Deposit store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeCreateInput(input);
  const wallet = await getOwnedWallet(normalized.walletId, ownerId);

  if (
    wallet.network &&
    wallet.network.toLowerCase() !== normalized.network
  ) {
    throw new DepositError(
      "Deposit network does not match wallet network",
      400,
      "NETWORK_MISMATCH"
    );
  }

  const depositAddress =
    depositProcessor &&
    typeof depositProcessor.getDepositAddress === "function"
      ? await depositProcessor.getDepositAddress({
          ownerId,
          wallet,
          network: normalized.network,
          assetId: normalized.assetId || null,
        })
      : wallet.address;

  if (typeof depositAddress !== "string" || !depositAddress.trim()) {
    throw new DepositError(
      "No deposit address is available for this wallet",
      503,
      "DEPOSIT_ADDRESS_UNAVAILABLE"
    );
  }

  const now = new Date().toISOString();

  const deposit = {
    id: crypto.randomUUID(),
    ownerId,
    walletId: normalized.walletId,
    network: normalized.network,
    assetId: normalized.assetId || null,
    address: depositAddress,
    amount: null,
    txHash: null,
    confirmations: 0,
    requiredConfirmations: null,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const created = await store.create(deposit);

  return sanitizeDeposit(created || deposit);
}

async function getDepositById(depositId) {
  const store = requireStore();
  const id = validateId(depositId);

  if (typeof store.findById !== "function") {
    throw new DepositError(
      "Deposit store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const deposit = await store.findById(id);

  if (!deposit) {
    throw new DepositError(
      "Deposit not found",
      404,
      "DEPOSIT_NOT_FOUND"
    );
  }

  return sanitizeDeposit(deposit);
}

async function listDeposits(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw new DepositError(
      "Deposit store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeDeposit),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeDeposit)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function refreshDeposit(depositId, ownerId) {
  const store = requireStore();
  const deposit = await getDepositById(depositId);

  if (String(deposit.ownerId) !== String(ownerId)) {
    throw new DepositError("Access denied", 403, "FORBIDDEN");
  }

  if (
    !depositProcessor ||
    typeof depositProcessor.getStatus !== "function"
  ) {
    throw new DepositError(
      "Deposit monitoring processor is not configured",
      503,
      "DEPOSIT_PROCESSOR_UNAVAILABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new DepositError(
      "Deposit store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await depositProcessor.getStatus({
    deposit: sanitizeDeposit(deposit),
  });

  if (!result || !DEPOSIT_STATUSES.has(result.status)) {
    throw new DepositError(
      "Deposit processor returned an invalid status",
      502,
      "INVALID_PROCESSOR_RESPONSE"
    );
  }

  const confirmations = Number(result.confirmations ?? 0);

  if (!Number.isSafeInteger(confirmations) || confirmations < 0) {
    throw new DepositError(
      "Deposit processor returned invalid confirmations",
      502,
      "INVALID_PROCESSOR_RESPONSE"
    );
  }

  const updates = {
    status: result.status,
    confirmations,
    updatedAt: new Date().toISOString(),
  };

  if (result.txHash !== undefined) {
    updates.txHash = validateText(result.txHash, "txHash", 256);
  }

  if (result.amount !== undefined) {
    updates.amount = normalizeAmount(result.amount);
  }

  if (result.requiredConfirmations !== undefined) {
    const required = Number(result.requiredConfirmations);

    if (!Number.isSafeInteger(required) || required < 0) {
      throw new DepositError(
        "Deposit processor returned invalid required confirmations",
        502,
        "INVALID_PROCESSOR_RESPONSE"
      );
    }

    updates.requiredConfirmations = required;
  }

  // Only trust a processor that independently verifies the transaction
  // on the correct network and checks recipient, asset, amount and finality.
  const updated = await store.update(deposit.id, updates);

  if (!updated) {
    throw new DepositError(
      "Deposit could not be updated",
      409,
      "UPDATE_FAILED"
    );
  }

  return sanitizeDeposit(updated);
}

// GET /deposits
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
      if (!DEPOSIT_STATUSES.has(req.query.status)) {
        throw new DepositError("Invalid deposit status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.network) {
      filters.network = normalizeNetwork(req.query.network);
    }

    const result = await listDeposits(filters);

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

// GET /deposits/:depositId
router.get(
  "/:depositId",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const deposit = await getDepositById(req.params.depositId);

    if (String(deposit.ownerId) !== String(ownerId)) {
      throw new DepositError("Access denied", 403, "FORBIDDEN");
    }

    res.json({
      success: true,
      data: deposit,
    });
  })
);

// POST /deposits
// Creates a deposit record/address request; it does not credit a balance.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const deposit = await createDeposit(req.body, ownerId);

    await recordAudit("deposit.created", req, {
      depositId: deposit.id,
      network: deposit.network,
      walletId: deposit.walletId,
    });

    res.status(201).json({
      success: true,
      data: deposit,
    });
  })
);

// POST /deposits/:depositId/refresh
router.post(
  "/:depositId/refresh",
  asyncHandler(async (req, res) => {
    const ownerId = requireUser(req);
    const deposit = await refreshDeposit(
      req.params.depositId,
      ownerId
    );

    await recordAudit("deposit.refreshed", req, {
      depositId: deposit.id,
      status: deposit.status,
    });

    res.json({
      success: true,
      data: deposit,
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[deposits] Request failed:", error);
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
export const createDeposit = createDeposit;
export const getDepositById = getDepositById;
export const listDeposits = listDeposits;
export const refreshDeposit = refreshDeposit;
export const sanitizeDeposit = sanitizeDeposit;
export const DepositError = DepositError;

Object.assign(router, {
  initialize: initialize,
  createDeposit: createDeposit,
  getDepositById: getDepositById,
  listDeposits: listDeposits,
  refreshDeposit: refreshDeposit,
  sanitizeDeposit: sanitizeDeposit,
  DepositError: DepositError
});
export default router;
