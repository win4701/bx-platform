import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Authentication
 * Version 4.2.0
 *
 * Requires:
 *   npm install jsonwebtoken
 *
 * Configure:
 *   JWT_SECRET=<long-random-secret>
 *
 * Integrate user lookup with the existing database/users module.
 */

const jwt = require("jsonwebtoken");

const config = {
  issuer: process.env.JWT_ISSUER || "bxs-network",
  audience: process.env.JWT_AUDIENCE || "bxs-api",
  algorithms: ["HS256"],
  accessTokenTtl: process.env.JWT_ACCESS_TTL || "15m",
  clockTolerance: 5,
};

function getSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "JWT_SECRET must be configured with at least 32 characters."
    );
  }

  return secret;
}

function extractToken(req) {
  const authorization = req.get("authorization");

  if (!authorization) return null;

  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

function authenticationError(
  res,
  status,
  code,
  message,
  requestId
) {
  return res.status(status).json({
    success: false,
    error: { code, message },
    ...(requestId ? { requestId } : {}),
  });
}

// ---------------------------------------------------------
// Token generation
// Call after validating credentials against the user store.
// Never generate a token from unverified client-supplied roles.
// ---------------------------------------------------------

function signAccessToken(user, options = {}) {
  if (!user || user.id === undefined || user.id === null) {
    throw new TypeError("A valid user with an id is required.");
  }

  const payload = {
    sub: String(user.id),
  };

  // Include only server-verified, non-sensitive claims.
  if (typeof user.role === "string") {
    payload.role = user.role;
  }

  if (Array.isArray(user.permissions)) {
    payload.permissions = user.permissions.filter(
      (permission) => typeof permission === "string"
    );
  }

  return jwt.sign(payload, getSecret(), {
    algorithm: "HS256",
    expiresIn: options.expiresIn || config.accessTokenTtl,
    issuer: config.issuer,
    audience: config.audience,
    jwtid: options.jwtid,
  });
}

// ---------------------------------------------------------
// Verify token
// ---------------------------------------------------------

function verifyAccessToken(token) {
  return jwt.verify(token, getSecret(), {
    algorithms: config.algorithms,
    issuer: config.issuer,
    audience: config.audience,
    clockTolerance: config.clockTolerance,
  });
}

// ---------------------------------------------------------
// Authentication middleware
//
// Optional user lookup:
//   auth.initialize({ findUserById: async (id) => user })
// ---------------------------------------------------------

let findUserById = null;

function initialize(options = {}) {
  if (options.findUserById !== undefined) {
    if (
      options.findUserById !== null &&
      typeof options.findUserById !== "function"
    ) {
      throw new TypeError("findUserById must be a function.");
    }

    findUserById = options.findUserById;
  }

  return module.exports;
}

async function authenticate(req, res, next) {
  const token = extractToken(req);

  if (!token) {
    return authenticationError(
      res,
      401,
      "AUTHENTICATION_REQUIRED",
      "A valid Bearer token is required.",
      req.id
    );
  }

  try {
    const claims = verifyAccessToken(token);

    let user = {
      id: claims.sub,
      role: claims.role,
      permissions: Array.isArray(claims.permissions)
        ? claims.permissions
        : [],
    };

    // Recommended: load the current user to detect disabled accounts
    // and avoid relying exclusively on stale token claims.
    if (findUserById) {
      const currentUser = await findUserById(claims.sub);

      if (!currentUser || currentUser.disabled || currentUser.active === false) {
        return authenticationError(
          res,
          401,
          "INVALID_ACCOUNT",
          "The account is unavailable.",
          req.id
        );
      }

      user = {
        ...currentUser,
        id: String(currentUser.id ?? currentUser._id ?? claims.sub),
      };
    }

    req.auth = claims;
    req.user = user;

    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return authenticationError(
        res,
        401,
        "TOKEN_EXPIRED",
        "Access token has expired.",
        req.id
      );
    }

    if (
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return authenticationError(
        res,
        401,
        "INVALID_TOKEN",
        "Access token is invalid.",
        req.id
      );
    }

    return next(error);
  }
}

// ---------------------------------------------------------
// Optional authentication
// Allows anonymous requests, but validates supplied tokens.
// ---------------------------------------------------------

async function optionalAuthenticate(req, res, next) {
  const token = extractToken(req);

  if (!token) return next();

  return authenticate(req, res, next);
}

// ---------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------

function requireRole(...allowedRoles) {
  return function roleMiddleware(req, res, next) {
    if (!req.user) {
      return authenticationError(
        res,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
        req.id
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return authenticationError(
        res,
        403,
        "INSUFFICIENT_ROLE",
        "You do not have permission to access this resource.",
        req.id
      );
    }

    return next();
  };
}

function requirePermission(...requiredPermissions) {
  return function permissionMiddleware(req, res, next) {
    if (!req.user) {
      return authenticationError(
        res,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
        req.id
      );
    }

    const permissions = Array.isArray(req.user.permissions)
      ? req.user.permissions
      : [];

    const allowed = requiredPermissions.every((permission) =>
      permissions.includes(permission)
    );

    if (!allowed) {
      return authenticationError(
        res,
        403,
        "INSUFFICIENT_PERMISSION",
        "You do not have the required permissions.",
        req.id
      );
    }

    return next();
  };
}

function requireSelfOrRole(paramName = "userId", ...allowedRoles) {
  return function selfOrRoleMiddleware(req, res, next) {
    if (!req.user) {
      return authenticationError(
        res,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required.",
        req.id
      );
    }

    const targetId = String(req.params[paramName] ?? "");
    const currentId = String(req.user.id ?? req.user._id ?? "");

    if (
      targetId === currentId ||
      allowedRoles.includes(req.user.role)
    ) {
      return next();
    }

    return authenticationError(
      res,
      403,
      "ACCESS_DENIED",
      "You cannot access this account.",
      req.id
    );
  };
}

module.exports = {
  initialize,
  authenticate,
  optionalAuthenticate,
  signAccessToken,
  verifyAccessToken,
  requireRole,
  requirePermission,
  requireSelfOrRole,
  extractToken,
  config,
};
