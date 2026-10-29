
'use strict';

/**
 * BXS Network — Treasury Validators
 * File: bx-treasury/validators.js
 * Version: 3.0.0
 *
 * Centralized validation for treasury operations.
 *
 * Amounts must be integer strings or BigInt values.
 * No financial operation is executed by this module.
 */

const VERSION = '3.0.0';

const DEFAULTS = Object.freeze({
  currency: 'BXS',
  maxIdentifierLength: 128,
  maxAddressLength: 256,
  maxMetadataBytes: 16384,
  maxSigners: 100,
  maxApprovals: 100
});

class TreasuryValidationError extends TypeError {
  constructor(message, options = {}) {
    super(message);

    this.name = 'TreasuryValidationError';
    this.code = options.code || 'VALIDATION_ERROR';
    this.field = options.field || null;
    this.details = options.details || null;
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      field: this.field,
      details: this.details
    };
  }
}

function fail(message, code, field, details = null) {
  throw new TreasuryValidationError(message, {
    code,
    field,
    details
  });
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function validateAmount(value, options = {}) {
  const field = options.field || 'amount';

  if (
    typeof value !== 'string' &&
    typeof value !== 'bigint'
  ) {
    fail(
      `${field} must be a string or BigInt.`,
      'INVALID_AMOUNT_TYPE',
      field
    );
  }

  const text = String(value);

  if (!/^(0|[1-9]\d*)$/.test(text)) {
    fail(
      `${field} must be a non-negative integer without leading zeros.`,
      'INVALID_AMOUNT_FORMAT',
      field
    );
  }

  const amount = BigInt(text);

  if (options.allowZero !== true && amount === 0n) {
    fail(
      `${field} must be greater than zero.`,
      'AMOUNT_MUST_BE_POSITIVE',
      field
    );
  }

  if (options.min !== undefined) {
    const minimum = BigInt(options.min);

    if (amount < minimum) {
      fail(
        `${field} is below the minimum allowed amount.`,
        'AMOUNT_TOO_LOW',
        field,
        { minimum: minimum.toString() }
      );
    }
  }

  if (options.max !== undefined) {
    const maximum = BigInt(options.max);

    if (amount > maximum) {
      fail(
        `${field} exceeds the maximum allowed amount.`,
        'AMOUNT_TOO_HIGH',
        field,
        { maximum: maximum.toString() }
      );
    }
  }

  return amount.toString();
}

function validateIdentifier(value, options = {}) {
  const field = options.field || 'id';
  const maxLength = options.maxLength ||
    DEFAULTS.maxIdentifierLength;

  if (typeof value !== 'string') {
    fail(
      `${field} must be a string.`,
      'INVALID_IDENTIFIER',
      field
    );
  }

  const identifier = value.trim();

  if (
    !identifier ||
    identifier.length > maxLength ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(identifier)
  ) {
    fail(
      `${field} has an invalid format.`,
      'INVALID_IDENTIFIER',
      field
    );
  }

  return identifier;
}

/**
 * Generic address validation.
 *
 * This only checks basic structure. It does not prove that
 * an address belongs to a particular blockchain or network.
 *
 * Use a network-specific address validator before transfers.
 */
function validateAddress(value, options = {}) {
  const field = options.field || 'address';
  const maxLength = options.maxLength ||
    DEFAULTS.maxAddressLength;

  if (typeof value !== 'string') {
    fail(
      `${field} must be a string.`,
      'INVALID_ADDRESS',
      field
    );
  }

  const address = value.trim();

  if (
    address.length < 3 ||
    address.length > maxLength ||
    /\s/.test(address) ||
    /[\u0000-\u001F\u007F]/.test(address)
  ) {
    fail(
      `${field} has an invalid format.`,
      'INVALID_ADDRESS',
      field
    );
  }

  return address;
}

function validateCurrency(value, options = {}) {
  const field = options.field || 'currency';

  if (
    typeof value !== 'string' ||
    !/^[A-Z0-9]{2,12}$/.test(value)
  ) {
    fail(
      `${field} must be a valid currency code.`,
      'INVALID_CURRENCY',
      field
    );
  }

  if (
    options.allowed &&
    !options.allowed.includes(value)
  ) {
    fail(
      `${field} is not supported.`,
      'UNSUPPORTED_CURRENCY',
      field
    );
  }

  return value;
}

function validateEnum(value, allowed, options = {}) {
  const field = options.field || 'value';

  if (!Array.isArray(allowed) || allowed.length === 0) {
    throw new TypeError('Allowed values must be a non-empty array.');
  }

  if (!allowed.includes(value)) {
    fail(
      `${field} has an unsupported value.`,
      'INVALID_ENUM_VALUE',
      field,
      { allowed }
    );
  }

  return value;
}

function validateBoolean(value, options = {}) {
  const field = options.field || 'value';

  if (typeof value !== 'boolean') {
    fail(
      `${field} must be a boolean.`,
      'INVALID_BOOLEAN',
      field
    );
  }

  return value;
}

function validateDate(value, options = {}) {
  const field = options.field || 'date';

  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    fail(
      `${field} must be a valid date.`,
      'INVALID_DATE',
      field
    );
  }

  if (options.futureOnly && date.getTime() <= Date.now()) {
    fail(
      `${field} must be in the future.`,
      'DATE_NOT_IN_FUTURE',
      field
    );
  }

  return date.toISOString();
}

function validateMetadata(value, options = {}) {
  const field = options.field || 'metadata';
  const maxBytes = options.maxBytes ||
    DEFAULTS.maxMetadataBytes;

  if (!isPlainObject(value)) {
    fail(
      `${field} must be a plain object.`,
      'INVALID_METADATA',
      field
    );
  }

  let serialized;

  try {
    serialized = JSON.stringify(value);
  } catch {
    fail(
      `${field} cannot be serialized.`,
      'INVALID_METADATA',
      field
    );
  }

  if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
    fail(
      `${field} exceeds the maximum size.`,
      'METADATA_TOO_LARGE',
      field
    );
  }

  const forbiddenKeys = new Set([
    '__proto__',
    'prototype',
    'constructor'
  ]);

  function inspect(object, depth = 0) {
    if (depth > 10) {
      fail(
        `${field} nesting is too deep.`,
        'METADATA_TOO_DEEP',
        field
      );
    }

    if (Array.isArray(object)) {
      for (const item of object) {
        if (item && typeof item === 'object') {
          inspect(item, depth + 1);
        }
      }

      return;
    }

    if (!object || typeof object !== 'object') {
      return;
    }

    for (const key of Object.keys(object)) {
      if (forbiddenKeys.has(key)) {
        fail(
          `${field} contains a forbidden key.`,
          'FORBIDDEN_METADATA_KEY',
          field
        );
      }

      if (object[key] && typeof object[key] === 'object') {
        inspect(object[key], depth + 1);
      }
    }
  }

  inspect(value);

  return JSON.parse(serialized);
}

function validateWithdrawal(data, options = {}) {
  if (!isPlainObject(data)) {
    fail(
      'Withdrawal data must be an object.',
      'INVALID_WITHDRAWAL',
      'withdrawal'
    );
  }

  const result = {
    withdrawalId: validateIdentifier(data.withdrawalId, {
      field: 'withdrawalId'
    }),

    operationId: validateIdentifier(data.operationId, {
      field: 'operationId'
    }),

    amount: validateAmount(data.amount, {
      field: 'amount',
      min: options.minAmount,
      max: options.maxAmount
    }),

    destination: validateAddress(data.destination, {
      field: 'destination'
    }),

    currency: validateCurrency(
      data.currency || DEFAULTS.currency
    )
  };

  if (data.metadata !== undefined) {
    result.metadata = validateMetadata(data.metadata);
  }

  return result;
}

function validateTransfer(data, options = {}) {
  if (!isPlainObject(data)) {
    fail(
      'Transfer data must be an object.',
      'INVALID_TRANSFER',
      'transfer'
    );
  }

  const from = validateIdentifier(data.from, {
    field: 'from'
  });

  const to = validateIdentifier(data.to, {
    field: 'to'
  });

  if (from === to) {
    fail(
      'Source and destination must be different.',
      'SAME_TRANSFER_ACCOUNT',
      'to'
    );
  }

  const result = {
    operationId: validateIdentifier(data.operationId, {
      field: 'operationId'
    }),

    from,
    to,

    amount: validateAmount(data.amount, {
      field: 'amount',
      min: options.minAmount,
      max: options.maxAmount
    }),

    currency: validateCurrency(
      data.currency || DEFAULTS.currency
    )
  };

  return result;
}

function validateMultisig(data, options = {}) {
  if (!isPlainObject(data)) {
    fail(
      'Multisig configuration must be an object.',
      'INVALID_MULTISIG',
      'multisig'
    );
  }

  if (!Array.isArray(data.signers)) {
    fail(
      'Multisig signers must be an array.',
      'INVALID_SIGNERS',
      'signers'
    );
  }

  const maxSigners = options.maxSigners ||
    DEFAULTS.maxSigners;

  if (
    data.signers.length < 1 ||
    data.signers.length > maxSigners
  ) {
    fail(
      'Invalid number of multisig signers.',
      'INVALID_SIGNER_COUNT',
      'signers'
    );
  }

  const signers = data.signers.map(signer =>
    validateIdentifier(signer, {
      field: 'signer'
    })
  );

  if (new Set(signers).size !== signers.length) {
    fail(
      'Duplicate multisig signers are not allowed.',
      'DUPLICATE_SIGNER',
      'signers'
    );
  }

  if (
    !Number.isSafeInteger(data.threshold) ||
    data.threshold < 1 ||
    data.threshold > signers.length
  ) {
    fail(
      'Multisig threshold must be between 1 and signer count.',
      'INVALID_MULTISIG_THRESHOLD',
      'threshold'
    );
  }

  return {
    signers,
    threshold: data.threshold
  };
}

function validateApproval(data, options = {}) {
  if (!isPlainObject(data)) {
    fail(
      'Approval data must be an object.',
      'INVALID_APPROVAL',
      'approval'
    );
  }

  const proposalId = validateIdentifier(data.proposalId, {
    field: 'proposalId'
  });

  const signer = validateIdentifier(data.signer, {
    field: 'signer'
  });

  if (
    !Array.isArray(options.allowedSigners) ||
    !options.allowedSigners.includes(signer)
  ) {
    fail(
      'Signer is not authorized for this proposal.',
      'UNAUTHORIZED_SIGNER',
      'signer'
    );
  }

  return {
    proposalId,
    signer
  };
}

function validateIdempotencyKey(value) {
  if (typeof value !== 'string') {
    fail(
      'Idempotency key must be a string.',
      'INVALID_IDEMPOTENCY_KEY',
      'idempotencyKey'
    );
  }

  const key = value.trim();

  if (
    key.length < 16 ||
    key.length > 128 ||
    !/^[a-zA-Z0-9._:-]+$/.test(key)
  ) {
    fail(
      'Idempotency key has an invalid format.',
      'INVALID_IDEMPOTENCY_KEY',
      'idempotencyKey'
    );
  }

  return key;
}

function validatePagination(options = {}) {
  const limit = options.limit === undefined
    ? 100
    : options.limit;

  const offset = options.offset === undefined
    ? 0
    : options.offset;

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 1000
  ) {
    fail(
      'Pagination limit must be between 1 and 1000.',
      'INVALID_LIMIT',
      'limit'
    );
  }

  if (
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    fail(
      'Pagination offset must be a non-negative integer.',
      'INVALID_OFFSET',
      'offset'
    );
  }

  return { limit, offset };
}

function validateDateRange(data = {}) {
  const from = validateDate(data.from, {
    field: 'from'
  });

  const to = validateDate(data.to, {
    field: 'to'
  });

  if (new Date(from) > new Date(to)) {
    fail(
      'Start date must be before end date.',
      'INVALID_DATE_RANGE',
      'dateRange'
    );
  }

  return { from, to };
}

module.exports = {
  VERSION,
  DEFAULTS,

  TreasuryValidationError,

  validateAmount,
  validateIdentifier,
  validateAddress,
  validateCurrency,
  validateEnum,
  validateBoolean,
  validateDate,
  validateMetadata,

  validateWithdrawal,
  validateTransfer,
  validateMultisig,
  validateApproval,
  validateIdempotencyKey,

  validatePagination,
  validateDateRange
};
