"use strict";

/* =========================================================
   BLOXIO IDEMPOTENCY MIDDLEWARE
========================================================= */

const crypto = require("crypto");
const redis = require("../core/redis");

const DEFAULT_TTL_SEC = 86400;

function hashPayload(payload) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload ?? {}))
    .digest("hex");
}

function idempotency(options = {}) {
  const ttlSec = Number(options.ttlSec) > 0 ? Number(options.ttlSec) : DEFAULT_TTL_SEC;
  const required = options.required === true;

  return async function idempotencyMiddleware(req, res, next) {
    const rawKey = req.headers["x-idempotency-key"];
    const key = typeof rawKey === "string" ? rawKey.trim() : "";

    if (!key) {
      if (required) {
        return res.status(400).json({
          success: false,
          error: "IDEMPOTENCY_KEY_REQUIRED"
        });
      }
      return next();
    }

    if (key.length > 150) {
      return res.status(400).json({
        success: false,
        error: "INVALID_IDEMPOTENCY_KEY"
      });
    }

    const actor = req.user?.id ? `u:${req.user.id}` : `ip:${req.ip || "anon"}`;
    const cacheKey = `idempotency:${actor}:${req.method}:${req.originalUrl}:${key}`;
    const requestHash = hashPayload({ body: req.body, query: req.query });

    try {
      const cached = await redis?.getCache?.(cacheKey);
      if (cached && typeof cached === "object") {
        if (cached.requestHash && cached.requestHash !== requestHash) {
          return res.status(409).json({
            success: false,
            error: "IDEMPOTENCY_PAYLOAD_MISMATCH"
          });
        }
        return res.status(cached.statusCode || 200).json(cached.body);
      }

      const originalJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 500) {
          redis
            ?.setCache?.(
              cacheKey,
              {
                statusCode: res.statusCode,
                requestHash,
                body
              },
              ttlSec
            )
            .catch(() => {});
        }
        return originalJson(body);
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = idempotency;
