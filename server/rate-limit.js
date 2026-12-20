import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Rate Limiting
 * Version 4.2.0
 *
 * Supports:
 * - General API limits
 * - Authentication endpoint limits
 * - Financial operation limits
 * - Per-user or per-IP keys
 * - Standard rate-limit response headers
 *
 * IMPORTANT:
 * The in-memory store is suitable for a single process only.
 * Use a shared store (e.g. Redis) for multiple workers/instances.
 */

const crypto = require("crypto");

const config = {
  windowMs: positiveInteger(
    process.env.RATE_LIMIT_WINDOW_MS,
    60_000
  ),
  max: positiveInteger(
    process.env.RATE_LIMIT_MAX,
    120
  ),
  authWindowMs: positiveInteger(
    process.env.AUTH_RATE_LIMIT_WINDOW_MS,
    15 * 60_000
  ),
  authMax: positiveInteger(
    process.env.AUTH_RATE_LIMIT_MAX,
    10
  ),
  financialWindowMs: positiveInteger(
    process.env.FINANCIAL_RATE_LIMIT_WINDOW_MS,
    60_000
  ),
  financialMax: positiveInteger(
    process.env.FINANCIAL_RATE_LIMIT_MAX,
    10
  ),
  maxEntries: positiveInteger(
    process.env.RATE_LIMIT_MAX_ENTRIES,
    50_000
  ),
  trustProxy: process.env.TRUST_PROXY === "true",
};

function positiveInteger(value, fallback) {
  if (value === undefined || value === "") return fallback;

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid rate-limit configuration: ${value}`);
  }

  return parsed;
}

// ---------------------------------------------------------
// In-memory fixed-window store
// ---------------------------------------------------------

class MemoryStore {
  constructor(options = {}) {
    this.windowMs = positiveInteger(options.windowMs, config.windowMs);
    this.maxEntries = positiveInteger(options.maxEntries, config.maxEntries);
    this.entries = new Map();
  }

  consume(key, now = Date.now()) {
    let entry = this.entries.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = {
        count: 0,
        resetAt: now + this.windowMs,
      };
    }

    entry.count += 1;

    this.entries.delete(key);
    this.entries.set(key, entry);

    while (this.entries.size > this.maxEntries) {
      this.entries.delete(this.entries.keys().next().value);
    }

    return {
      allowed: entry.count <= this.limit,
      limit: this.limit,
      remaining: Math.max(0, this.limit - entry.count),
      resetAt: entry.resetAt,
      total: entry.count,
    };
  }

  get limit() {
    return this._limit || config.max;
  }

  set limit(value) {
    this._limit = value;
  }

  reset(key) {
    if (key) return this.entries.delete(key);

    this.entries.clear();
    return true;
  }

  get size() {
    return this.entries.size;
  }
}

// ---------------------------------------------------------
// Client identity
// Do not trust X-Forwarded-For unless the reverse proxy is
// correctly configured and Express trust proxy is restricted.
// ---------------------------------------------------------

function getClientIp(req) {
  if (req.ip && config.trustProxy) {
    return req.ip;
  }

  return req.socket?.remoteAddress || "unknown";
}

function getClientKey(req) {
  const userId = req.user?.id ?? req.user?._id;

  if (userId !== undefined && userId !== null) {
    return `user:${String(userId)}`;
  }

  return `ip:${getClientIp(req)}`;
}

function hashKey(value) {
  return crypto
    .createHash("sha256")
    .update(String(value))
    .digest("hex");
}

// ---------------------------------------------------------
// Rate-limit headers
// ---------------------------------------------------------

function setHeaders(res, result) {
  res.setHeader("RateLimit-Limit", String(result.limit));
  res.setHeader("RateLimit-Remaining", String(result.remaining));
  res.setHeader(
    "RateLimit-Reset",
    String(Math.ceil(result.resetAt / 1000))
  );

  if (!result.allowed) {
    res.setHeader(
      "Retry-After",
      String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000)))
    );
  }
}

// ---------------------------------------------------------
// Middleware factory
// ---------------------------------------------------------

function createRateLimiter(options = {}) {
  const windowMs = positiveInteger(
    options.windowMs,
    config.windowMs
  );

  const max = positiveInteger(options.max, config.max);
  const message =
    options.message || "Too many requests. Please try again later.";
  const code = options.code || "RATE_LIMIT_EXCEEDED";
  const skipSuccessfulRequests = options.skipSuccessfulRequests === true;
  const skip = typeof options.skip === "function"
    ? options.skip
    : () => false;

  const store = options.store || new MemoryStore({
    windowMs,
    maxEntries: options.maxEntries || config.maxEntries,
  });

  store.limit = max;

  return function rateLimitMiddleware(req, res, next) {
    if (skip(req)) return next();

    const rawKey = options.keyGenerator
      ? options.keyGenerator(req)
      : getClientKey(req);

    const key = hashKey(`${options.name || "general"}:${rawKey}`);
    const result = store.consume(key);

    setHeaders(res, result);

    if (!result.allowed) {
      return res.status(429).json({
        success: false,
        error: {
          code,
          message,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((result.resetAt - Date.now()) / 1000)
          ),
        },
        ...(req.id ? { requestId: req.id } : {}),
      });
    }

    if (skipSuccessfulRequests) {
      res.once("finish", () => {
        if (res.statusCode < 400) {
          store.reset(key);
        }
      });
    }

    return next();
  };
}

// ---------------------------------------------------------
// Preconfigured limiters
// ---------------------------------------------------------

const general = createRateLimiter({
  name: "general",
  windowMs: config.windowMs,
  max: config.max,
});

const authentication = createRateLimiter({
  name: "authentication",
  windowMs: config.authWindowMs,
  max: config.authMax,
  code: "AUTH_RATE_LIMIT_EXCEEDED",
  message: "Too many authentication attempts. Try again later.",
});

const financial = createRateLimiter({
  name: "financial",
  windowMs: config.financialWindowMs,
  max: config.financialMax,
  code: "FINANCIAL_RATE_LIMIT_EXCEEDED",
  message: "Too many financial requests. Try again later.",
});

// ---------------------------------------------------------
// Configuration and diagnostics
// ---------------------------------------------------------

function configure(options = {}) {
  const allowed = new Set(["windowMs", "max", "authWindowMs", "authMax", "financialWindowMs", "financialMax", "maxEntries", "trustProxy"]);
  for (const [key, value] of Object.entries(options)) {
    if (!allowed.has(key)) throw new TypeError(`Unknown rate-limit option: ${key}`);
    if (key === "trustProxy") {
      if (typeof value !== "boolean") throw new TypeError("trustProxy must be boolean");
    } else {
      positiveInteger(value, config[key]);
    }
  }
  Object.assign(config, options);
  return getConfig();
}

function getConfig() {
  return {
    windowMs: config.windowMs,
    max: config.max,
    authWindowMs: config.authWindowMs,
    authMax: config.authMax,
    financialWindowMs: config.financialWindowMs,
    financialMax: config.financialMax,
    maxEntries: config.maxEntries,
    trustProxy: config.trustProxy,
  };
}

module.exports = {
  MemoryStore,
  createRateLimiter,
  general,
  authentication,
  financial,
  getClientIp,
  getClientKey,
  configure,
  getConfig,
};
