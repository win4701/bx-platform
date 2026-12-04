
'use strict';

const DEFAULT_STATUS_BY_CODE = Object.freeze({
  INVALID_INPUT: 400,
  INVALID_TYPE: 400,
  INVALID_LENGTH: 400,
  INVALID_HEX: 400,
  INVALID_BASE64: 400,
  INVALID_BASE64URL: 400,
  INVALID_UTF8: 400,
  INVALID_INTEGER: 400,
  INTEGER_OVERFLOW: 400,
  INVALID_AMOUNT: 400,
  INVALID_ADDRESS: 400,
  INVALID_PASSWORD: 400,
  INVALID_MNEMONIC: 400,
  INVALID_ENUM: 400,
  UNKNOWN_FIELD: 400,

  UNAUTHORIZED: 401,
  INVALID_CREDENTIALS: 401,
  SESSION_EXPIRED: 401,

  FORBIDDEN: 403,

  NOT_FOUND: 404,
  ACCOUNT_NOT_FOUND: 404,
  TRANSACTION_NOT_FOUND: 404,

  CONFLICT: 409,
  ACCOUNT_EXISTS: 409,
  NONCE_CONFLICT: 409,

  RATE_LIMITED: 429,

  NETWORK_ERROR: 502,
  RPC_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,

  INTERNAL_ERROR: 500,
  CRYPTO_ERROR: 500,
  ENCRYPTION_ERROR: 500,
  DECRYPTION_ERROR: 500,
  SIGNING_ERROR: 500,
  STORAGE_ERROR: 500,
});

const SENSITIVE_KEY_PATTERN =
  /password|passphrase|mnemonic|seed|private.?key|secret|token|authorization|ciphertext|salt|iv|auth.?tag/i;

class WalletError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {{
   *   status?: number,
   *   cause?: Error,
   *   details?: object,
   *   expose?: boolean
   * }} options
   */
  constructor(code, message, options = {}) {
    if (typeof code !== 'string' || !/^[A-Z][A-Z0-9_]*$/.test(code)) {
      throw new TypeError('WalletError code must be an uppercase identifier.');
    }

    if (typeof message !== 'string' || message.trim().length === 0) {
      throw new TypeError('WalletError message must be a non-empty string.');
    }

    const status = options.status ?? DEFAULT_STATUS_BY_CODE[code] ?? 500;

    if (!Number.isInteger(status) || status < 400 || status > 599) {
      throw new TypeError('WalletError status must be an HTTP error status.');
    }

    super(message, options.cause ? { cause: options.cause } : undefined);

    this.name = 'WalletError';
    this.code = code;
    this.status = status;

    // Only explicitly public, non-sensitive details should be exposed.
    this.details = sanitizeDetails(options.details);

    // Internal errors should not reveal implementation details to clients.
    this.expose = options.expose ?? status < 500;

    Error.captureStackTrace?.(this, WalletError);
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.expose ? this.message : 'An internal error occurred.',
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

/**
 * Removes potentially sensitive fields from public error details.
 * Do not pass secrets in error messages in the first place.
 *
 * @param {unknown} value
 * @param {number} depth
 * @returns {object|undefined}
 */
function sanitizeDetails(value, depth = 0) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    depth > 3
  ) {
    return undefined;
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }

    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'boolean' ||
      (typeof item === 'number' && Number.isFinite(item))
    ) {
      result[key] = item;
      continue;
    }

    if (
      typeof item === 'object' &&
      !Array.isArray(item) &&
      depth < 3
    ) {
      const nested = sanitizeDetails(item, depth + 1);

      if (nested && Object.keys(nested).length > 0) {
        result[key] = nested;
      }
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Returns a safe JSON representation for application logs.
 * Avoid logging error.cause or raw stack traces in production by default.
 *
 * @param {unknown} error
 * @returns {{ name: string, code: string, message: string, status: number }}
 */
function serializeError(error) {
  if (error instanceof WalletError) {
    return {
      name: error.name,
      code: error.code,
      message: error.expose ? error.message : 'An internal error occurred.',
      status: error.status,
    };
  }

  return {
    name: 'Error',
    code: 'INTERNAL_ERROR',
    message: 'An internal error occurred.',
    status: 500,
  };
}

/**
 * Converts an unknown error into a WalletError.
 *
 * @param {unknown} error
 * @param {string} fallbackCode
 * @returns {WalletError}
 */
function normalizeError(error, fallbackCode = 'INTERNAL_ERROR') {
  if (error instanceof WalletError) {
    return error;
  }

  const cause =
    error instanceof Error
      ? error
      : new Error('An unknown non-Error value was thrown.');

  return new WalletError(
    fallbackCode,
    'An internal error occurred.',
    {
      status: DEFAULT_STATUS_BY_CODE[fallbackCode] ?? 500,
      cause,
      expose: false,
    }
  );
}

module.exports = {
  WalletError,
  DEFAULT_STATUS_BY_CODE,
  sanitizeDetails,
  serializeError,
  normalizeError,
};
