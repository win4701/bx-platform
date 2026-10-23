
'use strict';

const {
  randomBytes,
  pbkdf2,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} = require('node:crypto');

const { promisify } = require('node:util');
const { WalletError } = require('./utils/errors');

const pbkdf2Async = promisify(pbkdf2);

const KEYSTORE_VERSION = 1;
const KDF_ALGORITHM = 'pbkdf2-sha256';
const ENCRYPTION_ALGORITHM = 'aes-256-gcm';

const SALT_LENGTH = 32;
const IV_LENGTH = 12;
const KEY_LENGTH = 32;
const AUTH_TAG_LENGTH = 16;
const DEFAULT_ITERATIONS = 600_000;

const MIN_ITERATIONS = 600_000;
const MAX_ITERATIONS = 2_000_000;
const MAX_KEYSTORE_BYTES = 10 * 1024 * 1024;

function fail(code, message, options = {}) {
  throw new WalletError(code, message, options);
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    fail('INVALID_PASSWORD', 'Password must be a non-empty string.');
  }

  if (Buffer.byteLength(password, 'utf8') > 1024) {
    fail('INVALID_PASSWORD', 'Password exceeds the maximum supported length.');
  }

  return password;
}

function validateIterations(iterations) {
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_ITERATIONS ||
    iterations > MAX_ITERATIONS
  ) {
    fail(
      'INVALID_KDF_ITERATIONS',
      `Iterations must be between ${MIN_ITERATIONS} and ${MAX_ITERATIONS}.`
    );
  }

  return iterations;
}

function validatePayload(payload) {
  if (
    payload === null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    fail('INVALID_KEYSTORE_PAYLOAD', 'Keystore payload must be an object.');
  }

  let serialized;

  try {
    serialized = JSON.stringify(payload);
  } catch (error) {
    fail(
      'INVALID_KEYSTORE_PAYLOAD',
      'Keystore payload cannot be serialized.',
      { cause: error instanceof Error ? error : undefined }
    );
  }

  if (typeof serialized !== 'string') {
    fail('INVALID_KEYSTORE_PAYLOAD', 'Keystore payload is not serializable.');
  }

  const byteLength = Buffer.byteLength(serialized, 'utf8');

  if (byteLength === 0 || byteLength > MAX_KEYSTORE_BYTES) {
    fail(
      'INVALID_KEYSTORE_PAYLOAD',
      'Keystore payload is empty or exceeds the maximum size.'
    );
  }

  return Buffer.from(serialized, 'utf8');
}

function decodeBase64(value, expectedLength, fieldName) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) {
    fail('INVALID_KEYSTORE', `Invalid ${fieldName} encoding.`);
  }

  const buffer = Buffer.from(value, 'base64');

  if (buffer.toString('base64') !== value) {
    fail('INVALID_KEYSTORE', `Non-canonical ${fieldName} encoding.`);
  }

  if (expectedLength !== undefined && buffer.length !== expectedLength) {
    fail('INVALID_KEYSTORE', `Invalid ${fieldName} length.`);
  }

  return buffer;
}

function validateEnvelope(envelope) {
  if (
    envelope === null ||
    typeof envelope !== 'object' ||
    Array.isArray(envelope)
  ) {
    fail('INVALID_KEYSTORE', 'Keystore must be an object.');
  }

  if (envelope.version !== KEYSTORE_VERSION) {
    fail('UNSUPPORTED_KEYSTORE_VERSION', 'Unsupported keystore version.');
  }

  if (
    envelope.kdf !== KDF_ALGORITHM ||
    envelope.cipher !== ENCRYPTION_ALGORITHM
  ) {
    fail('UNSUPPORTED_KEYSTORE_ALGORITHM', 'Unsupported keystore algorithms.');
  }

  const iterations = validateIterations(envelope.iterations);

  const salt = decodeBase64(envelope.salt, SALT_LENGTH, 'salt');
  const iv = decodeBase64(envelope.iv, IV_LENGTH, 'IV');
  const authTag = decodeBase64(
    envelope.authTag,
    AUTH_TAG_LENGTH,
    'authentication tag'
  );
  const ciphertext = decodeBase64(
    envelope.ciphertext,
    undefined,
    'ciphertext'
  );

  if (ciphertext.length === 0 || ciphertext.length > MAX_KEYSTORE_BYTES) {
    fail('INVALID_KEYSTORE', 'Ciphertext has an invalid length.');
  }

  return {
    iterations,
    salt,
    iv,
    authTag,
    ciphertext,
  };
}

async function deriveEncryptionKey(password, salt, iterations) {
  return pbkdf2Async(
    Buffer.from(password, 'utf8'),
    salt,
    iterations,
    KEY_LENGTH,
    'sha256'
  );
}

function buildAAD(version, kdf, cipher, iterations) {
  // Authenticate the format metadata as part of the encrypted envelope.
  return Buffer.from(
    JSON.stringify({ version, kdf, cipher, iterations }),
    'utf8'
  );
}

class KeyStore {
  constructor({ iterations = DEFAULT_ITERATIONS } = {}) {
    this.iterations = validateIterations(iterations);
  }

  /**
   * Encrypts a JSON-compatible wallet payload.
   *
   * Example payload:
   * {
   *   address: '...',
   *   encryptedKeyMaterial: '...'
   * }
   *
   * Only pass secret material when it is necessary to persist it.
   *
   * @param {object} payload
   * @param {string} password
   * @returns {Promise<object>}
   */
  async encrypt(payload, password) {
    validatePassword(password);

    const plaintext = validatePayload(payload);
    const salt = randomBytes(SALT_LENGTH);
    const iv = randomBytes(IV_LENGTH);

    let key;

    try {
      key = await deriveEncryptionKey(
        password,
        salt,
        this.iterations
      );

      const aad = buildAAD(
        KEYSTORE_VERSION,
        KDF_ALGORITHM,
        ENCRYPTION_ALGORITHM,
        this.iterations
      );

      const cipher = createCipheriv(ENCRYPTION_ALGORITHM, key, iv, {
        authTagLength: AUTH_TAG_LENGTH,
      });

      cipher.setAAD(aad);

      const ciphertext = Buffer.concat([
        cipher.update(plaintext),
        cipher.final(),
      ]);

      const authTag = cipher.getAuthTag();

      return {
        version: KEYSTORE_VERSION,
        kdf: KDF_ALGORITHM,
        iterations: this.iterations,
        cipher: ENCRYPTION_ALGORITHM,
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
      };
    } catch (error) {
      if (error instanceof WalletError) throw error;

      throw new WalletError(
        'KEYSTORE_ENCRYPTION_FAILED',
        'Unable to encrypt keystore.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    } finally {
      plaintext.fill(0);
      salt.fill(0);
      iv.fill(0);

      if (key) key.fill(0);
    }
  }

  /**
   * Decrypts and parses a keystore envelope.
   *
   * @param {object} envelope
   * @param {string} password
   * @returns {Promise<object>}
   */
  async decrypt(envelope, password) {
    validatePassword(password);

    const validated = validateEnvelope(envelope);
    let key;
    let plaintext;

    try {
      key = await deriveEncryptionKey(
        password,
        validated.salt,
        validated.iterations
      );

      const aad = buildAAD(
        envelope.version,
        envelope.kdf,
        envelope.cipher,
        validated.iterations
      );

      const decipher = createDecipheriv(
        ENCRYPTION_ALGORITHM,
        key,
        validated.iv,
        { authTagLength: AUTH_TAG_LENGTH }
      );

      decipher.setAAD(aad);
      decipher.setAuthTag(validated.authTag);

      plaintext = Buffer.concat([
        decipher.update(validated.ciphertext),
        decipher.final(),
      ]);

      if (plaintext.length > MAX_KEYSTORE_BYTES) {
        fail('INVALID_KEYSTORE', 'Decrypted payload exceeds the maximum size.');
      }

      let payload;

      try {
        payload = JSON.parse(plaintext.toString('utf8'));
      } catch {
        fail(
          'INVALID_KEYSTORE_PAYLOAD',
          'Decrypted keystore payload is not valid JSON.'
        );
      }

      if (
        payload === null ||
        typeof payload !== 'object' ||
        Array.isArray(payload)
      ) {
        fail(
          'INVALID_KEYSTORE_PAYLOAD',
          'Decrypted keystore payload must be an object.'
        );
      }

      return payload;
    } catch (error) {
      // Do not distinguish a wrong password from modified ciphertext.
      if (
        error instanceof WalletError &&
        error.code === 'INVALID_PASSWORD'
      ) {
        throw error;
      }

      throw new WalletError(
        'KEYSTORE_DECRYPTION_FAILED',
        'Unable to decrypt keystore. Check the password and stored data.',
        {
          status: 400,
          cause: error instanceof Error ? error : undefined,
          expose: true,
        }
      );
    } finally {
      if (key) key.fill(0);
      if (plaintext) plaintext.fill(0);

      validated.salt.fill(0);
      validated.iv.fill(0);
      validated.authTag.fill(0);
      validated.ciphertext.fill(0);
    }
  }

  /**
   * Checks whether an envelope uses a supported keystore format.
   * This does not verify the password or decrypt the data.
   *
   * @param {object} envelope
   * @returns {boolean}
   */
  isValidEnvelope(envelope) {
    try {
      const validated = validateEnvelope(envelope);

      validated.salt.fill(0);
      validated.iv.fill(0);
      validated.authTag.fill(0);
      validated.ciphertext.fill(0);

      return true;
    } catch {
      return false;
    }
  }
}

module.exports = {
  KeyStore,
  validateEnvelope,
  DEFAULT_ITERATIONS,
};
