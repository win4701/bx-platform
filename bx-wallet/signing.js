
'use strict';

const { WalletError } = require('./utils/errors');

const MAX_MESSAGE_BYTES = 1024 * 1024;
const MAX_SIGNATURE_BYTES = 4096;
const MAX_PUBLIC_KEY_BYTES = 4096;

function fail(code, message, options = {}) {
  throw new WalletError(code, message, options);
}

function toBuffer(value, name, maxBytes) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    fail('INVALID_INPUT', `${name} must be a Buffer or Uint8Array.`);
  }

  const buffer = Buffer.from(value);

  if (buffer.length === 0 || buffer.length > maxBytes) {
    fail(
      'INVALID_LENGTH',
      `${name} must contain between 1 and ${maxBytes} bytes.`
    );
  }

  return buffer;
}

function validateKeyHandle(keyHandle) {
  if (
    keyHandle === null ||
    keyHandle === undefined ||
    (typeof keyHandle !== 'object' && typeof keyHandle !== 'string')
  ) {
    fail(
      'INVALID_KEY_HANDLE',
      'A valid private-key handle is required.'
    );
  }

  return keyHandle;
}

function validateProvider(provider) {
  if (!provider || typeof provider.sign !== 'function') {
    fail(
      'SIGNING_PROVIDER_REQUIRED',
      'A compatible signing provider is required.',
      { status: 500, expose: false }
    );
  }

  if (typeof provider.verify !== 'function') {
    fail(
      'SIGNING_PROVIDER_REQUIRED',
      'The signing provider must implement verify().',
      { status: 500, expose: false }
    );
  }

  return provider;
}

/**
 * Signing facade for a network-compatible cryptographic provider.
 *
 * Provider contract:
 *
 * sign({
 *   keyHandle,
 *   message: Buffer,
 *   algorithm?: string
 * }): Promise<Buffer|Uint8Array|string>
 *
 * verify({
 *   publicKey: Buffer,
 *   message: Buffer,
 *   signature: Buffer,
 *   algorithm?: string
 * }): Promise<boolean>
 *
 * The provider must implement the exact signing scheme required by BXS.
 * It should keep private key material inside a secure key-management layer.
 */
class Signing {
  constructor({ provider, algorithm } = {}) {
    this.provider = validateProvider(provider);

    if (
      algorithm !== undefined &&
      (typeof algorithm !== 'string' ||
        algorithm.trim().length === 0)
    ) {
      fail('INVALID_INPUT', 'Algorithm must be a non-empty string.');
    }

    this.algorithm = algorithm;
  }

  /**
   * Signs an exact byte sequence.
   *
   * No transaction serialization or hashing is performed here.
   * The caller must provide the exact bytes required by the protocol.
   *
   * @param {Buffer|Uint8Array} message
   * @param {object|string} keyHandle
   * @returns {Promise<{ signature: Buffer, algorithm?: string }>}
   */
  async signBytes(message, keyHandle) {
    const messageBytes = toBuffer(
      message,
      'Message',
      MAX_MESSAGE_BYTES
    );

    validateKeyHandle(keyHandle);

    let result;

    try {
      result = await this.provider.sign({
        keyHandle,
        message: messageBytes,
        ...(this.algorithm ? { algorithm: this.algorithm } : {}),
      });
    } catch (error) {
      throw new WalletError(
        'SIGNING_FAILED',
        'Unable to sign the supplied data.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    } finally {
      messageBytes.fill(0);
    }

    let signature;

    if (Buffer.isBuffer(result) || result instanceof Uint8Array) {
      signature = Buffer.from(result);
    } else if (typeof result === 'string') {
      // Hex signatures must be explicitly encoded as "hex:<value>".
      if (!result.startsWith('hex:')) {
        fail(
          'INVALID_SIGNATURE',
          'Provider must return bytes or an explicitly hex-encoded signature.',
          { status: 500, expose: false }
        );
      }

      const hex = result.slice(4);

      if (
        hex.length === 0 ||
        hex.length % 2 !== 0 ||
        !/^[0-9a-fA-F]+$/.test(hex)
      ) {
        fail(
          'INVALID_SIGNATURE',
          'Provider returned an invalid hexadecimal signature.',
          { status: 500, expose: false }
        );
      }

      signature = Buffer.from(hex, 'hex');
    } else {
      fail(
        'INVALID_SIGNATURE',
        'Provider returned an unsupported signature format.',
        { status: 500, expose: false }
      );
    }

    if (
      signature.length === 0 ||
      signature.length > MAX_SIGNATURE_BYTES
    ) {
      signature.fill(0);

      fail(
        'INVALID_SIGNATURE',
        'Provider returned a signature with an invalid length.',
        { status: 500, expose: false }
      );
    }

    return Object.freeze({
      signature,
      ...(this.algorithm ? { algorithm: this.algorithm } : {}),
    });
  }

  /**
   * Verifies a signature against the exact message bytes and public key.
   *
   * Returns false for a cryptographically invalid signature.
   * Provider failures are surfaced as errors instead of being treated
   * as a successful verification.
   *
   * @param {object} options
   * @param {Buffer|Uint8Array} options.message
   * @param {Buffer|Uint8Array} options.signature
   * @param {Buffer|Uint8Array} options.publicKey
   * @returns {Promise<boolean>}
   */
  async verifySignature({ message, signature, publicKey } = {}) {
    const messageBytes = toBuffer(
      message,
      'Message',
      MAX_MESSAGE_BYTES
    );

    const signatureBytes = toBuffer(
      signature,
      'Signature',
      MAX_SIGNATURE_BYTES
    );

    const publicKeyBytes = toBuffer(
      publicKey,
      'Public key',
      MAX_PUBLIC_KEY_BYTES
    );

    try {
      const result = await this.provider.verify({
        message: messageBytes,
        signature: signatureBytes,
        publicKey: publicKeyBytes,
        ...(this.algorithm ? { algorithm: this.algorithm } : {}),
      });

      if (typeof result !== 'boolean') {
        throw new Error('Provider returned a non-boolean verification result.');
      }

      return result;
    } catch (error) {
      throw new WalletError(
        'SIGNATURE_VERIFICATION_FAILED',
        'Unable to verify the signature.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    } finally {
      messageBytes.fill(0);
      signatureBytes.fill(0);
      publicKeyBytes.fill(0);
    }
  }
}

module.exports = {
  Signing,
  MAX_MESSAGE_BYTES,
  MAX_SIGNATURE_BYTES,
  MAX_PUBLIC_KEY_BYTES,
};
