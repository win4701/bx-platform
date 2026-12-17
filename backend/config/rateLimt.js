"use strict";

/* =========================================================
   BLOXIO RATE LIMIT CONFIG
========================================================= */

const config = require("./index");

function createMemoryStore(windowMs) {
  const hits = new Map();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }, Math.max(10000, Math.min(windowMs, 60000)));

  if (typeof timer.unref === "function") {
    timer.unref();
  }

  return {
    async increment(key) {
      const now = Date.now();
      const current = hits.get(key);
      if (!current || now >= current.resetAt) {
        const next = { count: 1, resetAt: now + windowMs };
        hits.set(key, next);
        return next;
      }
      current.count += 1;
      return current;
    }
  };
}

function defaultKeyGenerator(req) {
  const userId = req.user?.id ? `u:${req.user.id}` : null;
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  return userId ? `${userId}:${ip}` : `ip:${ip}`;
}

function buildLimiter({
  name = "global",
  windowMs = config.security.rateLimit.windowMs,
  max = config.security.rateLimit.max,
  keyGenerator = defaultKeyGenerator
} = {}) {
  const store = createMemoryStore(windowMs);

  return async function rateLimitMiddleware(req, res, next) {
    try {
      const rawKey = keyGenerator(req);
      const bucketKey = `${config.redis.prefix}rl:${name}:${rawKey}`;
      const record = await store.increment(bucketKey);

      const remaining = Math.max(0, max - record.count);
      const resetSec = Math.ceil(record.resetAt / 1000);

      res.setHeader("X-RateLimit-Limit", String(max));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(resetSec));

      if (record.count > max) {
        const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - Date.now()) / 1000));
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          ok: false,
          error: "rate_limit_exceeded",
          retryAfter: retryAfterSec
        });
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

const globalLimiter = buildLimiter({
  name: "global",
  windowMs: config.security.rateLimit.windowMs,
  max: config.security.rateLimit.max
});

const authLimiter = buildLimiter({
  name: "auth",
  windowMs: 60000,
  max: 15
});

const financialLimiter = buildLimiter({
  name: "financial",
  windowMs: 60000,
  max: 30
});

module.exports = {
  buildLimiter,
  globalLimiter,
  authLimiter,
  financialLimiter
};
