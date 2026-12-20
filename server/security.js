import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Security Layer
 * Version 3
 *
 * Responsibilities:
 * - Security headers
 * - CORS policy
 * - Origin validation for state-changing requests
 * - Request size and content-type protections
 * - Secure cookie options
 * - Safe configuration validation
 *
 * Authentication belongs in auth.js.
 * Authorization belongs in permissions.js.
 */

const crypto = require("crypto");

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

const config = {
  allowedOrigins: parseOrigins(process.env.CORS_ORIGINS || ""),
  allowNoOrigin: process.env.CORS_ALLOW_NO_ORIGIN === "true",
  allowCredentials: process.env.CORS_ALLOW_CREDENTIALS !== "false",
  maxRequestBytes: parsePositiveInteger(
    process.env.SECURITY_MAX_REQUEST_BYTES,
    1024 * 1024
  ),
  maxUrlLength: parsePositiveInteger(
    process.env.SECURITY_MAX_URL_LENGTH,
    8192
  ),
  enableCSP: process.env.SECURITY_CSP !== "false",
  trustProxy: process.env.TRUST_PROXY === "true",
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function parseOrigins(value) {
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      try {
        const parsed = new URL(origin);

        if (
          !["http:", "https:"].includes(parsed.protocol) ||
          parsed.username ||
          parsed.password ||
          parsed.pathname !== "/" ||
          parsed.search ||
          parsed.hash
        ) {
          throw new Error("Invalid origin");
        }

        return parsed.origin;
      } catch {
        throw new Error(`Invalid CORS origin configured: ${origin}`);
      }
    });
}

function parsePositiveInteger(value, fallback) {
  if (value === undefined || value === "") return fallback;

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer; received: ${value}`);
  }

  return parsed;
}

function normalizeOrigin(origin) {
  if (typeof origin !== "string" || !origin) return null;

  try {
    const parsed = new URL(origin);

    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.origin === "null"
    ) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------
// Security headers
// ---------------------------------------------------------

function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (IS_PRODUCTION) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }

  if (config.enableCSP) {
    // API-oriented baseline. Configure a separate policy for pages
    // that legitimately load scripts, styles, or images.
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    );
  }

  next();
}

// ---------------------------------------------------------
// CORS
// ---------------------------------------------------------

function cors(req, res, next) {
  const originHeader = req.get("Origin");

  if (!originHeader) {
    if (config.allowNoOrigin) return next();

    // Non-browser clients may not send Origin. Continue here;
    // authentication and authorization must still protect routes.
    return next();
  }

  const origin = normalizeOrigin(originHeader);

  if (
    !origin ||
    !config.allowedOrigins.includes(origin)
  ) {
    return res.status(403).json({
      success: false,
      error: {
        code: "ORIGIN_NOT_ALLOWED",
        message: "Request origin is not allowed.",
      },
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");

  if (config.allowCredentials) {
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS"
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, X-Request-Id, X-CSRF-Token"
  );

  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  next();
}

// ---------------------------------------------------------
// Origin validation for state-changing browser requests
//
// This is not a replacement for CSRF tokens when cookie-based
// authentication is used.
// ---------------------------------------------------------

function validateOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const originHeader = req.get("Origin");

  // Non-browser API clients commonly omit Origin. They must still
  // authenticate normally. Cookie-based browser sessions should
  // additionally use a CSRF token.
  if (!originHeader) return next();

  const origin = normalizeOrigin(originHeader);

  if (!origin || !config.allowedOrigins.includes(origin)) {
    return res.status(403).json({
      success: false,
      error: {
        code: "INVALID_REQUEST_ORIGIN",
        message: "Request origin is not allowed.",
      },
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  next();
}

// ---------------------------------------------------------
// Request limits
// Place before body parsers if enforcing Content-Length.
// Body parser limits must also be configured in app.js.
// ---------------------------------------------------------

function requestLimits(req, res, next) {
  if (req.originalUrl.length > config.maxUrlLength) {
    return res.status(414).json({
      success: false,
      error: {
        code: "URI_TOO_LONG",
        message: "Request URL is too long.",
      },
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  const rawLength = req.headers["content-length"];

  if (rawLength !== undefined) {
    const length = Number(rawLength);

    if (
      !Number.isSafeInteger(length) ||
      length < 0 ||
      length > config.maxRequestBytes
    ) {
      return res.status(413).json({
        success: false,
        error: {
          code: "REQUEST_TOO_LARGE",
          message: "Request body exceeds the allowed size.",
        },
        ...(req.id ? { requestId: req.id } : {}),
      });
    }
  }

  next();
}

// ---------------------------------------------------------
// Content-type enforcement for API write requests
// ---------------------------------------------------------

function enforceContentType(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const contentType = req.get("Content-Type");

  if (!contentType) {
    return res.status(415).json({
      success: false,
      error: {
        code: "CONTENT_TYPE_REQUIRED",
        message: "Content-Type header is required.",
      },
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  const accepted =
    req.is("application/json") ||
    req.is("application/*+json") ||
    req.is("application/x-www-form-urlencoded") ||
    req.is("multipart/form-data");

  if (!accepted) {
    return res.status(415).json({
      success: false,
      error: {
        code: "UNSUPPORTED_MEDIA_TYPE",
        message: "Unsupported request content type.",
      },
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  next();
}

// ---------------------------------------------------------
// Cookie options
// Use secure cookies for session identifiers only.
// Never place private keys or recovery phrases in cookies.
// ---------------------------------------------------------

function getCookieOptions(overrides = {}) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new TypeError("Cookie options must be an object");
  }
  const options = {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "lax",
    path: "/",
    ...overrides,
  };
  // Session cookies must never become script-readable.
  options.httpOnly = true;
  if (IS_PRODUCTION) options.secure = true;
  if (!["strict", "lax", "none"].includes(options.sameSite)) {
    throw new TypeError("sameSite must be strict, lax, or none");
  }
  if (options.sameSite === "none" && !options.secure) {
    throw new TypeError("SameSite=None cookies must be Secure");
  }
  return options;
}

// ---------------------------------------------------------
// Constant-time comparison for fixed-length secret values
// Both values must be supplied by trusted server-side code.
// ---------------------------------------------------------

function timingSafeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") {
    return false;
  }

  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

// ---------------------------------------------------------
// Middleware factory
// ---------------------------------------------------------

function createSecurityMiddleware(options = {}) {
  const stack = [
    requestLimits,
    securityHeaders,
  ];

  if (options.cors !== false) {
    stack.push(cors);
  }

  if (options.validateOrigin === true) {
    stack.push(validateOrigin);
  }

  if (options.enforceContentType === true) {
    stack.push(enforceContentType);
  }

  return function bxsSecurity(req, res, next) {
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

// ---------------------------------------------------------
// Runtime configuration
// ---------------------------------------------------------

function getConfig() {
  return {
    environment: NODE_ENV,
    allowedOrigins: [...config.allowedOrigins],
    allowCredentials: config.allowCredentials,
    maxRequestBytes: config.maxRequestBytes,
    maxUrlLength: config.maxUrlLength,
    enableCSP: config.enableCSP,
    trustProxy: config.trustProxy,
  };
}

module.exports = {
  version: "4.2.0",
  createSecurityMiddleware,
  securityHeaders,
  cors,
  validateOrigin,
  requestLimits,
  enforceContentType,
  getCookieOptions,
  timingSafeEqual,
  getConfig,
};
