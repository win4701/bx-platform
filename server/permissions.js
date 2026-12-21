
"use strict";

/**
 * BXS Network — Permissions & Authorization
 * Version 4.2.0
 *
 * Works with server/auth.js:
 *   req.user
 *   req.auth
 *
 * Keep authorization decisions server-side.
 */

const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  admin: [
    "users:read",
    "users:write",
    "users:disable",
    "wallets:read",
    "wallets:manage",
    "transfers:read",
    "transfers:manage",
    "deposits:read",
    "deposits:manage",
    "withdrawals:read",
    "withdrawals:manage",
    "governance:read",
    "governance:manage",
    "validators:read",
    "validators:manage",
    "bridge:read",
    "bridge:manage",
    "treasury:read",
    "treasury:manage",
    "monitoring:read",
    "audit:read",
    "permissions:manage",
  ],

  operator: [
    "users:read",
    "wallets:read",
    "transfers:read",
    "deposits:read",
    "withdrawals:read",
    "governance:read",
    "validators:read",
    "bridge:read",
    "treasury:read",
    "monitoring:read",
  ],

  user: [
    "wallets:read:self",
    "transfers:read:self",
    "transfers:create:self",
    "deposits:read:self",
    "deposits:create:self",
    "withdrawals:read:self",
    "withdrawals:create:self",
    "governance:read",
    "governance:vote",
  ],

  validator: [
    "wallets:read:self",
    "validators:read",
    "validators:operate:self",
    "governance:read",
    "governance:vote",
  ],

  auditor: [
    "users:read",
    "transfers:read",
    "deposits:read",
    "withdrawals:read",
    "governance:read",
    "validators:read",
    "bridge:read",
    "treasury:read",
    "monitoring:read",
    "audit:read",
  ],
});

const config = {
  rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
  permissionResolver: null,
  auditLogger: null,
};

class PermissionError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "PermissionError";
    this.code = options.code || "FORBIDDEN";
    this.status = options.status || 403;
  }
}

// ---------------------------------------------------------
// Configuration
// ---------------------------------------------------------

function initialize(options = {}) {
  if (options.rolePermissions) {
    if (!options.rolePermissions || typeof options.rolePermissions !== "object" || Array.isArray(options.rolePermissions)) {
      throw new TypeError("rolePermissions must be an object");
    }
    for (const [role, permissions] of Object.entries(options.rolePermissions)) {
      if (!/^[a-zA-Z0-9:_-]{1,64}$/.test(role) || !Array.isArray(permissions) || permissions.some((permission) => typeof permission !== "string" || permission.length > 128)) {
        throw new TypeError("Each role must map to an array of valid permission strings");
      }
    }
    config.rolePermissions = {
      ...config.rolePermissions,
      ...options.rolePermissions,
    };
  }

  if (options.permissionResolver !== undefined) {
    if (
      options.permissionResolver !== null &&
      typeof options.permissionResolver !== "function"
    ) {
      throw new TypeError("permissionResolver must be a function.");
    }

    config.permissionResolver = options.permissionResolver;
  }

  if (options.auditLogger !== undefined) {
    if (
      options.auditLogger !== null &&
      typeof options.auditLogger !== "function"
    ) {
      throw new TypeError("auditLogger must be a function.");
    }

    config.auditLogger = options.auditLogger;
  }

  return undefined;
}

// ---------------------------------------------------------
// Identity and permissions
// ---------------------------------------------------------

function getUser(req) {
  return req && req.user ? req.user : null;
}

function getUserId(user) {
  if (!user) return null;

  const id = user.id ?? user._id ?? user.userId;
  return id === undefined || id === null ? null : String(id);
}

function getRoles(user) {
  if (!user) return [];

  const roles = Array.isArray(user.roles)
    ? user.roles
    : user.role
      ? [user.role]
      : [];

  return roles.filter((role) => typeof role === "string");
}

function getPermissions(user) {
  if (!user) return [];

  const directPermissions = Array.isArray(user.permissions)
    ? user.permissions
    : [];

  const rolePermissions = getRoles(user).flatMap(
    (role) => config.rolePermissions[role] || []
  );

  return [...new Set([...directPermissions, ...rolePermissions])];
}

function hasRole(user, requiredRoles) {
  if (!user) return false;

  const userRoles = getRoles(user);
  return requiredRoles.some((role) => userRoles.includes(role));
}

function hasPermission(user, permission) {
  if (!user || typeof permission !== "string") return false;

  if (getRoles(user).includes("admin")) {
    return true;
  }

  if (config.permissionResolver) {
    // Dynamic permissions must be checked asynchronously through
    // hasPermissionAsync() rather than synchronously here.
    return false;
  }

  const permissions = getPermissions(user);

  return (
    permissions.includes(permission) ||
    permissions.includes("*") ||
    permissions.includes(`${permission.split(":")[0]}:*`)
  );
}

async function hasPermissionAsync(user, permission, req) {
  if (!user || typeof permission !== "string") return false;

  if (config.permissionResolver) {
    return Boolean(
      await config.permissionResolver({ user, permission, req })
    );
  }

  return hasPermission(user, permission);
}

// ---------------------------------------------------------
// Standard authorization response
// ---------------------------------------------------------

function deny(res, req, status, code, message) {
  return res.status(status).json({
    success: false,
    error: { code, message },
    ...(req && req.id ? { requestId: req.id } : {}),
  });
}

function audit(event) {
  if (!config.auditLogger) return;

  try {
    const result = config.auditLogger(event);

    if (result && typeof result.catch === "function") {
      result.catch((error) => {
        console.error("[BXSPermissions] Audit logger failed:", error.message);
      });
    }
  } catch (error) {
    console.error("[BXSPermissions] Audit logger failed:", error.message);
  }
}

// ---------------------------------------------------------
// Middleware: require authenticated user
// ---------------------------------------------------------

function requireAuthenticated(req, res, next) {
  if (!getUser(req)) {
    return deny(
      res,
      req,
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required."
    );
  }

  return next();
}

// ---------------------------------------------------------
// Middleware: require one of the specified roles
// ---------------------------------------------------------

function requireRole(...roles) {
  const requiredRoles = roles.flat();

  return function roleMiddleware(req, res, next) {
    const user = getUser(req);

    if (!user) {
      return deny(
        res,
        req,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required."
      );
    }

    if (!hasRole(user, requiredRoles)) {
      audit({
        action: "authorization.denied",
        userId: getUserId(user),
        requestId: req.id,
        path: req.path,
        method: req.method,
        requiredRoles,
        timestamp: new Date().toISOString(),
      });

      return deny(
        res,
        req,
        403,
        "INSUFFICIENT_ROLE",
        "You do not have the required role."
      );
    }

    return next();
  };
}

// ---------------------------------------------------------
// Middleware: require permissions
// Supports async dynamic permission resolution.
// ---------------------------------------------------------

function requirePermission(...permissions) {
  const requiredPermissions = permissions.flat();

  if (
    requiredPermissions.length === 0 ||
    requiredPermissions.some((item) => typeof item !== "string")
  ) {
    throw new TypeError("At least one valid permission is required.");
  }

  return async function permissionMiddleware(req, res, next) {
    const user = getUser(req);

    if (!user) {
      return deny(
        res,
        req,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required."
      );
    }

    try {
      for (const permission of requiredPermissions) {
        const allowed = await hasPermissionAsync(
          user,
          permission,
          req
        );

        if (!allowed) {
          audit({
            action: "authorization.denied",
            userId: getUserId(user),
            requestId: req.id,
            path: req.path,
            method: req.method,
            permission,
            timestamp: new Date().toISOString(),
          });

          return deny(
            res,
            req,
            403,
            "INSUFFICIENT_PERMISSION",
            "You do not have the required permission."
          );
        }
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

// ---------------------------------------------------------
// Middleware: resource ownership
//
// resolveOwner(req) must return the authoritative owner ID.
// Never trust a client-provided owner ID without verification.
// ---------------------------------------------------------

function requireOwnership(resolveOwner, options = {}) {
  if (typeof resolveOwner !== "function") {
    throw new TypeError("resolveOwner must be a function.");
  }

  const allowRoles = options.allowRoles || [];

  return async function ownershipMiddleware(req, res, next) {
    const user = getUser(req);

    if (!user) {
      return deny(
        res,
        req,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required."
      );
    }

    if (allowRoles.length && hasRole(user, allowRoles)) {
      return next();
    }

    try {
      const ownerId = await resolveOwner(req);
      const userId = getUserId(user);

      if (
        ownerId !== undefined &&
        ownerId !== null &&
        userId !== null &&
        String(ownerId) === userId
      ) {
        return next();
      }

      audit({
        action: "ownership.denied",
        userId,
        requestId: req.id,
        path: req.path,
        method: req.method,
        timestamp: new Date().toISOString(),
      });

      return deny(
        res,
        req,
        403,
        "RESOURCE_ACCESS_DENIED",
        "You cannot access this resource."
      );
    } catch (error) {
      return next(error);
    }
  };
}

// ---------------------------------------------------------
// Middleware: self or authorized role
// ---------------------------------------------------------

function requireSelfOrRole(paramName = "userId", ...roles) {
  return function selfOrRoleMiddleware(req, res, next) {
    const user = getUser(req);

    if (!user) {
      return deny(
        res,
        req,
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required."
      );
    }

    const requestedId = req.params[paramName];
    const userId = getUserId(user);

    if (
      requestedId !== undefined &&
      userId !== null &&
      String(requestedId) === userId
    ) {
      return next();
    }

    if (roles.length && hasRole(user, roles)) {
      return next();
    }

    return deny(
      res,
      req,
      403,
      "RESOURCE_ACCESS_DENIED",
      "You cannot access this account."
    );
  };
}

// ---------------------------------------------------------
// Utilities
// ---------------------------------------------------------

function getAuthorizationContext(req) {
  const user = getUser(req);

  if (!user) return null;

  return {
    userId: getUserId(user),
    roles: getRoles(user),
    permissions: getPermissions(user),
  };
}

function getConfig() {
  return {
    rolePermissions: { ...config.rolePermissions },
    dynamicResolverEnabled: Boolean(config.permissionResolver),
    auditLoggerEnabled: Boolean(config.auditLogger),
  };
}

export {PermissionError,
  initialize,
  requireAuthenticated,
  requireRole,
  requirePermission,
  requireOwnership,
  requireSelfOrRole,
  hasRole,
  hasPermission,
  hasPermissionAsync,
  getAuthorizationContext,
  getConfig,};
export default {PermissionError,
  initialize,
  requireAuthenticated,
  requireRole,
  requirePermission,
  requireOwnership,
  requireSelfOrRole,
  hasRole,
  hasPermission,
  hasPermissionAsync,
  getAuthorizationContext,
  getConfig,};