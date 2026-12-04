
'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');

const { WalletError } = require('../utils/errors');

const pbkdf2Async = promisify(crypto.pbkdf2);

const CONFIG = Object.freeze({
  VERSION: 1,
  ALGORITHM: 'aes-256-gcm',
  KDF: 'pbkdf2-sha256',
  KEY_LENGTH: 32,
  SALT_LENGTH: 32,
  IV_LENGTH: 12,
  AUTH_TAG_LENGTH: 16,
  DEFAULT_ITERATIONS: 600000,
  MIN_ITERATIONS: 600000,
  MAX_ITERATIONS: 2000000,
  MAX_PLAINTEXT_SIZE: 10 * 1024 * 1024
});

class Encryption {
  /**
   * Derive a cryptographic key from a password.
   */
  static async deriveKey(password, salt, iterations = CONFIG.DEFAULT_ITERATIONS) {
    this._validatePassword(password);
    this._validateSalt(salt);
    this._validateIterations(iterations);

    try {
      return await pbkdf2Async(
        Buffer.from(password, 'utf8'),
        salt,
        iterations,
        CONFIG.KEY_LENGTH,
        'sha256'
      );
    } catch (error) {
      throw new WalletError(
        'KEY_DERIVATION_FAILED',
        'Could not derive the encryption key.',
        { cause: error }
      );
    }
  }

  /**
   * Encrypt a Buffer using AES-256-GCM.
   *
   * Returns a serializable encryption envelope.
   */
  static async encrypt(plaintext, password, options = {}) {
    this._validatePlaintext(plaintext);
    this._validatePassword(password);

    const iterations = options.iterations ?? CONFIG.DEFAULT_ITERATIONS;

    this._validateIterations(iterations);

    const salt = crypto.randomBytes(CONFIG.SALT_LENGTH);
    const iv = crypto.randomBytes(CONFIG.IV_LENGTH);

    let key;

    try {
      key = await this.deriveKey(password, salt, iterations);

      const cipher = crypto.createCipheriv(
        CONFIG.ALGORITHM,
        key,
        iv,
        { authTagLength: CONFIG.AUTH_TAG_LENGTH }
      );

      const metadata = {
        version: CONFIG.VERSION,
        algorithm: CONFIG.ALGORITHM,
        kdf: CONFIG.KDF,
        iterations
      };

      const aad = Buffer.from(
        JSON.stringify(metadata),
        'utf8'
      );

      cipher.setAAD(aad);

      const encrypted = Buffer.concat([
        cipher.update(plaintext),
        cipher.final()
      ]);

      const authTag = cipher.getAuthTag();

      return Object.freeze({
        ...metadata,
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        ciphertext: encrypted.toString('base64')
      });
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'ENCRYPTION_FAILED',
        'Could not encrypt the supplied data.',
        { cause: error }
      );
    } finally {
      this._zeroize(key);
    }
  }

  /**
   * Decrypt an encryption envelope.
   */
  static async decrypt(envelope, password) {
    this._validatePassword(password);
    this._validateEnvelope(envelope);

    const salt = this._decodeBase64(
      envelope.salt,
      CONFIG.SALT_LENGTH,
      'salt'
    );

    const iv = this._decodeBase64(
      envelope.iv,
      CONFIG.IV_LENGTH,
      'iv'
    );

    const authTag = this._decodeBase64(
      envelope.authTag,
      CONFIG.AUTH_TAG_LENGTH,
      'authentication tag'
    );

    const ciphertext = this._decodeBase64(
      envelope.ciphertext,
      undefined,
      'ciphertext'
    );

    if (ciphertext.length > CONFIG.MAX_PLAINTEXT_SIZE) {
      throw new WalletError(
        'DATA_TOO_LARGE',
        'Encrypted data exceeds the allowed size.'
      );
    }

    let key;

    try {
      key = await this.deriveKey(
        password,
        salt,
        envelope.iterations
      );

      const metadata = {
        version: envelope.version,
        algorithm: envelope.algorithm,
        kdf: envelope.kdf,
        iterations: envelope.iterations
      };

      const aad = Buffer.from(
        JSON.stringify(metadata),
        'utf8'
      );

      const decipher = crypto.createDecipheriv(
        CONFIG.ALGORITHM,
        key,
        iv,
        { authTagLength: CONFIG.AUTH_TAG_LENGTH }
      );

      decipher.setAAD(aad);
      decipher.setAuthTag(authTag);

      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final()
      ]);
    } catch {
      // Do not reveal whether the password or authentication tag failed.
      throw new WalletError(
        'DECRYPTION_FAILED',
        'Could not decrypt data. The password may be incorrect or the data may be corrupted.'
      );
    } finally {
      this._zeroize(key);
    }
  }

  /**
   * Encrypt a JavaScript object as JSON.
   */
  static async encryptObject(value, password, options = {}) {
    let plaintext;

    try {
      const serialized = JSON.stringify(value);
      if (typeof serialized !== 'string') {
        throw new WalletError(
          'INVALID_ENCRYPTED_OBJECT',
          'Value cannot be represented as JSON.'
        );
      }
      plaintext = Buffer.from(serialized, 'utf8');

      return await this.encrypt(plaintext, password, options);
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'OBJECT_ENCRYPTION_FAILED',
        'Could not serialize or encrypt the supplied object.',
        { cause: error }
      );
    } finally {
      this._zeroize(plaintext);
    }
  }

  /**
   * Decrypt an envelope and parse its JSON content.
   */
  static async decryptObject(envelope, password) {
    let plaintext;

    try {
      plaintext = await this.decrypt(envelope, password);

      return JSON.parse(plaintext.toString('utf8'));
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'INVALID_ENCRYPTED_OBJECT',
        'Decrypted data is not valid JSON.',
        { cause: error }
      );
    } finally {
      this._zeroize(plaintext);
    }
  }

  /**
   * Validate encryption envelope metadata and encoded fields.
   */
  static _validateEnvelope(envelope) {
    if (
      !envelope ||
      typeof envelope !== 'object' ||
      Array.isArray(envelope)
    ) {
      throw new WalletError(
        'INVALID_ENVELOPE',
        'Encryption envelope must be an object.'
      );
    }

    if (
      envelope.version !== CONFIG.VERSION ||
      envelope.algorithm !== CONFIG.ALGORITHM ||
      envelope.kdf !== CONFIG.KDF
    ) {
      throw new WalletError(
        'UNSUPPORTED_ENCRYPTION_FORMAT',
        'Unsupported encryption format.'
      );
    }

    this._validateIterations(envelope.iterations);

    const allowedFields = new Set([
      'version', 'algorithm', 'kdf', 'iterations',
      'salt', 'iv', 'authTag', 'ciphertext'
    ]);
    if (Object.keys(envelope).some((field) => !allowedFields.has(field))) {
      throw new WalletError(
        'INVALID_ENVELOPE',
        'Encryption envelope contains unsupported fields.'
      );
    }

    for (const field of ['salt', 'iv', 'authTag', 'ciphertext']) {
      if (
        typeof envelope[field] !== 'string' ||
        envelope[field].length === 0
      ) {
        throw new WalletError(
          'INVALID_ENVELOPE',
          `Invalid encrypted envelope field: ${field}.`
        );
      }
    }

    if (envelope.ciphertext.length > Math.ceil(
      CONFIG.MAX_PLAINTEXT_SIZE * 4 / 3
    ) + 4) {
      throw new WalletError(
        'DATA_TOO_LARGE',
        'Encrypted data exceeds the allowed size.'
      );
    }
  }

  /**
   * Decode strict Base64 input.
   */
  static _decodeBase64(value, expectedLength, fieldName) {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
    ) {
      throw new WalletError(
        'INVALID_BASE64',
        `Invalid Base64 value for ${fieldName}.`
      );
    }

    const decoded = Buffer.from(value, 'base64');

    if (decoded.toString('base64') !== value) {
      throw new WalletError(
        'INVALID_BASE64',
        `Non-canonical Base64 value for ${fieldName}.`
      );
    }

    if (expectedLength !== undefined && decoded.length !== expectedLength) {
      throw new WalletError(
        'INVALID_ENCRYPTION_FIELD',
        `Invalid length for ${fieldName}.`
      );
    }

    return decoded;
  }

  static _validatePassword(password) {
    if (
      typeof password !== 'string' ||
      password.length < 1 ||
      Buffer.byteLength(password, 'utf8') > 1024
    ) {
      throw new WalletError(
        'INVALID_PASSWORD',
        'Password must be a non-empty string of at most 1024 bytes.'
      );
    }
  }

  static _validateSalt(salt) {
    if (
      !Buffer.isBuffer(salt) ||
      salt.length !== CONFIG.SALT_LENGTH
    ) {
      throw new WalletError(
        'INVALID_SALT',
        'Salt must be a 32-byte Buffer.'
      );
    }
  }

  static _validateIterations(iterations) {
    if (
      !Number.isSafeInteger(iterations) ||
      iterations < CONFIG.MIN_ITERATIONS ||
      iterations > CONFIG.MAX_ITERATIONS
    ) {
      throw new WalletError(
        'INVALID_KDF_ITERATIONS',
        `PBKDF2 iterations must be between ${CONFIG.MIN_ITERATIONS} and ${CONFIG.MAX_ITERATIONS}.`
      );
    }
  }

  static _validatePlaintext(plaintext) {
    if (
      !Buffer.isBuffer(plaintext) ||
      plaintext.length === 0 ||
      plaintext.length > CONFIG.MAX_PLAINTEXT_SIZE
    ) {
      throw new WalletError(
        'INVALID_PLAINTEXT',
        'Plaintext must be a non-empty Buffer no larger than 10 MB.'
      );
    }
  }

  static _zeroize(buffer) {
    if (Buffer.isBuffer(buffer)) {
      buffer.fill(0);
    }
  }
}

module.exports = {
  Encryption,
  ENCRYPTION_CONFIG: CONFIG
};
