
'use strict';

const crypto = require('node:crypto');

const DEFAULT_HASH = 'sha256';
const AES_ALGORITHM = 'aes-256-gcm';
const AES_KEY_LENGTH = 32;
const AES_IV_LENGTH = 12;
const AES_TAG_LENGTH = 16;
const MIN_PBKDF2_ITERATIONS = 600000;
const MAX_PBKDF2_ITERATIONS = 2000000;
const MAX_RANDOM_BYTES = 1024 * 1024;

class CryptoError extends Error {
  constructor(code, message, options = {}) {
    super(message, options);
    this.name = 'CryptoError';
    this.code = code;
  }
}

function assertBuffer(value, name) {
  if (!Buffer.isBuffer(value)) {
    throw new CryptoError('INVALID_INPUT', `${name} must be a Buffer`);
  }
}

function randomBytes(size = 32) {
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > MAX_RANDOM_BYTES
  ) {
    throw new CryptoError(
      'INVALID_SIZE',
      'Random byte size is outside the allowed range'
    );
  }

  return crypto.randomBytes(size);
}

function randomHex(size = 32) {
  return randomBytes(size).toString('hex');
}

function sha256(data, encoding = 'buffer') {
  const input = Buffer.isBuffer(data)
    ? data
    : typeof data === 'string'
      ? Buffer.from(data, 'utf8')
      : null;

  if (!input) {
    throw new CryptoError(
      'INVALID_INPUT',
      'SHA-256 input must be a string or Buffer'
    );
  }

  const digest = crypto.createHash(DEFAULT_HASH).update(input).digest();

  if (encoding !== 'hex' && encoding !== 'buffer') {
    throw new CryptoError('INVALID_ENCODING', 'Digest encoding must be buffer or hex');
  }
  return encoding === 'hex' ? digest.toString('hex') : digest;
}

function hmacSha256(key, data, encoding = 'buffer') {
  assertBuffer(key, 'key');

  const input = Buffer.isBuffer(data)
    ? data
    : typeof data === 'string'
      ? Buffer.from(data, 'utf8')
      : null;

  if (!input) {
    throw new CryptoError(
      'INVALID_INPUT',
      'HMAC data must be a string or Buffer'
    );
  }

  const digest = crypto
    .createHmac('sha256', key)
    .update(input)
    .digest();

  if (encoding !== 'hex' && encoding !== 'buffer') {
    throw new CryptoError('INVALID_ENCODING', 'Digest encoding must be buffer or hex');
  }
  return encoding === 'hex' ? digest.toString('hex') : digest;
}

function timingSafeEqual(a, b) {
  if (
    !Buffer.isBuffer(a) ||
    !Buffer.isBuffer(b) ||
    a.length !== b.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
}

function deriveKey(password, salt, options = {}) {
  const {
    iterations = MIN_PBKDF2_ITERATIONS,
    keyLength = AES_KEY_LENGTH,
    digest = 'sha256'
  } = options;

  if (digest !== 'sha256') {
    throw new CryptoError('INVALID_KDF', 'Only PBKDF2-SHA256 is supported');
  }

  if (typeof password !== 'string' || password.length === 0) {
    throw new CryptoError('INVALID_PASSWORD', 'Password is required');
  }

  assertBuffer(salt, 'salt');

  if (salt.length < 16) {
    throw new CryptoError(
      'INVALID_SALT',
      'Salt must contain at least 16 random bytes'
    );
  }

  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new CryptoError(
      'INVALID_ITERATIONS',
      `PBKDF2 iterations must be between ${MIN_PBKDF2_ITERATIONS} and ${MAX_PBKDF2_ITERATIONS}`
    );
  }

  if (
    !Number.isSafeInteger(keyLength) ||
    keyLength < 16 ||
    keyLength > 64
  ) {
    throw new CryptoError('INVALID_KEY_LENGTH', 'Invalid derived key length');
  }

  return new Promise((resolve, reject) => {
    crypto.pbkdf2(
      password,
      salt,
      iterations,
      keyLength,
      digest,
      (error, key) => {
        if (error) {
          reject(
            new CryptoError(
              'KEY_DERIVATION_FAILED',
              'Unable to derive encryption key',
              { cause: error }
            )
          );
          return;
        }

        resolve(key);
      }
    );
  });
}

async function encryptAesGcm(plaintext, password, options = {}) {
  if (
    !Buffer.isBuffer(plaintext) &&
    typeof plaintext !== 'string'
  ) {
    throw new CryptoError(
      'INVALID_INPUT',
      'Plaintext must be a string or Buffer'
    );
  }

  const iterations = options.iterations === undefined
    ? MIN_PBKDF2_ITERATIONS
    : options.iterations;
  // Validate before starting expensive key derivation.
  if (!Number.isSafeInteger(iterations) ||
      iterations < MIN_PBKDF2_ITERATIONS ||
      iterations > MAX_PBKDF2_ITERATIONS) {
    throw new CryptoError('INVALID_ITERATIONS', 'PBKDF2 iterations are outside the allowed range');
  }

  const salt = randomBytes(32);
  const iv = randomBytes(AES_IV_LENGTH);

  let key;

  try {
    key = await deriveKey(password, salt, {
      iterations,
      keyLength: AES_KEY_LENGTH,
      digest: 'sha256'
    });

    const cipher = crypto.createCipheriv(
      AES_ALGORITHM,
      key,
      iv,
      { authTagLength: AES_TAG_LENGTH }
    );

    if (options.aad !== undefined) {
      if (!Buffer.isBuffer(options.aad)) {
        throw new CryptoError(
          'INVALID_AAD',
          'AAD must be a Buffer'
        );
      }

      cipher.setAAD(options.aad);
    }

    const input = Buffer.isBuffer(plaintext)
      ? plaintext
      : Buffer.from(plaintext, 'utf8');

    const ciphertext = Buffer.concat([
      cipher.update(input),
      cipher.final()
    ]);

    return {
      version: 1,
      algorithm: AES_ALGORITHM,
      kdf: 'pbkdf2-sha256',
      iterations,
      salt: salt.toString('hex'),
      iv: iv.toString('hex'),
      tag: cipher.getAuthTag().toString('hex'),
      ciphertext: ciphertext.toString('hex')
    };
  } catch (error) {
    if (error instanceof CryptoError) throw error;

    throw new CryptoError(
      'ENCRYPTION_FAILED',
      'Encryption failed',
      { cause: error }
    );
  } finally {
    if (key) key.fill(0);
  }
}

async function decryptAesGcm(envelope, password, options = {}) {
  validateEnvelope(envelope);

  if (typeof password !== 'string' || password.length === 0) {
    throw new CryptoError('INVALID_PASSWORD', 'Password is required');
  }

  const salt = Buffer.from(envelope.salt, 'hex');
  const iv = Buffer.from(envelope.iv, 'hex');
  const tag = Buffer.from(envelope.tag, 'hex');
  const ciphertext = Buffer.from(envelope.ciphertext, 'hex');

  let key;

  try {
    key = await deriveKey(password, salt, {
      iterations: envelope.iterations,
      keyLength: AES_KEY_LENGTH,
      digest: 'sha256'
    });

    const decipher = crypto.createDecipheriv(
      AES_ALGORITHM,
      key,
      iv,
      { authTagLength: AES_TAG_LENGTH }
    );

    decipher.setAuthTag(tag);

    if (options.aad !== undefined) {
      if (!Buffer.isBuffer(options.aad)) {
        throw new CryptoError(
          'INVALID_AAD',
          'AAD must be a Buffer'
        );
      }

      decipher.setAAD(options.aad);
    }

    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final()
    ]);
  } catch (error) {
    throw new CryptoError(
      'DECRYPTION_FAILED',
      'Unable to decrypt data; password, authentication tag, or data may be invalid',
      { cause: error }
    );
  } finally {
    if (key) key.fill(0);
  }
}

function validateEnvelope(envelope) {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.version !== 1 ||
    envelope.algorithm !== AES_ALGORITHM ||
    envelope.kdf !== 'pbkdf2-sha256'
  ) {
    throw new CryptoError(
      'INVALID_ENVELOPE',
      'Unsupported encryption envelope'
    );
  }

  const isHex = (value) =>
    typeof value === 'string' &&
    value.length > 0 &&
    value.length % 2 === 0 &&
    /^[0-9a-f]+$/i.test(value);

  if (
    !isHex(envelope.salt) ||
    Buffer.from(envelope.salt, 'hex').length !== 32 ||
    !isHex(envelope.iv) ||
    Buffer.from(envelope.iv, 'hex').length !== AES_IV_LENGTH ||
    !isHex(envelope.tag) ||
    Buffer.from(envelope.tag, 'hex').length !== AES_TAG_LENGTH ||
    typeof envelope.ciphertext !== 'string' ||
    !/^(?:[0-9a-f]{2})*$/i.test(envelope.ciphertext) ||
    !Number.isSafeInteger(envelope.iterations) ||
    envelope.iterations < MIN_PBKDF2_ITERATIONS ||
    envelope.iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new CryptoError(
      'INVALID_ENVELOPE',
      'Malformed encryption envelope'
    );
  }
}

function zeroize(buffer) {
  if (Buffer.isBuffer(buffer)) {
    buffer.fill(0);
  }
}

module.exports = Object.freeze({
  CryptoError,
  randomBytes,
  randomHex,
  sha256,
  hmacSha256,
  timingSafeEqual,
  deriveKey,
  encryptAesGcm,
  decryptAesGcm,
  validateEnvelope,
  zeroize
});
