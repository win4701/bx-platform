/**
 * BXS Network — Shared Middleware
 * Version 4.3.0 (ESM + Express)
 *
 * No business logic or blockchain operations belong here.
 */

import crypto from "node:crypto";

const config = Object.freeze({
  requestIdHeader: "x-request-id",
  jsonLimit: process.env.JSON_LIMIT || "1mb",
  maxRequestIdLength: 128,
  enableRequestLogging: process.env.NODE_ENV !== "test",
});

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

let cachedLogger = null;
let loggerResolved = false;

async function resolveLogger() {
  if (loggerResolved) return cachedLogger;
  loggerResolved = true;
  try {
    const mod = await import("./logger.js");
    cachedLogger = mod.default || mod;
  } catch {
    cachedLogger = null;
  }
  return cachedLogger;
}

function writeLog(level, payload) {
  const fallback = level === "error" ? console.error : console.info;
  if (cachedLogger && typeof cachedLogger[level] === "function") {
    cachedLogger[level](payload);
    return;
  }
  fallback(payload);
  resolveLogger().then((lg) => {
    if (lg && typeof lg[level] === "function") {
      // Warm cache for subsequent calls without duplicating output.
    }
  });
}

// Warm logger cache asynchronously on module load.
void resolveLogger();

// ---------------------------------------------------------
// Request ID
// ---------------------------------------------------------

export function requestId(req, res, next) {
  const incoming = req.get?.(config.requestIdHeader) ?? req.headers?.[config.requestIdHeader];
  const validIncoming =
    typeof incoming === "string" &&
    incoming.length > 0 &&
    incoming.length <= config.maxRequestIdLength &&
    /^[a-zA-Z0-9._-]+$/.test(incoming);

  req.id = validIncoming ? incoming : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
}

// ---------------------------------------------------------
// Request timing and logging
// ---------------------------------------------------------

export function requestLogger(req, res, next) {
  const startedAt = Date.now();

  res.once("finish", () => {
    if (!config.enableRequestLogging) return;

    const entry = {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl || req.path,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    };

    writeLog("info", `"[HTTP] ${JSON.stringify(entry)}"`.slice(1, -1));
  });

  next();
}

// ---------------------------------------------------------
// Security headers
// ---------------------------------------------------------

export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  next();
}

// ---------------------------------------------------------
// Content type checks
// ---------------------------------------------------------

export function requireJsonForWrites(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  if (
    req.is?.("application/json") ||
    req.is?.("application/*+json") ||
    req.is?.("multipart/form-data") ||
    req.is?.("application/x-www-form-urlencoded")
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

export function validateRequestBasics(options = {}) {
  const maxUrlLength = options.maxUrlLength ?? 8192;
  if (!Number.isSafeInteger(maxUrlLength) || maxUrlLength < 256 || maxUrlLength > 65536) {
    throw new TypeError("maxUrlLength must be an integer between 256 and 65536");
  }

  return function requestBasics(req, res, next) {
    const url = req.originalUrl || req.url || "";
    if (url.length > maxUrlLength) {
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
// ---------------------------------------------------------

export function asyncHandler(handler) {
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

export function notFound(req, res) {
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

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const errorObj = err && typeof err === "object" ? err : new Error(String(err || "Unknown error"));
  const rawStatus = Number(errorObj.status || errorObj.statusCode);
  const status =
    Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599
      ? rawStatus
      : 500;

  const isProduction = process.env.NODE_ENV === "production";

  if (status >= 500) {
    const entry = {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl || req.path,
      status,
      message: errorObj.message,
      timestamp: new Date().toISOString(),
    };
    writeLog("error", `[HTTP_ERROR] ${JSON.stringify(entry)}`);
  }

  const response = {
    success: false,
    error: {
      code: errorObj.code || (status === 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR"),
      message:
        status >= 500 && isProduction
          ? "An internal server error occurred."
          : errorObj.message || "Request failed.",
    },
    requestId: req.id,
  };

  if (status < 500 && Array.isArray(errorObj.validationErrors)) {
    response.error.details = errorObj.validationErrors;
  }

  return res.status(status).json(response);
}

// ---------------------------------------------------------
// Combined middleware
// ---------------------------------------------------------

export function createMiddleware(options = {}) {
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

export { config as middlewareConfig };
export default createMiddleware;
