
'use strict';

const { WalletError } = require('./errors');

const DEFAULTS = Object.freeze({
  MIN_STRING_LENGTH: 1,
  MAX_STRING_LENGTH: 4096,
  MAX_AMOUNT_LENGTH: 78,
  MAX_INTEGER_DIGITS: 78
});

function fail(code, message, details) {
  throw new WalletError(code, message, {
    status: 400,
    ...(details ? { cause: details } : {})
  });
}

function requireString(value, name, options = {}) {
  const {
    minLength = DEFAULTS.MIN_STRING_LENGTH,
    maxLength = DEFAULTS.MAX_STRING_LENGTH,
    trim = true,
    allowEmpty = false
  } = options;

  if (typeof value !== 'string') {
    fail('INVALID_INPUT', `${name} must be a string`);
  }

  const result = trim ? value.trim() : value;

  if (
    !Number.isSafeInteger(minLength) ||
    !Number.isSafeInteger(maxLength) ||
    minLength < 0 ||
    maxLength < minLength
  ) {
    fail('INVALID_VALIDATION_OPTIONS', 'Invalid string length limits');
  }

  if (!allowEmpty && result.length === 0) {
    fail('EMPTY_INPUT', `${name} cannot be empty`);
  }

  if (result.length < minLength) {
    fail('INPUT_TOO_SHORT', `${name} is too short`);
  }

  if (result.length > maxLength) {
    fail('INPUT_TOO_LONG', `${name} exceeds the maximum length`);
  }

  return result;
}

function requireBoolean(value, name) {
  if (typeof value !== 'boolean') {
    fail('INVALID_BOOLEAN', `${name} must be a boolean`);
  }

  return value;
}

function requireObject(value, name, options = {}) {
  const { allowArray = false, allowNull = false } = options;

  if (value === null && allowNull) {
    return value;
  }

  if (
    typeof value !== 'object' ||
    value === null ||
    (!allowArray && Array.isArray(value))
  ) {
    fail('INVALID_OBJECT', `${name} must be an object`);
  }

  return value;
}

function requireArray(value, name, options = {}) {
  const { minLength = 0, maxLength = 1000 } = options;

  if (!Number.isSafeInteger(minLength) || !Number.isSafeInteger(maxLength) ||
      minLength < 0 || maxLength < minLength) {
    fail('INVALID_VALIDATION_OPTIONS', 'Invalid array length limits');
  }

  if (!Array.isArray(value)) {
    fail('INVALID_ARRAY', `${name} must be an array`);
  }

  if (value.length < minLength || value.length > maxLength) {
    fail('INVALID_ARRAY_LENGTH', `${name} has an invalid number of items`);
  }

  return value;
}

function requireInteger(value, name, options = {}) {
  const {
    min = Number.MIN_SAFE_INTEGER,
    max = Number.MAX_SAFE_INTEGER
  } = options;

  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    fail('INVALID_INTEGER', `${name} must be a valid integer in range`);
  }

  return value;
}

function requireNumber(value, name, options = {}) {
  const {
    min = -Number.MAX_VALUE,
    max = Number.MAX_VALUE
  } = options;

  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    fail('INVALID_NUMBER', `${name} must be a finite number in range`);
  }

  return value;
}

/**
 * Validates hexadecimal input.
 * Returns lowercase hex without a 0x prefix.
 */
function requireHex(value, name, options = {}) {
  const {
    bytes,
    minBytes = 1,
    maxBytes = 1024 * 1024,
    allowPrefix = false
  } = options;

  let hex = requireString(value, name, {
    minLength: 1,
    maxLength: maxBytes * 2 + (allowPrefix ? 2 : 0)
  });

  if (allowPrefix && /^0x/i.test(hex)) {
    hex = hex.slice(2);
  }

  if (!/^(?:[0-9a-fA-F]{2})+$/.test(hex)) {
    fail('INVALID_HEX', `${name} must contain valid hexadecimal bytes`);
  }

  const actualBytes = hex.length / 2;

  if (bytes !== undefined && actualBytes !== bytes) {
    fail('INVALID_HEX_LENGTH', `${name} must be exactly ${bytes} bytes`);
  }

  if (actualBytes < minBytes || actualBytes > maxBytes) {
    fail('INVALID_HEX_LENGTH', `${name} has an invalid byte length`);
  }

  return hex.toLowerCase();
}

/**
 * Validates a decimal integer represented as a string or bigint.
 * No floating-point conversion is performed.
 */
function requireUnsignedIntegerString(value, name, options = {}) {
  const {
    allowZero = true,
    maxDigits = DEFAULTS.MAX_INTEGER_DIGITS
  } = options;

  let result;

  if (typeof value === 'bigint') {
    result = value.toString(10);
  } else if (typeof value === 'string') {
    result = value.trim();
  } else {
    fail(
      'INVALID_INTEGER_STRING',
      `${name} must be a decimal string or bigint`
    );
  }

  if (!/^(0|[1-9][0-9]*)$/.test(result)) {
    fail(
      'INVALID_INTEGER_STRING',
      `${name} must be an unsigned decimal integer without leading zeros`
    );
  }

  if (!Number.isSafeInteger(maxDigits) || maxDigits < 1 || maxDigits > 4096) {
    fail('INVALID_VALIDATION_OPTIONS', 'maxDigits must be an integer between 1 and 4096');
  }

  if (result.length > maxDigits) {
    fail('INTEGER_TOO_LARGE', `${name} exceeds the maximum digit count`);
  }

  if (!allowZero && result === '0') {
    fail('ZERO_NOT_ALLOWED', `${name} must be greater than zero`);
  }

  return result;
}

/**
 * Validates an amount expressed in the smallest asset unit.
 * Avoids floating-point arithmetic for financial values.
 */
function requireAmount(value, name = 'amount', options = {}) {
  return requireUnsignedIntegerString(value, name, {
    allowZero: options.allowZero ?? false,
    maxDigits: options.maxDigits ?? DEFAULTS.MAX_AMOUNT_LENGTH
  });
}

/**
 * Converts a human-readable decimal amount into integer base units.
 * Example: parseUnits("1.25", 6) => "1250000"
 */
function parseUnits(value, decimals, options = {}) {
  const {
    allowZero = false,
    maxDigits = DEFAULTS.MAX_AMOUNT_LENGTH
  } = options;

  if (typeof allowZero !== 'boolean') {
    fail('INVALID_VALIDATION_OPTIONS', 'allowZero must be a boolean');
  }
  if (!Number.isSafeInteger(maxDigits) || maxDigits < 1 || maxDigits > 4096) {
    fail('INVALID_VALIDATION_OPTIONS', 'maxDigits must be an integer between 1 and 4096');
  }

  requireInteger(decimals, 'decimals', { min: 0, max: 36 });

  const amount = requireString(value, 'amount', {
    minLength: 1,
    maxLength: maxDigits + decimals + 2
  });

  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(amount);

  if (!match) {
    fail(
      'INVALID_AMOUNT_FORMAT',
      'Amount must be a non-negative decimal without exponent notation'
    );
  }

  const whole = match[1];
  const fraction = match[2] || '';

  if (fraction.length > decimals) {
    fail(
      'TOO_MANY_DECIMALS',
      `Amount supports at most ${decimals} decimal places`
    );
  }

  const combined = (
    whole + fraction.padEnd(decimals, '0')
  ).replace(/^0+(?=[0-9])/, '');

  const normalized = combined || '0';

  if (normalized.length > maxDigits) {
    fail('AMOUNT_TOO_LARGE', 'Amount exceeds the maximum supported size');
  }

  return requireAmount(normalized, 'amount', {
    allowZero,
    maxDigits
  });
}

/**
 * Formats integer base units into a decimal string.
 * Does not use JavaScript floating-point arithmetic.
 */
function formatUnits(value, decimals) {
  const integer = requireUnsignedIntegerString(value, 'value', {
    allowZero: true
  });

  requireInteger(decimals, 'decimals', { min: 0, max: 36 });

  if (decimals === 0) {
    return integer;
  }

  const padded = integer.padStart(decimals + 1, '0');
  const whole = padded.slice(0, -decimals);
  const fraction = padded.slice(-decimals).replace(/0+$/, '');

  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Generic syntactic address validation.
 * Supply the actual BXS address validator for network-specific checks.
 */
function requireAddress(value, validator, name = 'address') {
  const address = requireString(value, name, {
    minLength: 1,
    maxLength: 256
  });

  if (typeof validator !== 'function') {
    fail(
      'ADDRESS_VALIDATOR_REQUIRED',
      'A network-specific address validator must be provided'
    );
  }

  let valid = false;

  try {
    valid = validator(address) === true;
  } catch {
    valid = false;
  }

  if (!valid) {
    fail('INVALID_ADDRESS', `${name} is not valid for the configured network`);
  }

  return address;
}

function requirePassword(value, options = {}) {
  const {
    minLength = 12,
    maxLength = 1024
  } = options;

  if (typeof value !== 'string') {
    fail('INVALID_PASSWORD', 'Password must be a string');
  }

  if (value.length < minLength || value.length > maxLength) {
    fail('INVALID_PASSWORD_LENGTH', 'Password length is outside the allowed range');
  }

  if (value.includes('\0')) {
    fail('INVALID_PASSWORD', 'Password contains an invalid character');
  }

  return value;
}

function requireMnemonic(value, mnemonicEngine) {
  const phrase = requireString(value, 'mnemonic', {
    minLength: 1,
    maxLength: 2048
  });

  if (
    !mnemonicEngine ||
    typeof mnemonicEngine.validate !== 'function'
  ) {
    fail(
      'MNEMONIC_VALIDATOR_REQUIRED',
      'A mnemonic validation engine must be provided'
    );
  }

  if (!mnemonicEngine.validate(phrase)) {
    fail('INVALID_MNEMONIC', 'Recovery phrase is invalid');
  }

  return phrase;
}

function requireEnum(value, allowedValues, name) {
  if (!Array.isArray(allowedValues) || allowedValues.length === 0) {
    fail('INVALID_VALIDATION_OPTIONS', 'Allowed values must be a non-empty array');
  }

  if (!allowedValues.includes(value)) {
    fail('INVALID_ENUM_VALUE', `${name} has an unsupported value`);
  }

  return value;
}

function rejectUnknownFields(value, allowedFields, name = 'object') {
  requireObject(value, name);

  if (!Array.isArray(allowedFields)) {
    fail('INVALID_VALIDATION_OPTIONS', 'allowedFields must be an array');
  }

  if (allowedFields.some((field) => typeof field !== 'string' || field.length === 0)) {
    fail('INVALID_VALIDATION_OPTIONS', 'allowedFields must contain non-empty strings');
  }

  const allowed = new Set(allowedFields);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));

  if (unknown.length > 0) {
    fail(
      'UNKNOWN_FIELDS',
      `${name} contains unsupported fields: ${unknown.join(', ')}`
    );
  }

  return value;
}

module.exports = Object.freeze({
  DEFAULTS,
  requireString,
  requireBoolean,
  requireObject,
  requireArray,
  requireInteger,
  requireNumber,
  requireHex,
  requireUnsignedIntegerString,
  requireAmount,
  parseUnits,
  formatUnits,
  requireAddress,
  requirePassword,
  requireMnemonic,
  requireEnum,
  rejectUnknownFields
});
