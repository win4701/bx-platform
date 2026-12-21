import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/wallets.js
"use strict";

import express from "express";
import crypto from "crypto";
const router = express.Router();

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

let walletStore = null;
let auditLogger = null;

const WALLET_STATUSES = new Set([
  "pending",
  "active",
  "suspended",
  "disabled",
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

class WalletError extends Error {
  constructor(message, statusCode = 400, code = "WALLET_ERROR") {
    super(message);
    this.name = "WalletError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.walletStore !== undefined) {
    walletStore = options.walletStore;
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

function requireStore() {
  if (!walletStore) {
    throw new WalletError(
      "Wallet storage has not been initialized",
      503,
      "WALLET_STORE_UNAVAILABLE"
    );
  }

  return walletStore;
}

function getActorId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function getUserId(req) {
  return getActorId(req);
}

function validateId(value, field = "walletId") {
  if (typeof value !== "string" || !value.trim()) {
    throw new WalletError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 150) {
  if (typeof value !== "string") {
    throw new WalletError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new WalletError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function validateNetwork(network) {
  const normalized = validateText(network, "network", 50).toLowerCase();

  if (!SUPPORTED_NETWORKS.has(normalized)) {
    throw new WalletError("Unsupported blockchain network");
  }

  return normalized;
}

function validateAddress(address) {
  const normalized = validateText(address, "address", 256);

  // Accept common address formats without assuming every chain
  // uses Ethereum-style hexadecimal addresses.
  if (!/^[a-zA-Z0-9:_-]+$/.test(normalized)) {
    throw new WalletError("Invalid wallet address");
  }

  if (normalized.length < 20) {
    throw new WalletError("Wallet address is too short");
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

function sanitizeWallet(wallet) {
  if (!wallet || typeof wallet !== "object") {
    return wallet;
  }

  const {
    privateKey,
    encryptedPrivateKey,
    secret,
    mnemonic,
    seedPhrase,
    recoveryPhrase,
    keystore,
    password,
    credentials,
    ...safeWallet
  } = wallet;

  return safeWallet;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getActorId(req),
    resource: "wallet",
    ip: req.ip,
    requestId: req.id || req.requestId || null,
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
    console.error("[wallets] Audit logging failed:", error.message);
  }
}

function normalizeCreateInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new WalletError("Request body must be an object");
  }

  const allowed = ["label", "network", "address", "metadata"];

  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw new WalletError(`Field '${key}' is not allowed`);
    }
  }

  const result = {
    label: validateText(input.label, "label", 100),
    network: validateNetwork(input.network),
    address: validateAddress(input.address),
  };

  if (input.metadata !== undefined) {
    if (
      !input.metadata ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new WalletError("metadata must be an object");
    }

    if (
      Buffer.byteLength(JSON.stringify(input.metadata), "utf8") > 8192
    ) {
      throw new WalletError("metadata exceeds the maximum size");
    }

    result.metadata = input.metadata;
  }

  return result;
}

function normalizeUpdateInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new WalletError("Request body must be an object");
  }

  const allowed = ["label", "status", "metadata"];

  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw new WalletError(`Field '${key}' is not allowed`);
    }
  }

  const result = {};

  if (input.label !== undefined) {
    result.label = validateText(input.label, "label", 100);
  }

  if (input.status !== undefined) {
    if (!WALLET_STATUSES.has(input.status)) {
      throw new WalletError("Invalid wallet status");
    }

    result.status = input.status;
  }

  if (input.metadata !== undefined) {
    if (
      !input.metadata ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new WalletError("metadata must be an object");
    }

    if (
      Buffer.byteLength(JSON.stringify(input.metadata), "utf8") > 8192
    ) {
      throw new WalletError("metadata exceeds the maximum size");
    }

    result.metadata = input.metadata;
  }

  if (Object.keys(result).length === 0) {
    throw new WalletError("No valid fields provided");
  }

  return result;
}

async function createWallet(input, ownerId) {
  if (!ownerId) {
    throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
  }

  const store = requireStore();

  if (typeof store.create !== "function") {
    throw new WalletError(
      "Wallet store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeCreateInput(input);

  // A wallet record stores a public address only.
  // Private keys and seed phrases must be handled by a separate
  // secure key-management service, never accepted from this endpoint.
  const wallet = {
    id: crypto.randomUUID(),
    ownerId,
    ...normalized,
    status: "active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const created = await store.create(wallet);

  return sanitizeWallet(created || wallet);
}

async function getWalletById(walletId) {
  const store = requireStore();
  const id = validateId(walletId);

  if (typeof store.findById !== "function") {
    throw new WalletError(
      "Wallet store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const wallet = await store.findById(id);

  if (!wallet) {
    throw new WalletError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }

  return sanitizeWallet(wallet);
}

async function listWallets(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw new WalletError(
      "Wallet store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeWallet),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeWallet)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function updateWallet(walletId, input, actorId) {
  const store = requireStore();
  const id = validateId(walletId);
  const updates = normalizeUpdateInput(input);

  if (typeof store.update !== "function") {
    throw new WalletError(
      "Wallet store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const current = await getWalletById(id);

  const updated = await store.update(id, {
    ...updates,
    updatedBy: actorId,
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new WalletError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }

  return sanitizeWallet(updated || { ...current, ...updates });
}

async function getWalletsForOwner(ownerId, options = {}) {
  if (!ownerId) {
    throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
  }

  return listWallets({
    ...options,
    ownerId,
  });
}

// GET /wallets
router.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { page, limit, offset } = parsePagination(req.query);

    const result = await getWalletsForOwner(getUserId(req), {
      page,
      limit,
      offset,
      network: req.query.network
        ? validateNetwork(req.query.network)
        : undefined,
      status: req.query.status
        ? (() => {
            if (!WALLET_STATUSES.has(req.query.status)) {
              throw new WalletError("Invalid wallet status filter");
            }
            return req.query.status;
          })()
        : undefined,
    });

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

// GET /wallets/:walletId
router.get(
  "/:walletId",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
    }

    const wallet = await getWalletById(req.params.walletId);

    if (wallet.ownerId !== getUserId(req)) {
      throw new WalletError("Access denied", 403, "FORBIDDEN");
    }

    res.json({
      success: true,
      data: wallet,
    });
  })
);

// POST /wallets
router.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
    }

    const wallet = await createWallet(req.body, getUserId(req));

    await recordAudit("wallet.created", req, {
      walletId: wallet.id,
      network: wallet.network,
    });

    res.status(201).json({
      success: true,
      data: wallet,
    });
  })
);

// PATCH /wallets/:walletId
router.patch(
  "/:walletId",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
    }

    const current = await getWalletById(req.params.walletId);

    if (current.ownerId !== getUserId(req)) {
      throw new WalletError("Access denied", 403, "FORBIDDEN");
    }

    const wallet = await updateWallet(
      req.params.walletId,
      req.body,
      getUserId(req)
    );

    await recordAudit("wallet.updated", req, {
      walletId: wallet.id,
    });

    res.json({
      success: true,
      data: wallet,
    });
  })
);

// DELETE /wallets/:walletId
// This disables the wallet record; it does not move funds or delete keys.
router.delete(
  "/:walletId",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new WalletError("Authentication required", 401, "UNAUTHORIZED");
    }

    const store = requireStore();
    const wallet = await getWalletById(req.params.walletId);

    if (wallet.ownerId !== getUserId(req)) {
      throw new WalletError("Access denied", 403, "FORBIDDEN");
    }

    if (typeof store.update !== "function") {
      throw new WalletError(
        "Wallet store does not implement update()",
        503,
        "STORE_METHOD_UNAVAILABLE"
      );
    }

    const updated = await store.update(wallet.id, {
      status: "disabled",
      updatedBy: getUserId(req),
      updatedAt: new Date().toISOString(),
    });

    if (!updated) {
      throw new WalletError("Wallet not found", 404, "WALLET_NOT_FOUND");
    }

    await recordAudit("wallet.disabled", req, {
      walletId: wallet.id,
    });

    res.json({
      success: true,
      data: {
        id: wallet.id,
        status: "disabled",
      },
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[wallets] Request failed:", error);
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
export const createWallet = createWallet;
export const getWalletById = getWalletById;
export const listWallets = listWallets;
export const updateWallet = updateWallet;
export const getWalletsForOwner = getWalletsForOwner;
export const sanitizeWallet = sanitizeWallet;
export const WalletError = WalletError;

Object.assign(router, {
  initialize: initialize,
  createWallet: createWallet,
  getWalletById: getWalletById,
  listWallets: listWallets,
  updateWallet: updateWallet,
  getWalletsForOwner: getWalletsForOwner,
  sanitizeWallet: sanitizeWallet,
  WalletError: WalletError
});
export default router;
