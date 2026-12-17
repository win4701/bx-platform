'use strict';

/**
 * ============================================================
 * BLOXIO AUTH MIDDLEWARE V11
 * Canonical Authentication & Authorization Adapter
 * ============================================================
 */

const authModule = require('../modules/auth');

if (!authModule || typeof authModule.authMiddleware !== 'function') {
  throw new Error('BLOXIO_AUTH: Canonical authentication middleware unavailable');
}

const authMiddleware = authModule.authMiddleware;

function requireAuth(req, res, next) {
  return authMiddleware(req, res, next);
}

const authenticate = requireAuth;

function optionalAuth(req, res, next) {
  const authorization = req.headers.authorization;

  if (typeof authorization !== 'string' || authorization.trim() === '') {
    return next();
  }

  return authMiddleware(req, res, next);
}

function requireRole(...allowedRoles) {
  const roles = allowedRoles
    .flat()
    .filter((role) => typeof role === 'string' && role.trim().length > 0)
    .map((role) => role.toLowerCase());

  if (roles.length === 0) {
    throw new Error('BLOXIO_AUTH: At least one allowed role is required');
  }

  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'AUTHENTICATION_REQUIRED',
        requestId: req.requestId || req.id
      });
    }

    const userRole = String(req.user.role || '').toLowerCase();
    if (!roles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: 'INSUFFICIENT_PERMISSIONS',
        requestId: req.requestId || req.id
      });
    }

    return next();
  };
}

const admin = requireRole('admin', 'superadmin');
const superAdmin = requireRole('superadmin');

function requireVerifiedEmail(req, res, next) {
  if (typeof authModule.requireVerifiedEmail === 'function') {
    return authModule.requireVerifiedEmail(req, res, next);
  }

  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED',
      requestId: req.requestId || req.id
    });
  }

  if (req.user.emailVerified !== true) {
    return res.status(403).json({
      success: false,
      error: 'EMAIL_VERIFICATION_REQUIRED',
      requestId: req.requestId || req.id
    });
  }

  return next();
}

function requireApprovedKyc(req, res, next) {
  if (typeof authModule.requireApprovedKyc === 'function') {
    return authModule.requireApprovedKyc(req, res, next);
  }

  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED',
      requestId: req.requestId || req.id
    });
  }

  if (req.user.kycStatus !== 'approved') {
    return res.status(403).json({
      success: false,
      error: 'KYC_APPROVAL_REQUIRED',
      requestId: req.requestId || req.id
    });
  }

  return next();
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, (error) => {
    if (error) return next(error);
    return admin(req, res, next);
  });
}

function requireSuperAdmin(req, res, next) {
  return requireAuth(req, res, (error) => {
    if (error) return next(error);
    return superAdmin(req, res, next);
  });
}

function requireVerifiedAccount(req, res, next) {
  return requireAuth(req, res, (error) => {
    if (error) return next(error);
    return requireVerifiedEmail(req, res, next);
  });
}

function requireKycAccount(req, res, next) {
  return requireAuth(req, res, (error) => {
    if (error) return next(error);
    return requireApprovedKyc(req, res, next);
  });
}

module.exports = authMiddleware;

Object.assign(module.exports, {
  authMiddleware,
  requireAuth,
  authenticate,
  optionalAuth,
  requireRole,
  admin,
  superAdmin,
  requireAdmin,
  requireSuperAdmin,
  requireVerifiedEmail,
  requireApprovedKyc,
  requireVerifiedAccount,
  requireKycAccount
});
