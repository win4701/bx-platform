
'use strict';

const { randomBytes } = require('node:crypto');
const {
  generateMnemonic: bip39GenerateMnemonic,
  validateMnemonic: bip39ValidateMnemonic,
  mnemonicToEntropy,
  entropyToMnemonic,
} = require('@scure/bip39');

const { wordlist: englishWordlist } = require('@scure/bip39/wordlists/english');
const { WalletError } = require('./utils/errors');

const DEFAULT_STRENGTH = 256;
const ALLOWED_STRENGTHS = new Set([128, 160, 192, 224, 256]);

function getWordlist(wordlist = englishWordlist) {
  if (
    !Array.isArray(wordlist) ||
    wordlist.length !== 2048 ||
    wordlist.some((word) => typeof word !== 'string' || word.length === 0)
  ) {
    throw new WalletError(
      'INVALID_WORDLIST',
      'A valid BIP-39 wordlist containing 2048 words is required.',
      { status: 500, expose: false }
    );
  }

  return wordlist;
}

function normalizeMnemonic(mnemonic) {
  if (typeof mnemonic !== 'string') {
    throw new WalletError(
      'INVALID_MNEMONIC',
      'Recovery phrase must be a string.'
    );
  }

  const normalized = mnemonic.normalize('NFKD').trim().replace(/\s+/gu, ' ');

  if (!normalized) {
    throw new WalletError(
      'INVALID_MNEMONIC',
      'Recovery phrase cannot be empty.'
    );
  }

  return normalized;
}

/**
 * Generates a BIP-39 recovery phrase using cryptographically secure
 * random entropy supplied by Node.js.
 *
 * @param {{ strength?: number, wordlist?: string[] }} options
 * @returns {string}
 */
function generateMnemonic(options = {}) {
  const {
    strength = DEFAULT_STRENGTH,
    wordlist = englishWordlist,
  } = options;

  if (!ALLOWED_STRENGTHS.has(strength)) {
    throw new WalletError(
      'INVALID_ENTROPY_STRENGTH',
      'Strength must be 128, 160, 192, 224, or 256 bits.'
    );
  }

  const words = getWordlist(wordlist);

  try {
    // Explicitly obtain entropy from Node's cryptographic RNG.
    const entropy = randomBytes(strength / 8);

    try {
      return entropyToMnemonic(entropy, words);
    } finally {
      entropy.fill(0);
    }
  } catch (error) {
    if (error instanceof WalletError) {
      throw error;
    }

    throw new WalletError(
      'MNEMONIC_GENERATION_FAILED',
      'Unable to generate a recovery phrase.',
      {
        status: 500,
        cause: error instanceof Error ? error : undefined,
        expose: false,
      }
    );
  }
}

/**
 * Validates a BIP-39 phrase, including its wordlist and checksum.
 *
 * @param {string} mnemonic
 * @param {{ wordlist?: string[] }} options
 * @returns {boolean}
 */
function validateMnemonic(mnemonic, options = {}) {
  const normalized = normalizeMnemonic(mnemonic);
  const words = getWordlist(options.wordlist ?? englishWordlist);

  try {
    return bip39ValidateMnemonic(normalized, words);
  } catch {
    return false;
  }
}

/**
 * Validates a phrase and returns its normalized representation.
 * Throws if the phrase is invalid.
 *
 * @param {string} mnemonic
 * @param {{ wordlist?: string[] }} options
 * @returns {string}
 */
function requireValidMnemonic(mnemonic, options = {}) {
  const normalized = normalizeMnemonic(mnemonic);

  if (!validateMnemonic(normalized, options)) {
    throw new WalletError(
      'INVALID_MNEMONIC',
      'Recovery phrase is invalid or has an incorrect checksum.'
    );
  }

  return normalized;
}

/**
 * Returns the entropy encoded by a valid BIP-39 phrase.
 *
 * The returned Buffer contains sensitive wallet material.
 * The caller must protect it and clear it when no longer needed.
 *
 * @param {string} mnemonic
 * @param {{ wordlist?: string[] }} options
 * @returns {Buffer}
 */
function getEntropy(mnemonic, options = {}) {
  const normalized = requireValidMnemonic(mnemonic, options);
  const words = getWordlist(options.wordlist ?? englishWordlist);

  try {
    return Buffer.from(mnemonicToEntropy(normalized, words));
  } catch (error) {
    throw new WalletError(
      'MNEMONIC_ENTROPY_FAILED',
      'Unable to decode recovery phrase entropy.',
      {
        status: 500,
        cause: error instanceof Error ? error : undefined,
        expose: false,
      }
    );
  }
}

module.exports = {
  generateMnemonic,
  validateMnemonic,
  requireValidMnemonic,
  getEntropy,
  normalizeMnemonic,
};
