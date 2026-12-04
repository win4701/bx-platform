
'use strict';

const { WalletError } = require('./errors');

const HEX_REGEX = /^[0-9a-fA-F]*$/;
const BASE64_REGEX =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

function fail(code, message, cause) {
  throw new WalletError(code, message, {
    status: 400,
    ...(cause ? { cause } : {}),
  });
}

function requireString(value, name) {
  if (typeof value !== 'string') {
    fail('INVALID_INPUT', `${name} must be a string.`);
  }

  return value;
}

/**
 * Converts a hexadecimal string into a Buffer.
 *
 * @param {string} value
 * @param {{ allowEmpty?: boolean, expectedBytes?: number }} options
 * @returns {Buffer}
 */
function hexToBuffer(value, options = {}) {
  requireString(value, 'Hex value');

  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    fail('INVALID_INPUT', 'Hex options must be an object');
  }
  const { allowEmpty = false, expectedBytes } = options;

  if (typeof allowEmpty !== 'boolean') {
    fail('INVALID_INPUT', 'allowEmpty must be a boolean');
  }

  if (!allowEmpty && value.length === 0) {
    fail('INVALID_HEX', 'Hex value cannot be empty.');
  }

  if (value.length % 2 !== 0) {
    fail('INVALID_HEX', 'Hex value must contain an even number of characters.');
  }

  if (!HEX_REGEX.test(value)) {
    fail('INVALID_HEX', 'Hex value contains invalid characters.');
  }

  const buffer = Buffer.from(value, 'hex');

  if (
    expectedBytes !== undefined &&
    (!Number.isSafeInteger(expectedBytes) ||
      expectedBytes < 0 ||
      buffer.length !== expectedBytes)
  ) {
    fail(
      'INVALID_LENGTH',
      `Hex value must decode to exactly ${expectedBytes} bytes.`
    );
  }

  return buffer;
}

/**
 * Converts a Buffer or Uint8Array into a hexadecimal string.
 *
 * @param {Buffer|Uint8Array} value
 * @param {{ uppercase?: boolean }} options
 * @returns {string}
 */
function bufferToHex(value, options = {}) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    fail('INVALID_INPUT', 'Value must be a Buffer or Uint8Array.');
  }

  const result = Buffer.from(value).toString('hex');

  return options.uppercase ? result.toUpperCase() : result;
}

/**
 * Encodes UTF-8 text as hexadecimal.
 *
 * @param {string} value
 * @returns {string}
 */
function utf8ToHex(value) {
  requireString(value, 'Text');

  return Buffer.from(value, 'utf8').toString('hex');
}

/**
 * Decodes hexadecimal into UTF-8 text.
 * Rejects invalid UTF-8 instead of silently replacing invalid bytes.
 *
 * @param {string} value
 * @returns {string}
 */
function hexToUtf8(value) {
  const buffer = hexToBuffer(value, { allowEmpty: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });

  try {
    return decoder.decode(buffer);
  } catch (error) {
    fail('INVALID_UTF8', 'Hex value does not contain valid UTF-8 text.', error);
  }
}

/**
 * Encodes bytes or text as Base64.
 *
 * @param {Buffer|Uint8Array|string} value
 * @returns {string}
 */
function toBase64(value) {
  if (typeof value === 'string') {
    return Buffer.from(value, 'utf8').toString('base64');
  }

  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return Buffer.from(value).toString('base64');
  }

  fail('INVALID_INPUT', 'Value must be a string, Buffer, or Uint8Array.');
}

/**
 * Decodes canonical Base64 into a Buffer.
 *
 * @param {string} value
 * @param {{ allowEmpty?: boolean }} options
 * @returns {Buffer}
 */
function fromBase64(value, options = {}) {
  requireString(value, 'Base64 value');

  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    fail('INVALID_INPUT', 'Base64 options must be an object');
  }
  const { allowEmpty = false } = options;

  if (typeof allowEmpty !== 'boolean') {
    fail('INVALID_INPUT', 'allowEmpty must be a boolean');
  }

  if (!allowEmpty && value.length === 0) {
    fail('INVALID_BASE64', 'Base64 value cannot be empty.');
  }

  if (!BASE64_REGEX.test(value)) {
    fail('INVALID_BASE64', 'Base64 value has an invalid format.');
  }

  const buffer = Buffer.from(value, 'base64');

  // Ensure the input is canonical and was not permissively decoded.
  if (buffer.toString('base64') !== value) {
    fail('INVALID_BASE64', 'Base64 value is not canonical.');
  }

  return buffer;
}

/**
 * Encodes a string as UTF-8 bytes.
 *
 * @param {string} value
 * @returns {Buffer}
 */
function utf8ToBuffer(value) {
  requireString(value, 'Text');

  return Buffer.from(value, 'utf8');
}

/**
 * Decodes bytes as UTF-8, rejecting malformed sequences.
 *
 * @param {Buffer|Uint8Array} value
 * @returns {string}
 */
function bufferToUtf8(value) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    fail('INVALID_INPUT', 'Value must be a Buffer or Uint8Array.');
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(value);
  } catch (error) {
    fail('INVALID_UTF8', 'Bytes do not contain valid UTF-8 text.', error);
  }
}

/**
 * Encodes a value as URL-safe Base64 without padding.
 *
 * @param {Buffer|Uint8Array|string} value
 * @returns {string}
 */
function toBase64Url(value) {
  return toBase64(value)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Decodes URL-safe Base64 into a Buffer.
 *
 * @param {string} value
 * @param {{ allowEmpty?: boolean }} options
 * @returns {Buffer}
 */
function fromBase64Url(value, options = {}) {
  requireString(value, 'Base64URL value');

  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    fail('INVALID_INPUT', 'Base64URL options must be an object');
  }
  const { allowEmpty = false } = options;

  if (typeof allowEmpty !== 'boolean') {
    fail('INVALID_INPUT', 'allowEmpty must be a boolean');
  }

  if (!allowEmpty && value.length === 0) {
    fail('INVALID_BASE64URL', 'Base64URL value cannot be empty.');
  }

  if (!/^[A-Za-z0-9_-]*$/.test(value)) {
    fail('INVALID_BASE64URL', 'Base64URL value contains invalid characters.');
  }

  if (value.length % 4 === 1) {
    fail('INVALID_BASE64URL', 'Base64URL value has an invalid length.');
  }

  const standardBase64 = value
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const padded = standardBase64 + '='.repeat((4 - (standardBase64.length % 4)) % 4);
  const buffer = Buffer.from(padded, 'base64');

  if (toBase64Url(buffer) !== value) {
    fail('INVALID_BASE64URL', 'Base64URL value is not canonical.');
  }

  return buffer;
}

/**
 * Converts an unsigned integer to a fixed-width big-endian Buffer.
 *
 * This function is for encoding protocol fields, not private-key derivation.
 *
 * @param {bigint|number|string} value
 * @param {number} byteLength
 * @returns {Buffer}
 */
function unsignedIntegerToBuffer(value, byteLength) {
  if (!Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > 1024) {
    fail('INVALID_LENGTH', 'byteLength must be an integer between 1 and 1024.');
  }

  let integer;

  try {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) {
      fail('INVALID_INTEGER', 'Number input must be a safe integer.');
    }

    if (
      typeof value !== 'bigint' &&
      typeof value !== 'number' &&
      !(typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value))
    ) {
      fail('INVALID_INTEGER', 'Value must be an unsigned integer.');
    }

    integer = BigInt(value);
  } catch (error) {
    if (error instanceof WalletError) throw error;
    fail('INVALID_INTEGER', 'Value must be a valid unsigned integer.', error);
  }

  if (integer < 0n) {
    fail('INVALID_INTEGER', 'Value cannot be negative.');
  }

  const maxValue = 1n << BigInt(byteLength * 8);

  if (integer >= maxValue) {
    fail('INTEGER_OVERFLOW', `Value does not fit in ${byteLength} bytes.`);
  }

  const output = Buffer.alloc(byteLength);

  for (let i = byteLength - 1; i >= 0; i--) {
    output[i] = Number(integer & 0xffn);
    integer >>= 8n;
  }

  return output;
}

/**
 * Converts a fixed-width big-endian Buffer into a BigInt.
 *
 * @param {Buffer|Uint8Array} value
 * @returns {bigint}
 */
function bufferToUnsignedInteger(value) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    fail('INVALID_INPUT', 'Value must be a Buffer or Uint8Array.');
  }

  const buffer = Buffer.from(value);

  if (buffer.length === 0) {
    fail('INVALID_LENGTH', 'Integer buffer cannot be empty.');
  }

  let result = 0n;

  for (const byte of buffer) {
    result = (result << 8n) | BigInt(byte);
  }

  return result;
}

module.exports = {
  hexToBuffer,
  bufferToHex,
  utf8ToHex,
  hexToUtf8,
  toBase64,
  fromBase64,
  utf8ToBuffer,
  bufferToUtf8,
  toBase64Url,
  fromBase64Url,
  unsignedIntegerToBuffer,
  bufferToUnsignedInteger,
};
