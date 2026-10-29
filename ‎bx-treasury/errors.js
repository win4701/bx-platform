
'use strict';

/**
 * BXS Network — Treasury Errors
 * File: bx-treasury/errors.js
 * Version: 3.0.0
 *
 * Centralized error definitions for the treasury module.
 */

const ERROR_CODES = Object.freeze({
  TREASURY_NOT_INITIALIZED: 'TREASURY_NOT_INITIALIZED',
  TREASURY_NOT_RUNNING: 'TREASURY_NOT_RUNNING',
  TREASURY_LOCKED: 'TREASURY_LOCKED',

  INVALID_CONFIGURATION: 'INVALID_CONFIGURATION',
  INVALID_AMOUNT: 'INVALID_AMOUNT',
  AMOUNT_TOO_LOW: 'AMOUNT_TOO_LOW',
  AMOUNT_TOO_HIGH: 'AMOUNT_TOO_HIGH',

  VAULT_NOT_FOUND: 'VAULT_NOT_FOUND',
  VAULT_ALREADY_EXISTS: 'VAULT_ALREADY_EXISTS',
  VAULT_FROZEN: 'VAULT_FROZEN',
  VAULT_LIMIT_EXCEEDED: 'VAULT_LIMIT_EXCEEDED',

  RESERVE_NOT_FOUND: 'RESERVE_NOT_FOUND',
  RESERVE_LOCKED: 'RESERVE_LOCKED',
  INSUFFICIENT_RESERVE: 'INSUFFICIENT_RESERVE',

  INSUFFICIENT_BALANCE: 'INSUFFICIENT_BALANCE',
  TRANSACTION_NOT_FOUND: 'TRANSACTION_NOT_FOUND',
  TRANSACTION_ALREADY_EXISTS: 'TRANSACTION_ALREADY_EXISTS',
  TRANSACTION_EXPIRED: 'TRANSACTION_EXPIRED',
  TRANSACTION_ALREADY_EXECUTED: 'TRANSACTION_ALREADY_EXECUTED',
  TRANSACTION_REJECTED: 'TRANSACTION_REJECTED',
  TRANSACTION_CANCELLED: 'TRANSACTION_CANCELLED',

  WITHDRAWALS_DISABLED: 'WITHDRAWALS_DISABLED',
  WITHDRAWAL_NOT_FOUND: 'WITHDRAWAL_NOT_FOUND',
  WITHDRAWAL_LIMIT_EXCEEDED: 'WITHDRAWAL_LIMIT_EXCEEDED',
  WITHDRAWAL_NOT_APPROVED: 'WITHDRAWAL_NOT_APPROVED',

  MULTISIG_NOT_CONFIGURED: 'MULTISIG_NOT_CONFIGURED',
  INVALID_SIGNER: 'INVALID_SIGNER',
  DUPLICATE_APPROVAL: 'DUPLICATE_APPROVAL',
  APPROVAL_THRESHOLD_NOT_MET: 'APPROVAL_THRESHOLD_NOT_MET',

  AUDIT_FAILURE: 'AUDIT_FAILURE',
  AUDIT_REQUIRED: 'AUDIT_REQUIRED',

  STORAGE_FAILURE: 'STORAGE_FAILURE',
  CONCURRENCY_CONFLICT: 'CONCURRENCY_CONFLICT',

  VALIDATION_ERROR: 'VALIDATION_ERROR',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  INTERNAL_ERROR: 'INTERNAL_ERROR'
});

const HTTP_STATUS = Object.freeze({
  [ERROR_CODES.TREASURY_NOT_INITIALIZED]: 503,
  [ERROR_CODES.TREASURY_NOT_RUNNING]: 503,
  [ERROR_CODES.TREASURY_LOCKED]: 423,

  [ERROR_CODES.INVALID_CONFIGURATION]: 500,
  [ERROR_CODES.INVALID_AMOUNT]: 400,
  [ERROR_CODES.AMOUNT_TOO_LOW]: 400,
  [ERROR_CODES.AMOUNT_TOO_HIGH]: 400,

  [ERROR_CODES.VAULT_NOT_FOUND]: 404,
  [ERROR_CODES.VAULT_ALREADY_EXISTS]: 409,
  [ERROR_CODES.VAULT_FROZEN]: 423,
  [ERROR_CODES.VAULT_LIMIT_EXCEEDED]: 409,

  [ERROR_CODES.RESERVE_NOT_FOUND]: 404,
  [ERROR_CODES.RESERVE_LOCKED]: 423,
  [ERROR_CODES.INSUFFICIENT_RESERVE]: 409,

  [ERROR_CODES.INSUFFICIENT_BALANCE]: 409,
  [ERROR_CODES.TRANSACTION_NOT_FOUND]: 404,
  [ERROR_CODES.TRANSACTION_ALREADY_EXISTS]: 409,
  [ERROR_CODES.TRANSACTION_EXPIRED]: 410,
  [ERROR_CODES.TRANSACTION_ALREADY_EXECUTED]: 409,
  [ERROR_CODES.TRANSACTION_REJECTED]: 409,
  [ERROR_CODES.TRANSACTION_CANCELLED]: 409,

  [ERROR_CODES.WITHDRAWALS_DISABLED]: 503,
  [ERROR_CODES.WITHDRAWAL_NOT_FOUND]: 404,
  [ERROR_CODES.WITHDRAWAL_LIMIT_EXCEEDED]: 409,
  [ERROR_CODES.WITHDRAWAL_NOT_APPROVED]: 403,

  [ERROR_CODES.MULTISIG_NOT_CONFIGURED]: 503,
  [ERROR_CODES.INVALID_SIGNER]: 403,
  [ERROR_CODES.DUPLICATE_APPROVAL]: 409,
  [ERROR_CODES.APPROVAL_THRESHOLD_NOT_MET]: 409,

  [ERROR_CODES.AUDIT_FAILURE]: 503,
  [ERROR_CODES.AUDIT_REQUIRED]: 503,

  [ERROR_CODES.STORAGE_FAILURE]: 503,
  [ERROR_CODES.CONCURRENCY_CONFLICT]: 409,

  [ERROR_CODES.VALIDATION_ERROR]: 400,
  [ERROR_CODES.PERMISSION_DENIED]: 403,
  [ERROR_CODES.INTERNAL_ERROR]: 500
});

class TreasuryError extends Error {
  constructor(message, options = {}) {
    super(message || 'Treasury operation failed.');

    this.name = this.constructor.name;
    this.code = options.code || ERROR_CODES.INTERNAL_ERROR;
    this.statusCode = options.statusCode ||
      HTTP_STATUS[this.code] ||
      500;

    this.details = options.details ?? null;
    this.retryable = options.retryable === true;
    this.timestamp = new Date().toISOString();

    if (options.cause) {
      this.cause = options.cause;
    }

    Error.captureStackTrace?.(this, this.constructor);
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      details: this.details,
      retryable: this.retryable,
      timestamp: this.timestamp
    };
  }
}

class TreasuryValidationError extends TreasuryError {
  constructor(message, details = null) {
    super(message, {
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      details
    });
  }
}

class TreasuryNotFoundError extends TreasuryError {
  constructor(resource = 'Resource', identifier = null) {
    super(`${resource} was not found.`, {
      code: ERROR_CODES.TRANSACTION_NOT_FOUND,
      statusCode: 404,
      details: identifier ? { identifier } : null
    });
  }
}

class TreasuryConflictError extends TreasuryError {
  constructor(message, code = ERROR_CODES.CONCURRENCY_CONFLICT) {
    super(message, {
      code,
      statusCode: HTTP_STATUS[code] || 409
    });
  }
}

class TreasurySecurityError extends TreasuryError {
  constructor(message, code = ERROR_CODES.PERMISSION_DENIED) {
    super(message, {
      code,
      statusCode: HTTP_STATUS[code] || 403
    });
  }
}

class TreasuryStorageError extends TreasuryError {
  constructor(message, cause = null) {
    super(message, {
      code: ERROR_CODES.STORAGE_FAILURE,
      statusCode: 503,
      retryable: true,
      cause
    });
  }
}

class TreasuryAuditError extends TreasuryError {
  constructor(message, cause = null) {
    super(message, {
      code: ERROR_CODES.AUDIT_FAILURE,
      statusCode: 503,
      retryable: false,
      cause
    });
  }
}

function createError(code, message, options = {}) {
  if (!Object.values(ERROR_CODES).includes(code)) {
    throw new TypeError(`Unknown treasury error code: ${code}`);
  }

  return new TreasuryError(message, {
    ...options,
    code,
    statusCode: options.statusCode || HTTP_STATUS[code]
  });
}

function isTreasuryError(error) {
  return error instanceof TreasuryError;
}

function serializeError(error, options = {}) {
  const includeDetails = options.includeDetails === true;
  const includeStack = options.includeStack === true;

  if (!isTreasuryError(error)) {
    return {
      name: 'Error',
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'An internal treasury error occurred.',
      statusCode: 500,
      ...(includeStack && error?.stack
        ? { stack: error.stack }
        : {})
    };
  }

  const result = error.toJSON();

  if (!includeDetails) {
    result.details = null;
  }

  if (includeStack && error.stack) {
    result.stack = error.stack;
  }

  return result;
}

module.exports = {
  VERSION: '3.0.0',

  ERROR_CODES,
  HTTP_STATUS,

  TreasuryError,
  TreasuryValidationError,
  TreasuryNotFoundError,
  TreasuryConflictError,
  TreasurySecurityError,
  TreasuryStorageError,
  TreasuryAuditError,

  createError,
  isTreasuryError,
  serializeError
};
