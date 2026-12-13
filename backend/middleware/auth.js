
'use strict';

/**
 * ============================================================
 * BLOXIO AUTH MIDDLEWARE V10
 * Canonical Authentication Adapter
 * ============================================================
 *
 * Responsibilities:
 * - Centralized authentication
 * - Optional authentication
 * - Role-based authorization
 * - Email verification guard
 * - KYC approval guard
 * - Backward-compatible exports
 *
 * JWT verification and account validation are delegated
 * exclusively to backend/modules/auth.js.
 *
 * Node.js | Express | PostgreSQL
 * ============================================================
 */

// ============================================================
// LOAD CANONICAL AUTH MODULE
// ============================================================

const authModule = require('../modules/auth');

if (
  !authModule ||
  typeof authModule.authMiddleware !== 'function'
) {
  throw new Error(
    'BLOXIO_AUTH: Canonical authentication middleware unavailable'
  );
}

const authMiddleware = authModule.authMiddleware;

// ============================================================
// AUTHENTICATION
// Required authentication
// ============================================================

function requireAuth(req, res, next) {
  return authMiddleware(req, res, next);
}

// Backward-compatible alias.
const authenticate = requireAuth;

// ============================================================
// OPTIONAL AUTHENTICATION
//
// No Authorization header:
// Continue as guest.
//
// Authorization header exists:
// Validate through canonical middleware.
//
// Invalid token:
// Reject request; never silently downgrade to guest.
// ============================================================

function optionalAuth(req, res, next) {
  const authorization = req.headers.authorization;

  if (
    typeof authorization !== 'string' ||
    authorization.trim() === ''
  ) {
    return next();
  }

  return authMiddleware(req, res, next);
}

// ============================================================
// ROLE-BASED ACCESS CONTROL
// ============================================================

function requireRole(...allowedRoles) {
  const roles = allowedRoles
    .flat()
    .filter(
      role =>
        typeof role === 'string' &&
        role.trim().length > 0
    );

  if (roles.length === 0) {
    throw new Error(
      'BLOXIO_AUTH: At least one allowed role is required'
    );
  }

  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'AUTHENTICATION_REQUIRED'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'INSUFFICIENT_PERMISSIONS'
      });
    }

    return next();
  };
}

// ============================================================
// ADMIN ACCESS
// ============================================================

const admin = requireRole('admin');

// ============================================================
// EMAIL VERIFICATION
// ============================================================

function requireVerifiedEmail(req, res, next) {
  if (
    typeof authModule.requireVerifiedEmail === 'function'
  ) {
    return authModule.requireVerifiedEmail(req, res, next);
  }

  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED'
    });
  }

  if (req.user.emailVerified !== true) {
    return res.status(403).json({
      success: false,
      error: 'EMAIL_VERIFICATION_REQUIRED'
    });
  }

  return next();
}

// ============================================================
// KYC APPROVAL
// ============================================================

function requireApprovedKyc(req, res, next) {
  if (
    typeof authModule.requireApprovedKyc === 'function'
  ) {
    return authModule.requireApprovedKyc(req, res, next);
  }

  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED'
    });
  }

  if (req.user.kycStatus !== 'approved') {
    return res.status(403).json({
      success: false,
      error: 'KYC_APPROVAL_REQUIRED'
    });
  }

  return next();
}

// ============================================================
// COMPOSITE GUARDS
// ============================================================

function requireAdmin(req, res, next) {
  return requireAuth(req, res, error => {
    if (error) return next(error);

    return admin(req, res, next);
  });
}

function requireVerifiedAccount(req, res, next) {
  return requireAuth(req, res, error => {
    if (error) return next(error);

    return requireVerifiedEmail(req, res, next);
  });
}

function requireKycAccount(req, res, next) {
  return requireAuth(req, res, error => {
    if (error) return next(error);

    return requireApprovedKyc(req, res, next);
  });
}

// ============================================================
// EXPORTS
// ============================================================

// Preserve legacy usage:
//
// const auth = require('../middleware/auth');
// router.get('/private', auth, handler);
//
// Also support:
//
// const {
//   authMiddleware,
//   optionalAuth,
//   admin,
//   requireRole
// } = require('../middleware/auth');

module.exports = authMiddleware;

Object.assign(module.exports, {
  authMiddleware,
  requireAuth,
  authenticate,
  optionalAuth,

  requireRole,
  admin,
  requireAdmin,

  requireVerifiedEmail,
  requireApprovedKyc,

  requireVerifiedAccount,
  requireKycAccount
});
