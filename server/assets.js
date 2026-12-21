import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/assets.js
"use strict";

import express from "express";
import crypto from "crypto";
import path from "path";

const router = express.Router();

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

let assetStore = null;
let auditLogger = null;
let cache = null;

const ASSET_TYPES = new Set([
  "token",
  "nft",
  "collectible",
  "other",
]);

const STATUSES = new Set([
  "active",
  "inactive",
  "pending",
  "suspended",
]);

class AssetError extends Error {
  constructor(message, statusCode = 400, code = "ASSET_ERROR") {
    super(message);
    this.name = "AssetError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.assetStore !== undefined) {
    assetStore = options.assetStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.cache !== undefined) {
    cache = options.cache;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireStore() {
  if (!assetStore) {
    throw new AssetError(
      "Asset storage has not been initialized",
      503,
      "ASSET_STORE_UNAVAILABLE"
    );
  }

  return assetStore;
}

function getActor(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function parseId(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new AssetError("Invalid asset ID", 400, "INVALID_ASSET_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 200) {
  if (typeof value !== "string") {
    throw new AssetError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new AssetError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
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

function sanitizeAsset(asset) {
  if (!asset || typeof asset !== "object") return asset;

  const {
    privateKey,
    secret,
    seedPhrase,
    mnemonic,
    credentials,
    ...safeAsset
  } = asset;

  return safeAsset;
}

function invalidateCache(key) {
  if (!cache) return;

  try {
    if (typeof cache.delete === "function") {
      cache.delete(key);
    } else if (typeof cache.del === "function") {
      cache.del(key);
    } else if (typeof cache.invalidate === "function") {
      cache.invalidate(key);
    }
  } catch (error) {
    console.error("[assets] Cache invalidation failed:", error.message);
  }
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getActor(req),
    resource: "asset",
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
    console.error("[assets] Audit logging failed:", error.message);
  }
}

function normalizeAssetInput(input, { partial = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new AssetError("Request body must be an object");
  }

  const result = {};
  const allowedFields = [
    "name",
    "symbol",
    "description",
    "type",
    "status",
    "network",
    "contractAddress",
    "decimals",
    "metadata",
    "imageUrl",
  ];

  for (const key of Object.keys(input)) {
    if (!allowedFields.includes(key)) {
      throw new AssetError(`Field '${key}' is not allowed`);
    }
  }

  if (!partial || input.name !== undefined) {
    result.name = validateText(input.name, "name", 100);
  }

  if (!partial || input.symbol !== undefined) {
    result.symbol = validateText(input.symbol, "symbol", 20).toUpperCase();
  }

  if (input.description !== undefined) {
    if (typeof input.description !== "string" || input.description.length > 2000) {
      throw new AssetError("description must be a string up to 2000 characters");
    }

    result.description = input.description.trim();
  }

  if (input.type !== undefined) {
    if (!ASSET_TYPES.has(input.type)) {
      throw new AssetError("Unsupported asset type");
    }

    result.type = input.type;
  } else if (!partial) {
    result.type = "token";
  }

  if (input.status !== undefined) {
    if (!STATUSES.has(input.status)) {
      throw new AssetError("Unsupported asset status");
    }

    result.status = input.status;
  } else if (!partial) {
    result.status = "pending";
  }

  if (input.network !== undefined) {
    result.network = validateText(input.network, "network", 100);
  }

  if (input.contractAddress !== undefined) {
    result.contractAddress = validateText(
      input.contractAddress,
      "contractAddress",
      256
    );
  }

  if (input.decimals !== undefined) {
    const decimals = Number(input.decimals);

    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
      throw new AssetError("decimals must be an integer between 0 and 36");
    }

    result.decimals = decimals;
  }

  if (input.imageUrl !== undefined) {
    let parsedUrl;

    try {
      parsedUrl = new URL(input.imageUrl);
    } catch {
      throw new AssetError("imageUrl must be a valid URL");
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      throw new AssetError("imageUrl must use HTTP or HTTPS");
    }

    result.imageUrl = parsedUrl.toString();
  }

  if (input.metadata !== undefined) {
    if (
      !input.metadata ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new AssetError("metadata must be an object");
    }

    const serialized = JSON.stringify(input.metadata);

    if (Buffer.byteLength(serialized, "utf8") > 16_384) {
      throw new AssetError("metadata exceeds the maximum size");
    }

    result.metadata = input.metadata;
  }

  return result;
}

async function createAsset(input, actorId) {
  const store = requireStore();
  const normalized = normalizeAssetInput(input);

  const asset = {
    id: crypto.randomUUID(),
    ...normalized,
    createdBy: actorId,
    updatedBy: actorId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (typeof store.create !== "function") {
    throw new AssetError(
      "Asset store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const created = await store.create(asset);

  return sanitizeAsset(created || asset);
}

async function getAssetById(id) {
  const store = requireStore();
  const assetId = parseId(id);

  if (typeof store.findById !== "function") {
    throw new AssetError(
      "Asset store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const asset = await store.findById(assetId);

  if (!asset) {
    throw new AssetError("Asset not found", 404, "ASSET_NOT_FOUND");
  }

  return sanitizeAsset(asset);
}

async function listAssets(options = {}) {
  const store = requireStore();

  if (typeof store.list !== "function") {
    throw new AssetError(
      "Asset store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeAsset),
      total: result.length,
      page: options.page || 1,
      limit: options.limit || DEFAULT_PAGE_SIZE,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeAsset)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
    page: options.page || 1,
    limit: options.limit || DEFAULT_PAGE_SIZE,
  };
}

async function updateAsset(id, input, actorId) {
  const store = requireStore();
  const assetId = parseId(id);
  const updates = normalizeAssetInput(input, { partial: true });

  if (Object.keys(updates).length === 0) {
    throw new AssetError("No valid fields provided for update");
  }

  if (typeof store.update !== "function") {
    throw new AssetError(
      "Asset store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const current = await getAssetById(assetId);

  const updated = await store.update(assetId, {
    ...updates,
    updatedBy: actorId,
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new AssetError("Asset not found", 404, "ASSET_NOT_FOUND");
  }

  invalidateCache(`asset:${assetId}`);
  invalidateCache("assets:list");

  return sanitizeAsset(updated || { ...current, ...updates });
}

async function deleteAsset(id) {
  const store = requireStore();
  const assetId = parseId(id);

  if (typeof store.delete !== "function") {
    throw new AssetError(
      "Asset store does not implement delete()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const existing = await getAssetById(assetId);
  const deleted = await store.delete(assetId);

  if (deleted === false) {
    throw new AssetError("Asset could not be deleted", 409, "DELETE_FAILED");
  }

  invalidateCache(`asset:${assetId}`);
  invalidateCache("assets:list");

  return { id: assetId, deleted: true, asset: existing };
}

// Routes are mounted by server/routes.js at /assets.

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = parsePagination(req.query);

    const filters = {};

    if (req.query.type) {
      if (!ASSET_TYPES.has(req.query.type)) {
        throw new AssetError("Invalid asset type filter");
      }

      filters.type = req.query.type;
    }

    if (req.query.status) {
      if (!STATUSES.has(req.query.status)) {
        throw new AssetError("Invalid asset status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.network) {
      filters.network = validateText(req.query.network, "network", 100);
    }

    if (req.query.search) {
      filters.search = validateText(req.query.search, "search", 100);
    }

    const result = await listAssets({
      ...filters,
      page,
      limit,
      offset,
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

router.get(
  "/:assetId",
  asyncHandler(async (req, res) => {
    const asset = await getAssetById(req.params.assetId);

    res.json({
      success: true,
      data: asset,
    });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AssetError("Authentication required", 401, "UNAUTHORIZED");
    }

    const asset = await createAsset(req.body, getActor(req));

    await recordAudit("asset.created", req, { assetId: asset.id });

    invalidateCache("assets:list");

    res.status(201).json({
      success: true,
      data: asset,
    });
  })
);

router.patch(
  "/:assetId",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AssetError("Authentication required", 401, "UNAUTHORIZED");
    }

    const asset = await updateAsset(
      req.params.assetId,
      req.body,
      getActor(req)
    );

    await recordAudit("asset.updated", req, { assetId: asset.id });

    res.json({
      success: true,
      data: asset,
    });
  })
);

router.delete(
  "/:assetId",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      throw new AssetError("Authentication required", 401, "UNAUTHORIZED");
    }

    const result = await deleteAsset(req.params.assetId);

    await recordAudit("asset.deleted", req, {
      assetId: result.id,
    });

    res.json({
      success: true,
      data: { id: result.id, deleted: true },
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[assets] Request failed:", error);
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
export const createAsset = createAsset;
export const getAssetById = getAssetById;
export const listAssets = listAssets;
export const updateAsset = updateAsset;
export const deleteAsset = deleteAsset;
export const sanitizeAsset = sanitizeAsset;
export const AssetError = AssetError;

Object.assign(router, {
  initialize: initialize,
  createAsset: createAsset,
  getAssetById: getAssetById,
  listAssets: listAssets,
  updateAsset: updateAsset,
  deleteAsset: deleteAsset,
  sanitizeAsset: sanitizeAsset,
  AssetError: AssetError
});
export default router;
