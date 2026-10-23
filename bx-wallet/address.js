
'use strict';

const { WalletError } = require('./utils/errors');

const DEFAULT_MAX_ADDRESS_LENGTH = 256;

/**
 * Validates the basic representation of an address.
 * This does not prove that the address is valid on the BXS network.
 *
 * @param {unknown} address
 * @param {{ maxLength?: number }} options
 * @returns {string}
 */
function normalizeAddress(address, options = {}) {
  const maxLength = options.maxLength ?? DEFAULT_MAX_ADDRESS_LENGTH;

  if (typeof address !== 'string') {
    throw new WalletError(
      'INVALID_ADDRESS',
      'Address must be a string.'
    );
  }

  const normalized = address.trim();

  if (normalized.length === 0) {
    throw new WalletError(
      'INVALID_ADDRESS',
      'Address cannot be empty.'
    );
  }

  if (
    !Number.isSafeInteger(maxLength) ||
    maxLength < 1 ||
    normalized.length > maxLength
  ) {
    throw new WalletError(
      'INVALID_ADDRESS',
      'Address has an invalid length.'
    );
  }

  // Reject control characters and whitespace inside the address.
  if (/[\u0000-\u0020\u007F]/.test(normalized)) {
    throw new WalletError(
      'INVALID_ADDRESS',
      'Address contains whitespace or control characters.'
    );
  }

  return normalized;
}

/**
 * Validates an address using the official network-specific validator.
 *
 * The validator should verify the network's actual address format,
 * checksum, prefix, and any other required rules.
 *
 * @param {unknown} address
 * @param {(address: string) => boolean|Promise<boolean>} validator
 * @returns {Promise<string>}
 */
async function validateAddress(address, validator) {
  const normalized = normalizeAddress(address);

  if (typeof validator !== 'function') {
    throw new WalletError(
      'ADDRESS_VALIDATOR_REQUIRED',
      'A network-specific address validator is required.',
      { status: 500, expose: false }
    );
  }

  let valid;

  try {
    valid = await validator(normalized);
  } catch (error) {
    throw new WalletError(
      'ADDRESS_VALIDATION_FAILED',
      'Unable to validate the address.',
      {
        status: 500,
        cause: error instanceof Error ? error : undefined,
        expose: false,
      }
    );
  }

  if (valid !== true) {
    throw new WalletError(
      'INVALID_ADDRESS',
      'Address is not valid for the configured network.'
    );
  }

  return normalized;
}

/**
 * Compares two address strings.
 *
 * Address comparison is case-sensitive by default because the official
 * BXS address encoding rules must determine whether case is significant.
 *
 * @param {string} first
 * @param {string} second
 * @param {{ caseInsensitive?: boolean }} options
 * @returns {boolean}
 */
function addressesEqual(first, second, options = {}) {
  const a = normalizeAddress(first);
  const b = normalizeAddress(second);

  if (options.caseInsensitive === true) {
    return a.toLowerCase() === b.toLowerCase();
  }

  return a === b;
}

/**
 * Checks whether an address belongs to an allowed list.
 *
 * @param {string} address
 * @param {string[]} allowedAddresses
 * @param {{ caseInsensitive?: boolean }} options
 * @returns {boolean}
 */
function isAddressAllowed(address, allowedAddresses, options = {}) {
  const normalized = normalizeAddress(address);

  if (!Array.isArray(allowedAddresses)) {
    throw new WalletError(
      'INVALID_INPUT',
      'allowedAddresses must be an array.'
    );
  }

  return allowedAddresses.some((candidate) => {
    if (typeof candidate !== 'string') {
      return false;
    }

    try {
      return addressesEqual(normalized, candidate, options);
    } catch {
      return false;
    }
  });
}

module.exports = {
  normalizeAddress,
  validateAddress,
  addressesEqual,
  isAddressAllowed,
};
