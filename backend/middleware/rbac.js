"use strict";

/* =========================================================
   BLOXIO RBAC & ACCOUNT GUARDS
========================================================= */

const {
  requireRole,
  admin,
  requireAdmin,
  requireVerifiedEmail,
  requireApprovedKyc,
  requireVerifiedAccount,
  requireKycAccount
} = require("./auth");

function requireActiveAccount(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: "AUTHENTICATION_REQUIRED"
    });
  }

  if (req.user.banned === true || req.user.frozen === true) {
    return res.status(403).json({
      success: false,
      error: "ACCOUNT_RESTRICTED"
    });
  }

  return next();
}

module.exports = {
  requireRole,
  admin,
  requireAdmin,
  requireVerifiedEmail,
  requireApprovedKyc,
  requireVerifiedAccount,
  requireKycAccount,
  requireActiveAccount
};
