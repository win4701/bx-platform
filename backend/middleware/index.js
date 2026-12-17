"use strict";

/* =========================================================
   BLOXIO MIDDLEWARE SYSTEM — CENTRALIZED
========================================================= */

const helmet = require("helmet");
const rateLimitConfig = require("../config/rateLimit");
const authModule = require("./auth");
const rbac = require("./rbac");
const validate = require("./validate");
const idempotency = require("./idempotency");
const errorHandler = require("./errorHandler");

if (typeof authModule !== "function") {
  throw new TypeError("BLOXIO MIDDLEWARE: canonical auth middleware unavailable");
}

const auth = authModule;
const optionalAuth = authModule.optionalAuth;
const admin = authModule.admin;

if (typeof optionalAuth !== "function" || typeof admin !== "function") {
  throw new TypeError("BLOXIO MIDDLEWARE: canonical auth guards are incomplete");
}

function security(app) {
  if (!app || typeof app.use !== "function") {
    throw new TypeError("BLOXIO MIDDLEWARE: security() requires an Express app");
  }

  app.use(helmet());

  app.use((req, res, next) => {
    req.realIP = req.ip || req.socket?.remoteAddress || null;
    return next();
  });

  return app;
}

const rate = Object.freeze({
  global: rateLimitConfig.globalLimiter,
  auth: rateLimitConfig.authLimiter,
  withdraw: rateLimitConfig.financialLimiter
});

module.exports = {
  security,
  rate,
  auth,
  authenticate: auth,
  optionalAuth,
  admin,
  rbac,
  validate,
  idempotency,
  errorHandler
};
