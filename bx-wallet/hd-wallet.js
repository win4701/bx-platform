
'use strict';

const { WalletError } = require('./utils/errors');

const DEFAULT_ACCOUNT_INDEX = 0;
const DEFAULT_ADDRESS_INDEX = 0;
const MAX_DERIVATION_INDEX = 0x7fffffff;

/**
 * Validates a non-hardened derivation index.
 *
 * @param {number} value
 * @param {string} name
 * @returns {number}
 */
function validateIndex(value, name) {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_DERIVATION_INDEX
  ) {
    throw new WalletError(
      'INVALID_DERIVATION_INDEX',
      `${name} must be an integer between 0 and ${MAX_DERIVATION_INDEX}.`
    );
  }

  return value;
}

/**
 * Validates a derivation path string.
 *
 * This validates path syntax only. It does not establish that the path
 * is supported by the BXS network.
 *
 * @param {string} path
 * @returns {string}
 */
function validateDerivationPath(path) {
  if (typeof path !== 'string' || path.length === 0) {
    throw new WalletError(
      'INVALID_DERIVATION_PATH',
      'Derivation path must be a non-empty string.'
    );
  }

  const parts = path.split('/');

  if (parts[0] !== 'm') {
    throw new WalletError(
      'INVALID_DERIVATION_PATH',
      'Derivation path must start with "m".'
    );
  }

  if (parts.length < 2) {
    throw new WalletError(
      'INVALID_DERIVATION_PATH',
      'Derivation path must contain at least one index.'
    );
  }

  for (const part of parts.slice(1)) {
    const match = /^([0-9]+)(['hH]?)$/.exec(part);

    if (!match) {
      throw new WalletError(
        'INVALID_DERIVATION_PATH',
        'Derivation path contains an invalid component.'
      );
    }

    const index = Number(match[1]);

    if (
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index > MAX_DERIVATION_INDEX
    ) {
      throw new WalletError(
        'INVALID_DERIVATION_PATH',
        'Derivation path index is out of range.'
      );
    }
  }

  return path;
}

/**
 * HD wallet facade.
 *
 * Required engine interface:
 * {
 *   fromSeed(seedBuffer, options?): Promise<rootHandle> | rootHandle,
 *   derive(rootHandle, path): Promise<derivedKeyInfo> | derivedKeyInfo,
 *   destroy?(rootHandle): Promise<void> | void
 * }
 *
 * derivedKeyInfo should contain only:
 * {
 *   address: string,
 *   publicKey?: string,
 *   path?: string
 * }
 *
 * The engine must securely manage private key material and implement
 * the exact derivation scheme required by the target network.
 */
class HDWallet {
  /**
   * @param {{
   *   engine: {
   *     fromSeed: Function,
   *     derive: Function,
   *     destroy?: Function
   *   },
   *   network?: string
   * }} options
   */
  constructor({ engine, network } = {}) {
    if (
      !engine ||
      typeof engine.fromSeed !== 'function' ||
      typeof engine.derive !== 'function'
    ) {
      throw new WalletError(
        'HD_ENGINE_REQUIRED',
        'A compatible HD derivation engine is required.',
        { status: 500, expose: false }
      );
    }

    if (
      network !== undefined &&
      (typeof network !== 'string' || network.trim().length === 0)
    ) {
      throw new WalletError(
        'INVALID_INPUT',
        'Network must be a non-empty string.'
      );
    }

    this.engine = engine;
    this.network = network ?? 'bxs';
    this.rootHandle = null;
    this.destroyed = false;
  }

  /**
   * Initializes the HD wallet from seed bytes.
   *
   * The caller is responsible for obtaining seed bytes through a
   * verified mnemonic/seed implementation.
   *
   * @param {Buffer|Uint8Array} seed
   * @returns {Promise<void>}
   */
  async initialize(seed) {
    this._assertActive();

    if (this.rootHandle !== null) {
      throw new WalletError(
        'HD_WALLET_ALREADY_INITIALIZED',
        'HD wallet has already been initialized.',
        { status: 409 }
      );
    }

    if (
      (!Buffer.isBuffer(seed) && !(seed instanceof Uint8Array)) ||
      seed.byteLength === 0
    ) {
      throw new WalletError(
        'INVALID_SEED',
        'Seed must be a non-empty Buffer or Uint8Array.'
      );
    }

    let rootHandle;

    try {
      rootHandle = await this.engine.fromSeed(
        Buffer.from(seed),
        { network: this.network }
      );
    } catch (error) {
      throw new WalletError(
        'HD_INITIALIZATION_FAILED',
        'Unable to initialize HD wallet.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }

    if (rootHandle === undefined || rootHandle === null) {
      throw new WalletError(
        'HD_INITIALIZATION_FAILED',
        'The derivation engine returned an invalid root handle.',
        { status: 500, expose: false }
      );
    }

    this.rootHandle = rootHandle;
  }

  /**
   * Derives a key at an explicit path.
   *
   * @param {string} path
   * @returns {Promise<object>}
   */
  async derivePath(path) {
    this._assertInitialized();
    validateDerivationPath(path);

    let result;

    try {
      result = await this.engine.derive(this.rootHandle, path);
    } catch (error) {
      throw new WalletError(
        'HD_DERIVATION_FAILED',
        'Unable to derive the requested account.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }

    if (!result || typeof result !== 'object') {
      throw new WalletError(
        'HD_DERIVATION_FAILED',
        'The derivation engine returned an invalid result.',
        { status: 500, expose: false }
      );
    }

    if (
      typeof result.address !== 'string' ||
      result.address.trim().length === 0
    ) {
      throw new WalletError(
        'HD_DERIVATION_FAILED',
        'The derivation engine did not return a valid address.',
        { status: 500, expose: false }
      );
    }

    if (
      result.publicKey !== undefined &&
      typeof result.publicKey !== 'string'
    ) {
      throw new WalletError(
        'HD_DERIVATION_FAILED',
        'The derivation engine returned an invalid public key.',
        { status: 500, expose: false }
      );
    }

    // Never return private keys, seed material, or the internal root handle.
    return Object.freeze({
      address: result.address,
      ...(result.publicKey !== undefined
        ? { publicKey: result.publicKey }
        : {}),
      path,
      network: this.network,
    });
  }

  /**
   * Builds a path from explicitly supplied components.
   *
   * This is a generic path builder, not a claim that the resulting
   * path follows a BXS standard.
   *
   * @param {{
   *   purpose: number,
   *   coinType: number,
   *   account?: number,
   *   change?: number,
   *   addressIndex?: number
   * }} options
   * @returns {string}
   */
  buildPath({
    purpose,
    coinType,
    account = DEFAULT_ACCOUNT_INDEX,
    change = 0,
    addressIndex = DEFAULT_ADDRESS_INDEX,
  } = {}) {
    this._assertActive();

    validateIndex(purpose, 'purpose');
    validateIndex(coinType, 'coinType');
    validateIndex(account, 'account');
    validateIndex(change, 'change');
    validateIndex(addressIndex, 'addressIndex');

    if (change !== 0 && change !== 1) {
      throw new WalletError(
        'INVALID_DERIVATION_INDEX',
        'change must be 0 (external) or 1 (internal).'
      );
    }

    return `m/${purpose}'/${coinType}'/${account}'/${change}/${addressIndex}`;
  }

  /**
   * Derives an address using caller-supplied path components.
   *
   * @param {object} options
   * @returns {Promise<object>}
   */
  async deriveAddress(options = {}) {
    const path = this.buildPath(options);
    return this.derivePath(path);
  }

  /**
   * Destroys the engine's root handle, if supported.
   * Call this when the wallet is no longer needed.
   *
   * @returns {Promise<void>}
   */
  async destroy() {
    if (this.destroyed) {
      return;
    }

    const rootHandle = this.rootHandle;
    this.rootHandle = null;
    this.destroyed = true;

    if (rootHandle !== null && typeof this.engine.destroy === 'function') {
      try {
        await this.engine.destroy(rootHandle);
      } catch (error) {
        throw new WalletError(
          'HD_WALLET_DESTROY_FAILED',
          'Unable to securely destroy HD wallet state.',
          {
            status: 500,
            cause: error instanceof Error ? error : undefined,
            expose: false,
          }
        );
      }
    }
  }

  _assertActive() {
    if (this.destroyed) {
      throw new WalletError(
        'HD_WALLET_DESTROYED',
        'HD wallet has already been destroyed.',
        { status: 409 }
      );
    }
  }

  _assertInitialized() {
    this._assertActive();

    if (this.rootHandle === null) {
      throw new WalletError(
        'HD_WALLET_NOT_INITIALIZED',
        'Initialize the HD wallet before deriving keys.',
        { status: 409 }
      );
    }
  }
}

module.exports = {
  HDWallet,
  validateIndex,
  validateDerivationPath,
};
