import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Shared Middleware
 * Version 4.2.0
 *
 * CommonJS + Express
 * No business logic or blockchain operations belong here.
 */

const crypto = require("crypto");

const config = {
  requestIdHeader: "x-request-id",
  jsonLimit: process.env.JSON_LIMIT || "1mb",
  maxRequestIdLength: 128,
  enableRequestLogging: process.env.NODE_ENV !== "test",
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// ---------------------------------------------------------
// Request ID
// ---------------------------------------------------------

function requestId(req, res, next) {
  const incoming = req.get(config.requestIdHeader);
  const validIncoming =
    typeof incoming === "string" &&
    incoming.length <= config.maxRequestIdLength &&
    /^[a-zA-Z0-9._-]+$/.test(incoming);

  req.id = validIncoming ? incoming : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);

  next();
}

// ---------------------------------------------------------
// Request timing and logging
// ---------------------------------------------------------

function requestLogger(req, res, next) {
  const startedAt = Date.now();

  res.once("finish", () => {
    if (!config.enableRequestLogging) return;

    const entry = {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    };

    // Do not log request bodies, authorization headers,
    // cookies, private keys, or recovery phrases.
    const logger = require("./logger");
    const log =
      typeof logger.info === "function"
        ? logger.info.bind(logger)
        : console.info.bind(console);

    log("[HTTP]", entry);
  });

  next();
}

// ---------------------------------------------------------
// Security headers
// ---------------------------------------------------------

function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");

  next();
}

// ---------------------------------------------------------
// Content type checks
// ---------------------------------------------------------

function requireJsonForWrites(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Let multipart and other explicitly supported content types
  // be handled by their dedicated parsers/routes.
  if (
    req.is("application/json") ||
    req.is("application/*+json") ||
    req.is("multipart/form-data") ||
    req.is("application/x-www-form-urlencoded")
  ) {
    return next();
  }

  return res.status(415).json({
    success: false,
    error: {
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Unsupported request content type.",
    },
    requestId: req.id,
  });
}

// ---------------------------------------------------------
// Basic request validation
// ---------------------------------------------------------

function validateRequestBasics(options = {}) {
  const maxUrlLength = options.maxUrlLength ?? 8192;
  if (!Number.isSafeInteger(maxUrlLength) || maxUrlLength < 256 || maxUrlLength > 65536) {
    throw new TypeError("maxUrlLength must be an integer between 256 and 65536");
  }

  return function requestBasics(req, res, next) {
    if (req.originalUrl.length > maxUrlLength) {
      return res.status(414).json({
        success: false,
        error: {
          code: "URI_TOO_LONG",
          message: "Request URL is too long.",
        },
        requestId: req.id,
      });
    }

    next();
  };
}

// ---------------------------------------------------------
// Async handler utility
// Useful with Express versions that don't automatically
// forward rejected async route-handler promises.
// ---------------------------------------------------------

function asyncHandler(handler) {
  if (typeof handler !== "function") {
    throw new TypeError("asyncHandler expects a function.");
  }

  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

// ---------------------------------------------------------
// Not found handler
// ---------------------------------------------------------

function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Resource not found.",
    },
    requestId: req.id,
  });
}

// ---------------------------------------------------------
// Central error handler
// ---------------------------------------------------------

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const rawStatus = Number(err.status || err.statusCode);
  const status =
    Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599
      ? rawStatus
      : 500;

  const isProduction = process.env.NODE_ENV === "production";

  if (status >= 500) {
    const logger = require("./logger");
    const log =
      typeof logger.error === "function"
        ? logger.error.bind(logger)
        : console.error.bind(console);

    log("[HTTP_ERROR]", {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status,
      message: err.message,
      timestamp: new Date().toISOString(),
    });
  }

  const response = {
    success: false,
    error: {
      code: err.code || (status === 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR"),
      message:
        status >= 500 && isProduction
          ? "An internal server error occurred."
          : err.message || "Request failed.",
    },
    requestId: req.id,
  };

  // Only expose explicitly safe validation details.
  if (
    status < 500 &&
    Array.isArray(err.validationErrors)
  ) {
    response.error.details = err.validationErrors;
  }

  return res.status(status).json(response);
}

// ---------------------------------------------------------
// Combined middleware
//
// app.js can use:
//   app.use(middleware.createMiddleware());
// ---------------------------------------------------------

function createMiddleware(options = {}) {
  const stack = [
    requestId,
    securityHeaders,
    validateRequestBasics(options),
    requestLogger,
  ];

  if (options.requireJsonForWrites === true) {
    stack.push(requireJsonForWrites);
  }

  return function bxsMiddleware(req, res, next) {
    let index = 0;

    function run(error) {
      if (error) return next(error);

      const handler = stack[index++];
      if (!handler) return next();

      try {
        handler(req, res, run);
      } catch (err) {
        next(err);
      }
    }

    run();
  };
}

export { createMiddleware };
export default createMiddleware;
module.exports.createMiddleware = createMiddleware;
module.exports.requestId = requestId;
module.exports.requestLogger = requestLogger;
module.exports.securityHeaders = securityHeaders;
module.exports.requireJsonForWrites = requireJsonForWrites;
module.exports.validateRequestBasics = validateRequestBasics;
module.exports.asyncHandler = asyncHandler;
module.exports.notFound = notFound;
module.exports.errorHandler = errorHandler;
module.exports.config = config;
