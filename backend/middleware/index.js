
"use strict";

/* =========================================================
   BLOXIO MIDDLEWARE SYSTEM — CENTRALIZED V2
   Path: backend/middleware/index.js

   Authentication:
   middleware/auth.js
   modules/auth.js
========================================================= */

const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const config = require("../config");

const authModule = require("./auth");

if (typeof authModule !== "function") {
  throw new TypeError(
    "BLOXIO MIDDLEWARE: canonical auth middleware unavailable"
  );
}

const auth = authModule;
const optionalAuth = authModule.optionalAuth;
const admin = authModule.admin;

if (
  typeof optionalAuth !== "function" ||
  typeof admin !== "function"
) {
  throw new TypeError(
    "BLOXIO MIDDLEWARE: canonical auth guards are incomplete"
  );
}

/* =========================================================
   CONFIG VALIDATION
========================================================= */

function positiveInteger(value, name) {
  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new TypeError(
      `BLOXIO MIDDLEWARE: ${name} must be a positive integer`
    );
  }

  return number;
}

const globalWindowMs = positiveInteger(
  config?.security?.rateLimit?.windowMs,
  "security.rateLimit.windowMs"
);

const globalMax = positiveInteger(
  config?.security?.rateLimit?.max,
  "security.rateLimit.max"
);

/* =========================================================
   SECURITY HEADERS
========================================================= */

function security(app) {
  if (!app || typeof app.use !== "function") {
    throw new TypeError(
      "BLOXIO MIDDLEWARE: security() requires an Express app"
    );
  }

  app.use(helmet());

  app.use((req, res, next) => {
    // Express resolves req.ip using the configured trust proxy.
    // Never trust X-Forwarded-For directly.
    req.realIP = req.ip || req.socket?.remoteAddress || null;

    return next();
  });

  return app;
}

/* =========================================================
   RATE LIMITER FACTORY
========================================================= */

function createRateLimiter({ windowMs, max, code }) {
  return rateLimit({
    windowMs,
    max,

    standardHeaders: true,
    legacyHeaders: false,

    handler(req, res) {
      const resetTime = req.rateLimit?.resetTime;

      const retryAfter =
        resetTime instanceof Date
          ? Math.max(
              0,
              Math.ceil(
                (resetTime.getTime() - Date.now()) / 1000
              )
            )
          : undefined;

      return res.status(429).json({
        success: false,
        error: code,
        ...(retryAfter !== undefined ? { retryAfter } : {})
      });
    }
  });
}

/* =========================================================
   RATE LIMITERS
========================================================= */

const rate = Object.freeze({
  global: createRateLimiter({
    windowMs: globalWindowMs,
    max: globalMax,
    code: "rate_limit_exceeded"
  }),

  auth: createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    code: "auth_rate_limit_exceeded"
  }),

  withdraw: createRateLimiter({
    windowMs: 60 * 1000,
    max: 3,
    code: "withdraw_rate_limit_exceeded"
  })
});

/* =========================================================
   EXPORTS — BACKWARD COMPATIBLE
========================================================= */

module.exports = {
  security,
  rate,

  auth,
  authenticate: auth,
  optionalAuth,

  admin
};
