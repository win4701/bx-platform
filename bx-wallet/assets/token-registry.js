
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  maxAssets: 1000,
  maxSymbolLength: 16,
  maxNameLength: 64,
  maxDecimals: 36,
});

class TokenRegistry {
  constructor(options = {}) {
    const {
      storage,
      network,
      contractValidator,
      config = {},
    } = options;

    if (
      !storage ||
      typeof storage.load !== 'function' ||
      typeof storage.save !== 'function'
    ) {
      throw new WalletError(
        'INVALID_STORAGE',
        'Token registry storage must provide load() and save().'
      );
    }

    if (typeof network !== 'string' || !network.trim()) {
      throw new WalletError(
        'INVALID_NETWORK',
        'A valid network identifier is required.'
      );
    }

    if (
      contractValidator !== undefined &&
      typeof contractValidator !== 'function'
    ) {
      throw new WalletError(
        'INVALID_VALIDATOR',
        'contractValidator must be a function.'
      );
    }

    this.storage = storage;
    this.network = network.trim();
    this.contractValidator = contractValidator || null;

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    this.assets = new Map();
    this.initialized = false;
    this.queue = Promise.resolve();

    this._validateConfig();
  }

  async initialize() {
    if (this.initialized) {
      return this.list();
    }

    const records = await this.storage.load();

    if (!Array.isArray(records)) {
      throw new WalletError(
        'INVALID_REGISTRY_DATA',
        'Stored token registry must be an array.'
      );
    }

    if (records.length > this.config.maxAssets) {
      throw new WalletError(
        'REGISTRY_LIMIT_EXCEEDED',
        'Stored token registry exceeds the configured limit.'
      );
    }

    const nextAssets = new Map();

    for (const record of records) {
      const asset = await this._validateAsset(record);

      if (!asset.verified) {
        throw new WalletError(
          'UNTRUSTED_REGISTRY_ENTRY',
          'Registry entries must be explicitly trusted.'
        );
      }

      const key = this._getKey(
        asset.network,
        asset.contractAddress
      );

      if (nextAssets.has(key)) {
        throw new WalletError(
          'DUPLICATE_REGISTRY_ENTRY',
          'Duplicate token contract in registry.'
        );
      }

      nextAssets.set(key, asset);
    }

    this.assets = nextAssets;
    this.initialized = true;

    return this.list();
  }

  async registerOfficialAsset(record) {
    this._ensureInitialized();

    return this._runExclusive(async () => {
      if (!this.contractValidator) {
        throw new WalletError(
          'TRUSTED_CONTRACT_VALIDATOR_REQUIRED',
          'A trusted contract validator is required to register official assets.'
        );
      }
      const asset = await this._validateAsset({
        ...record,
        verified: true,
      });

      if (asset.network !== this.network) {
        throw new WalletError(
          'NETWORK_MISMATCH',
          'Token belongs to a different network.'
        );
      }

      const key = this._getKey(
        asset.network,
        asset.contractAddress
      );

      if (this.assets.has(key)) {
        throw new WalletError(
          'TOKEN_ALREADY_REGISTERED',
          'Token is already registered.'
        );
      }

      if (this.assets.size >= this.config.maxAssets) {
        throw new WalletError(
          'REGISTRY_LIMIT_EXCEEDED',
          'Token registry has reached its maximum size.'
        );
      }

      const nextAssets = new Map(this.assets);
      nextAssets.set(key, asset);

      await this._persist(nextAssets);

      this.assets = nextAssets;

      return this._clone(asset);
    });
  }

  async removeOfficialAsset(contractAddress) {
    this._ensureInitialized();

    return this._runExclusive(async () => {
      const key = this._getKey(
        this.network,
        contractAddress
      );

      if (!this.assets.has(key)) {
        return false;
      }

      const nextAssets = new Map(this.assets);
      nextAssets.delete(key);

      await this._persist(nextAssets);

      this.assets = nextAssets;

      return true;
    });
  }

  getByContract(contractAddress) {
    this._ensureInitialized();

    const key = this._getKey(
      this.network,
      contractAddress
    );

    const asset = this.assets.get(key);

    return asset ? this._clone(asset) : null;
  }

  getBySymbol(symbol) {
    this._ensureInitialized();

    if (typeof symbol !== 'string' || !symbol.trim()) {
      throw new WalletError(
        'INVALID_SYMBOL',
        'A valid token symbol is required.'
      );
    }

    const normalized = symbol.trim().toUpperCase();

    const matches = Array.from(this.assets.values())
      .filter(asset => asset.symbol === normalized);

    return matches.map(asset => this._clone(asset));
  }

  list() {
    this._ensureInitialized();

    return Array.from(this.assets.values())
      .map(asset => this._clone(asset))
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  isRegistered(contractAddress) {
    return this.getByContract(contractAddress) !== null;
  }

  async resolveAsset(contractAddress) {
    const asset = this.getByContract(contractAddress);

    if (!asset) {
      throw new WalletError(
        'UNKNOWN_TOKEN',
        'Token is not present in the trusted registry.'
      );
    }

    return asset;
  }

  async _validateAsset(record) {
    if (
      !record ||
      typeof record !== 'object' ||
      Array.isArray(record)
    ) {
      throw new WalletError(
        'INVALID_TOKEN',
        'Token record must be an object.'
      );
    }

    const allowedFields = [
      'network',
      'contractAddress',
      'symbol',
      'name',
      'decimals',
      'type',
      'verified',
      'logoUrl',
    ];

    for (const field of Object.keys(record)) {
      if (!allowedFields.includes(field)) {
        throw new WalletError(
          'UNKNOWN_TOKEN_FIELD',
          `Unknown token field: ${field}`
        );
      }
    }

    const network = this._requireString(
      record.network,
      'network',
      64
    );

    if (network !== this.network) {
      throw new WalletError(
        'NETWORK_MISMATCH',
        'Token belongs to a different network.'
      );
    }

    const contractAddress = this._requireString(
      record.contractAddress,
      'contractAddress',
      256
    );

    if (this.contractValidator) {
      const valid = await this.contractValidator(
        contractAddress,
        network
      );

      if (valid !== true) {
        throw new WalletError(
          'INVALID_CONTRACT_ADDRESS',
          'Token contract address is not valid.'
        );
      }
    }

    const symbol = this._requireString(
      record.symbol,
      'symbol',
      this.config.maxSymbolLength
    ).toUpperCase();

    if (!/^[A-Z0-9._-]+$/.test(symbol)) {
      throw new WalletError(
        'INVALID_SYMBOL',
        'Token symbol contains unsupported characters.'
      );
    }

    const name = this._requireString(
      record.name,
      'name',
      this.config.maxNameLength
    );

    if (
      !Number.isInteger(record.decimals) ||
      record.decimals < 0 ||
      record.decimals > this.config.maxDecimals
    ) {
      throw new WalletError(
        'INVALID_DECIMALS',
        'Token decimals are invalid.'
      );
    }

    if (
      record.type !== undefined &&
      record.type !== 'token'
    ) {
      throw new WalletError(
        'INVALID_TOKEN_TYPE',
        'Registry entries must have type "token".'
      );
    }

    if (record.verified !== true) {
      throw new WalletError(
        'UNTRUSTED_TOKEN',
        'Token must be marked as verified by a trusted source.'
      );
    }

    let logoUrl = null;

    if (record.logoUrl !== undefined && record.logoUrl !== null) {
      if (typeof record.logoUrl !== 'string') {
        throw new WalletError(
          'INVALID_LOGO_URL',
          'Token logo URL must be a string.'
        );
      }

      try {
        const url = new URL(record.logoUrl);

        if (url.protocol !== 'https:') {
          throw new Error('HTTPS required');
        }

        logoUrl = url.toString();
      } catch {
        throw new WalletError(
          'INVALID_LOGO_URL',
          'Token logo URL must be a valid HTTPS URL.'
        );
      }
    }

    return Object.freeze({
      network,
      contractAddress,
      symbol,
      name,
      decimals: record.decimals,
      type: 'token',
      verified: true,
      logoUrl,
    });
  }

  _requireString(value, field, maxLength) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > maxLength
    ) {
      throw new WalletError(
        'INVALID_TOKEN_FIELD',
        `Invalid token field: ${field}`
      );
    }

    return value.trim();
  }

  _getKey(network, contractAddress) {
    const address = this._requireString(
      contractAddress,
      'contractAddress',
      256
    );

    return `${network}:${address.toLowerCase()}`;
  }

  async _persist(nextAssets) {
    const records = Array.from(nextAssets.values())
      .map(asset => this._clone(asset));

    await this.storage.save(records);
  }

  _clone(asset) {
    return {
      network: asset.network,
      contractAddress: asset.contractAddress,
      symbol: asset.symbol,
      name: asset.name,
      decimals: asset.decimals,
      type: asset.type,
      verified: asset.verified,
      logoUrl: asset.logoUrl,
    };
  }

  _ensureInitialized() {
    if (!this.initialized) {
      throw new WalletError(
        'REGISTRY_NOT_INITIALIZED',
        'Call initialize() before using the token registry.'
      );
    }
  }

  _validateConfig() {
    const valid =
      Number.isInteger(this.config.maxAssets) &&
      this.config.maxAssets > 0 &&
      Number.isInteger(this.config.maxSymbolLength) &&
      this.config.maxSymbolLength > 0 &&
      Number.isInteger(this.config.maxNameLength) &&
      this.config.maxNameLength > 0 &&
      Number.isInteger(this.config.maxDecimals) &&
      this.config.maxDecimals >= 0 &&
      this.config.maxDecimals <= 255;

    if (!valid) {
      throw new WalletError(
        'INVALID_CONFIG',
        'Token registry configuration is invalid.'
      );
    }
  }

  _runExclusive(operation) {
    const result = this.queue.then(operation);

    this.queue = result.catch(() => {});

    return result;
  }
}

module.exports = {
  TokenRegistry,
  DEFAULTS,
};
