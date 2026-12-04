
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  maxAssets: 500,
  maxSymbolLength: 20,
  maxNameLength: 100,
  maxDecimals: 36,
});

class AssetManager {
  constructor({
    storage,
    assetProvider,
    network,
    nativeAsset = 'BXS',
    config = {},
  } = {}) {
    if (
      !storage ||
      typeof storage.load !== 'function' ||
      typeof storage.save !== 'function'
    ) {
      throw new WalletError(
        'INVALID_ASSET_STORAGE',
        'Asset storage must implement load() and save().'
      );
    }

    if (
      !assetProvider ||
      typeof assetProvider.getBalance !== 'function'
    ) {
      throw new WalletError(
        'INVALID_ASSET_PROVIDER',
        'Asset provider must implement getBalance().'
      );
    }

    if (typeof network !== 'string' || !network.trim()) {
      throw new WalletError(
        'INVALID_NETWORK',
        'A valid network name is required.'
      );
    }

    if (
      typeof nativeAsset !== 'string' ||
      !nativeAsset.trim()
    ) {
      throw new WalletError(
        'INVALID_NATIVE_ASSET',
        'Native asset symbol is required.'
      );
    }

    this.storage = storage;
    this.assetProvider = assetProvider;
    this.network = network;
    this.nativeAsset = nativeAsset.toUpperCase();

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    this._assets = null;
    this._initialized = false;
    this._queue = Promise.resolve();

    this._validateConfig();
  }

  /**
   * Initialize the asset manager and load stored assets.
   */
  async initialize() {
    return this._runExclusive(async () => {
      if (this._initialized) {
        return this.listAssets();
      }

      const storedAssets = await this.storage.load();

      if (!Array.isArray(storedAssets)) {
        throw new WalletError(
          'INVALID_ASSET_DATA',
          'Stored assets must be an array.'
        );
      }

      if (storedAssets.length > this.config.maxAssets) {
        throw new WalletError(
          'ASSET_LIMIT_EXCEEDED',
          'Stored asset count exceeds the configured limit.'
        );
      }

      this._assets = storedAssets.map((asset) =>
        this._validateAsset(asset)
      );

      this._assertUniqueAssets(this._assets);

      if (
        !this._assets.some(
          (asset) => asset.symbol === this.nativeAsset
        )
      ) {
        throw new WalletError(
          'NATIVE_ASSET_MISSING',
          'The configured native asset is missing from storage.'
        );
      }

      this._initialized = true;

      return this.listAssets();
    });
  }

  /**
   * Add a new asset to the wallet.
   */
  async addAsset(asset) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const normalized = this._validateAsset(asset);

      if (
        this._assets.some(
          (item) => this._assetKey(item) === this._assetKey(normalized)
        )
      ) {
        throw new WalletError(
          'ASSET_ALREADY_EXISTS',
          'This asset is already registered.'
        );
      }

      if (this._assets.length >= this.config.maxAssets) {
        throw new WalletError(
          'ASSET_LIMIT_EXCEEDED',
          'Maximum asset count reached.'
        );
      }

      const nextAssets = [
        ...this._assets,
        normalized,
      ];

      await this._persist(nextAssets);

      return this._clone(normalized);
    });
  }

  /**
   * Remove an asset from the wallet.
   *
   * The native asset cannot be removed.
   */
  async removeAsset(symbol, contractAddress = null) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const normalizedSymbol = this._normalizeSymbol(symbol);

      if (normalizedSymbol === this.nativeAsset) {
        throw new WalletError(
          'CANNOT_REMOVE_NATIVE_ASSET',
          'The native asset cannot be removed.'
        );
      }

      const key = this._assetKey({
        symbol: normalizedSymbol,
        contractAddress,
        network: this.network,
      });

      const nextAssets = this._assets.filter(
        (asset) => this._assetKey(asset) !== key
      );

      if (nextAssets.length === this._assets.length) {
        return false;
      }

      await this._persist(nextAssets);

      return true;
    });
  }

  /**
   * Get an asset by symbol and optional contract address.
   */
  async getAsset(symbol, contractAddress = null) {
    this._assertInitialized();

    const normalizedSymbol = this._normalizeSymbol(symbol);

    const asset = this._assets.find(
      (item) =>
        item.symbol === normalizedSymbol &&
        item.contractAddress === contractAddress &&
        item.network === this.network
    );

    return asset ? this._clone(asset) : null;
  }

  /**
   * List all registered assets.
   */
  async listAssets({
    type,
    verified,
  } = {}) {
    this._assertInitialized();

    let results = [...this._assets];

    if (type !== undefined) {
      if (!['native', 'token'].includes(type)) {
        throw new WalletError(
          'INVALID_ASSET_TYPE',
          'Unsupported asset type.'
        );
      }

      results = results.filter(
        (asset) => asset.type === type
      );
    }

    if (verified !== undefined) {
      if (typeof verified !== 'boolean') {
        throw new WalletError(
          'INVALID_VERIFICATION_FILTER',
          'verified must be a boolean.'
        );
      }

      results = results.filter(
        (asset) => asset.verified === verified
      );
    }

    return results.map((asset) => this._clone(asset));
  }

  /**
   * Update editable asset metadata.
   */
  async updateAsset(symbol, updates, contractAddress = null) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const normalizedSymbol = this._normalizeSymbol(symbol);

      if (
        !updates ||
        typeof updates !== 'object' ||
        Array.isArray(updates)
      ) {
        throw new WalletError(
          'INVALID_ASSET_UPDATES',
          'Asset updates must be an object.'
        );
      }

      const allowedFields = new Set([
        'name',
        'logoUrl',
        'verified',
      ]);

      for (const field of Object.keys(updates)) {
        if (!allowedFields.has(field)) {
          throw new WalletError(
            'UNKNOWN_ASSET_FIELD',
            `Unsupported asset field: ${field}`
          );
        }
      }

      const index = this._assets.findIndex(
        (asset) =>
          asset.symbol === normalizedSymbol &&
          asset.contractAddress === contractAddress &&
          asset.network === this.network
      );

      if (index === -1) {
        throw new WalletError(
          'ASSET_NOT_FOUND',
          'Asset was not found.'
        );
      }

      const current = this._assets[index];

      const updated = this._validateAsset({
        ...current,
        ...updates,
      });

      const nextAssets = [...this._assets];
      nextAssets[index] = updated;

      await this._persist(nextAssets);

      return this._clone(updated);
    });
  }

  /**
   * Get the balance of one registered asset.
   */
  async getBalance(address, symbol, contractAddress = null) {
    this._assertInitialized();

    if (typeof address !== 'string' || !address.trim() || address.length > 256) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'A valid account address is required.'
      );
    }

    const asset = await this.getAsset(
      symbol,
      contractAddress
    );

    if (!asset) {
      throw new WalletError(
        'ASSET_NOT_FOUND',
        'Asset is not registered in this wallet.'
      );
    }

    const balance = await this.assetProvider.getBalance(
      address,
      asset.symbol,
      asset.contractAddress
    );

    return this._normalizeBalance(balance);
  }

  /**
   * Get balances for all registered assets.
   */
  async getAllBalances(address) {
    this._assertInitialized();

    if (typeof address !== 'string' || !address.trim() || address.length > 256) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'A valid account address is required.'
      );
    }

    const results = await Promise.all(
      this._assets.map(async (asset) => {
        try {
          const balance = await this.assetProvider.getBalance(
            address,
            asset.symbol,
            asset.contractAddress
          );

          return {
            asset: this._clone(asset),
            balance: this._normalizeBalance(balance),
            error: null,
          };
        } catch (error) {
          return {
            asset: this._clone(asset),
            balance: null,
            error: {
              code: error.code || 'BALANCE_FETCH_FAILED',
              message: 'Unable to retrieve this asset balance.',
            },
          };
        }
      })
    );

    return results;
  }

  /**
   * Check whether an asset is registered.
   */
  async hasAsset(symbol, contractAddress = null) {
    const asset = await this.getAsset(
      symbol,
      contractAddress
    );

    return asset !== null;
  }

  /**
   * Return the configured native asset.
   */
  async getNativeAsset() {
    const asset = await this.getAsset(this.nativeAsset);

    if (!asset) {
      throw new WalletError(
        'NATIVE_ASSET_MISSING',
        'Native asset is not registered.'
      );
    }

    return asset;
  }

  /**
   * Validate and normalize an asset definition.
   */
  _validateAsset(asset) {
    if (
      !asset ||
      typeof asset !== 'object' ||
      Array.isArray(asset)
    ) {
      throw new WalletError(
        'INVALID_ASSET',
        'Asset must be an object.'
      );
    }

    const allowedFields = new Set([
      'symbol',
      'name',
      'decimals',
      'type',
      'network',
      'contractAddress',
      'logoUrl',
      'verified',
    ]);

    for (const field of Object.keys(asset)) {
      if (!allowedFields.has(field)) {
        throw new WalletError(
          'UNKNOWN_ASSET_FIELD',
          `Unsupported asset field: ${field}`
        );
      }
    }

    const symbol = this._normalizeSymbol(asset.symbol);

    if (
      typeof asset.name !== 'string' ||
      !asset.name.trim() ||
      asset.name.length > this.config.maxNameLength
    ) {
      throw new WalletError(
        'INVALID_ASSET_NAME',
        'Asset name is invalid.'
      );
    }

    if (
      !Number.isSafeInteger(asset.decimals) ||
      asset.decimals < 0 ||
      asset.decimals > this.config.maxDecimals
    ) {
      throw new WalletError(
        'INVALID_ASSET_DECIMALS',
        'Asset decimals are invalid.'
      );
    }

    if (!['native', 'token'].includes(asset.type)) {
      throw new WalletError(
        'INVALID_ASSET_TYPE',
        'Asset type must be native or token.'
      );
    }

    const network = asset.network || this.network;

    if (network !== this.network) {
      throw new WalletError(
        'ASSET_NETWORK_MISMATCH',
        'Asset belongs to a different network.'
      );
    }

    let contractAddress = asset.contractAddress ?? null;

    if (asset.type === 'native' && contractAddress !== null) {
      throw new WalletError(
        'INVALID_NATIVE_ASSET',
        'Native assets cannot have a contract address.'
      );
    }

    if (asset.type === 'token') {
      if (
        typeof contractAddress !== 'string' ||
        !contractAddress.trim()
      ) {
        throw new WalletError(
          'INVALID_TOKEN_CONTRACT',
          'Token contract address is required.'
        );
      }

      contractAddress = contractAddress.trim();
    }

    if (
      asset.logoUrl !== undefined &&
      asset.logoUrl !== null
    ) {
      if (typeof asset.logoUrl !== 'string') {
        throw new WalletError(
          'INVALID_ASSET_LOGO',
          'logoUrl must be a string.'
        );
      }

      let url;

      try {
        url = new URL(asset.logoUrl);
      } catch {
        throw new WalletError(
          'INVALID_ASSET_LOGO',
          'logoUrl must be a valid URL.'
        );
      }

      if (url.protocol !== 'https:') {
        throw new WalletError(
          'INVALID_ASSET_LOGO',
          'Asset logo URL must use HTTPS.'
        );
      }
    }

    if (
      asset.verified !== undefined &&
      typeof asset.verified !== 'boolean'
    ) {
      throw new WalletError(
        'INVALID_ASSET_VERIFICATION',
        'verified must be a boolean.'
      );
    }

    return {
      symbol,
      name: asset.name.trim(),
      decimals: asset.decimals,
      type: asset.type,
      network,
      contractAddress,
      logoUrl: asset.logoUrl || null,
      verified: asset.verified === true,
    };
  }

  _normalizeSymbol(symbol) {
    if (
      typeof symbol !== 'string' ||
      !/^[A-Za-z0-9._-]+$/.test(symbol) ||
      symbol.length > this.config.maxSymbolLength
    ) {
      throw new WalletError(
        'INVALID_ASSET_SYMBOL',
        'Asset symbol is invalid.'
      );
    }

    return symbol.toUpperCase();
  }

  _normalizeBalance(balance) {
    if (
      typeof balance === 'object' &&
      balance !== null &&
      typeof balance.amount === 'string'
    ) {
      balance = balance.amount;
    }

    if (
      typeof balance !== 'string' ||
      !/^(0|[1-9]\d*)$/.test(balance)
    ) {
      throw new WalletError(
        'INVALID_ASSET_BALANCE',
        'Asset balance must be an integer string in base units.'
      );
    }

    return balance;
  }

  _assetKey(asset) {
    const contract = asset.contractAddress
      ? asset.contractAddress.toLowerCase()
      : 'native';

    return [
      asset.network,
      asset.symbol.toUpperCase(),
      contract,
    ].join(':');
  }

  _assertUniqueAssets(assets) {
    const keys = new Set();

    for (const asset of assets) {
      const key = this._assetKey(asset);

      if (keys.has(key)) {
        throw new WalletError(
          'DUPLICATE_ASSET',
          'Stored assets contain duplicates.'
        );
      }

      keys.add(key);
    }

    const nativeAssets = assets.filter(
      (asset) => asset.type === 'native'
    );

    if (
      nativeAssets.length !== 1 ||
      nativeAssets[0].symbol !== this.nativeAsset
    ) {
      throw new WalletError(
        'INVALID_NATIVE_ASSET_CONFIGURATION',
        'Exactly one configured native asset is required.'
      );
    }
  }

  _assertInitialized() {
    if (!this._initialized) {
      throw new WalletError(
        'ASSET_MANAGER_NOT_INITIALIZED',
        'Call initialize() before using AssetManager.'
      );
    }
  }

  async _persist(nextAssets) {
    await this.storage.save(nextAssets);
    this._assets = nextAssets;
  }

  _clone(value) {
    return structuredClone(value);
  }

  _validateConfig() {
    if (
      !Number.isSafeInteger(this.config.maxAssets) ||
      this.config.maxAssets < 1 ||
      !Number.isSafeInteger(this.config.maxSymbolLength) ||
      this.config.maxSymbolLength < 1 ||
      !Number.isSafeInteger(this.config.maxNameLength) ||
      this.config.maxNameLength < 1
    ) {
      throw new WalletError(
        'INVALID_ASSET_CONFIG',
        'maxAssets must be a positive safe integer.'
      );
    }

    if (
      !Number.isSafeInteger(this.config.maxDecimals) ||
      this.config.maxDecimals < 0 ||
      this.config.maxDecimals > 255
    ) {
      throw new WalletError(
        'INVALID_ASSET_CONFIG',
        'maxDecimals must be between 0 and 255.'
      );
    }
  }

  _runExclusive(operation) {
    const result = this._queue.then(operation, operation);

    this._queue = result.then(
      () => undefined,
      () => undefined
    );

    return result;
  }
}

module.exports = {
  AssetManager,
  DEFAULTS,
};
