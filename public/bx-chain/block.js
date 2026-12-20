
"use strict";

/**
 * BX-CHAIN Block Manager
 * Version: 4.2.0
 *
 * Responsibilities:
 * - Normalize block responses.
 * - Fetch blocks through ChainAPI.
 * - Maintain bounded in-memory cache.
 * - Support lookup by block height and hash.
 * - Notify subscribers about state changes.
 *
 * CommonJS + Browser compatible.
 */

class ChainBlock {
  static VERSION = "4.2.0";

  // Cache uses separate namespaces for heights and hashes.
  static cache = new Map();

  static latest = [];
  static loading = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();

  static maxCacheSize = 1000;

  static _loadPromise = null;
  static _loadSequence = 0;
  static _activeLoads = 0;
  static _getPromises = new Map();

  // --------------------------------------------------
  // API
  // --------------------------------------------------

  static API() {
    const api =
      typeof window !== "undefined"
        ? window.ChainAPI
        : typeof globalThis !== "undefined"
          ? globalThis.ChainAPI
          : null;

    if (!api || typeof api !== "object") {
      throw new Error("ChainAPI is not initialized");
    }

    return api;
  }

  static _assertMethod(api, method) {
    if (!api || typeof api[method] !== "function") {
      throw new Error(`ChainAPI must implement ${method}()`);
    }
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        listener(state);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error("[ChainBlock] Listener error:", error);
        }
      }
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  static getState() {
    return {
      version: this.VERSION,
      blocks: [...this.latest],
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      cachedBlocks: this.getCachedBlockCount()
    };
  }

  static getCachedBlockCount() {
    const hashes = new Set();

    for (const [key] of this.cache) {
      if (key.startsWith("hash:")) {
        hashes.add(key);
      }
    }

    return hashes.size;
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getError() {
    return this.error;
  }

  static isLoading() {
    return this.loading;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  static toNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "string" &&
      !/^\d+$/.test(value.trim())
    ) {
      return null;
    }

    const number = Number(value);

    if (
      !Number.isSafeInteger(number) ||
      number < 0
    ) {
      return null;
    }

    return number;
  }

  static normalize(block) {
    if (!this.isObject(block)) {
      throw new TypeError("Invalid block data");
    }

    let source = block;

    if (this.isObject(block.block)) {
      source = block.block;
    } else if (this.isObject(block.data)) {
      source = block.data;
    }

    const heightValue =
      source.height ??
      source.blockHeight ??
      source.number ??
      null;

    const height = this.toNumber(heightValue);

    const transactions = Array.isArray(source.transactions)
      ? source.transactions
      : [];

    const transactionCountValue =
      source.transactionCount ??
      source.transactionsCount ??
      (Array.isArray(source.transactions)
        ? source.transactions.length
        : null);

    const transactionCount =
      this.toNumber(transactionCountValue);

    return {
      ...source,

      height,

      // Keep the original height if it cannot be
      // represented safely as a JavaScript number.
      heightRaw:
        height === null ? heightValue : height,

      hash:
        source.hash ??
        source.blockHash ??
        null,

      previousHash:
        source.previousHash ??
        source.previous_hash ??
        source.parentHash ??
        null,

      timestamp:
        source.timestamp ??
        source.time ??
        null,

      transactions,

      transactionCount,

      validator:
        source.validator ??
        source.proposer ??
        source.miner ??
        null
    };
  }

  // --------------------------------------------------
  // Response parsing
  // --------------------------------------------------

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!this.isObject(response)) {
      return [];
    }

    if (Array.isArray(response.blocks)) {
      return response.blocks;
    }

    if (Array.isArray(response.items)) {
      return response.items;
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    if (
      this.isObject(response.data) &&
      Array.isArray(response.data.blocks)
    ) {
      return response.data.blocks;
    }

    return [];
  }

  // --------------------------------------------------
  // Cache
  // --------------------------------------------------

  static _cacheKey(type, value) {
    return `${type}:${String(value)}`;
  }

  static _touchCache(key, value) {
    this.cache.delete(key);
    this.cache.set(key, value);
  }

  static _trimCache() {
    const limit = Math.max(
      1,
      this.toNumber(this.maxCacheSize) ?? 1000
    );

    while (this.cache.size > limit * 2) {
      const oldestKey = this.cache.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.cache.delete(oldestKey);
    }
  }

  static cacheBlock(block) {
    const normalized = this.normalize(block);

    if (
      typeof normalized.hash === "string" &&
      normalized.hash.trim()
    ) {
      const key = this._cacheKey(
        "hash",
        normalized.hash.trim()
      );

      this._touchCache(key, normalized);
    }

    if (normalized.height !== null) {
      const key = this._cacheKey(
        "height",
        normalized.height
      );

      this._touchCache(key, normalized);
    }

    this._trimCache();

    return normalized;
  }

  static getCached(identifier) {
    if (
      identifier === undefined ||
      identifier === null ||
      identifier === ""
    ) {
      return null;
    }

    const value = String(identifier).trim();

    const height = this.toNumber(value);

    const keys = [];

    if (height !== null) {
      keys.push(this._cacheKey("height", height));
    }

    keys.push(this._cacheKey("hash", value));

    for (const key of keys) {
      if (this.cache.has(key)) {
        const block = this.cache.get(key);

        this._touchCache(key, block);

        return block;
      }
    }

    return null;
  }

  static getCachedBlockCount() {
    const keys = new Set();

    for (const [key, block] of this.cache) {
      if (key.startsWith("hash:")) {
        keys.add(key);
      } else if (
        key.startsWith("height:") &&
        block.hash == null
      ) {
        keys.add(key);
      }
    }

    return keys.size;
  }

  static getLatestBlocks() {
    return [...this.latest];
  }

  static getByCachedHeight(height) {
    const normalized = this.toNumber(height);

    return normalized === null
      ? null
      : this.getCached(normalized);
  }

  static getByCachedHash(hash) {
    return this.getCached(hash);
  }

  static clearCache() {
    this.cache.clear();
    this.latest = [];
    this.lastUpdated = null;

    this.emit();
  }

  // --------------------------------------------------
  // Load blocks
  // --------------------------------------------------

  static async load(options = {}) {
    if (!this.isObject(options)) {
      throw new TypeError("Load options must be an object");
    }

    if (this._loadPromise && !options.force) {
      return this._loadPromise;
    }

    const sequence = ++this._loadSequence;

    this._activeLoads++;
    this.loading = true;
    this.error = null;

    this.emit();

    const request = (async () => {
      try {
        const api = this.API();

        this._assertMethod(api, "getBlocks");

        const response = await api.getBlocks(options);

        const blocks = this.extractList(response);

        const normalized = blocks.map((block) =>
          this.cacheBlock(block)
        );

        // Only the latest request may replace visible state.
        if (sequence === this._loadSequence) {
          this.latest = normalized;
          this.lastUpdated = new Date().toISOString();
          this.error = null;
        }

        return [...normalized];
      } catch (error) {
        if (sequence === this._loadSequence) {
          this.error = error;
        }

        throw error;
      } finally {
        this._activeLoads = Math.max(
          0,
          this._activeLoads - 1
        );

        this.loading = this._activeLoads > 0;

        if (sequence === this._loadSequence) {
          this._loadPromise = null;
        }

        this.emit();
      }
    })();

    this._loadPromise = request;

    return request;
  }

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Get block
  // --------------------------------------------------

  static async get(identifier, options = {}) {
    if (
      identifier === undefined ||
      identifier === null ||
      identifier === ""
    ) {
      throw new TypeError(
        "Block height or hash is required"
      );
    }

    if (!this.isObject(options)) {
      throw new TypeError("Get options must be an object");
    }

    const key = String(identifier).trim();

    if (!key) {
      throw new TypeError("Invalid block identifier");
    }

    if (!options.force) {
      const cached = this.getCached(key);

      if (cached) {
        return cached;
      }

      if (this._getPromises.has(key)) {
        return this._getPromises.get(key);
      }
    }

    const api = this.API();

    this._assertMethod(api, "getBlock");

    const request = (async () => {
      try {
        const response = await api.getBlock(
          identifier,
          options
        );

        if (!this.isObject(response)) {
          throw new TypeError(
            "ChainAPI returned an invalid block response"
          );
        }

        return this.cacheBlock(response);
      } finally {
        if (this._getPromises.get(key) === request) {
          this._getPromises.delete(key);
        }
      }
    })();

    if (!options.force) {
      this._getPromises.set(key, request);
    }

    return request;
  }

  static async getByHeight(height, options = {}) {
    const normalizedHeight = this.toNumber(height);

    if (
      normalizedHeight === null ||
      normalizedHeight < 0
    ) {
      throw new TypeError(
        "A valid safe block height is required"
      );
    }

    return this.get(normalizedHeight, options);
  }

  static async getByHash(hash, options = {}) {
    if (
      typeof hash !== "string" ||
      !hash.trim()
    ) {
      throw new TypeError("A valid block hash is required");
    }

    return this.get(hash.trim(), options);
  }

  // --------------------------------------------------
  // Latest block
  // --------------------------------------------------

  static async getLatest(options = {}) {
    const api = this.API();

    if (typeof api.getLatestBlock === "function") {
      const response = await api.getLatestBlock(options);

      return this.cacheBlock(response);
    }

    const blockchain =
      typeof window !== "undefined"
        ? window.ChainBlockchain
        : globalThis.ChainBlockchain;

    const height = blockchain?.getHeight?.();

    if (
      height !== null &&
      height !== undefined
    ) {
      return this.getByHeight(height, options);
    }

    if (this.latest.length > 0) {
      return this.latest[0];
    }

    throw new Error(
      "Latest block endpoint is unavailable"
    );
  }

  // --------------------------------------------------
  // Configuration
  // --------------------------------------------------

  static setCacheLimit(limit) {
    const normalized = this.toNumber(limit);

    if (
      normalized === null ||
      normalized < 1 ||
      normalized > 100000
    ) {
      throw new RangeError(
        "Cache limit must be between 1 and 100000"
      );
    }

    this.maxCacheSize = normalized;
    this._trimCache();

    return this.maxCacheSize;
  }

  // --------------------------------------------------
  // Reset
  // --------------------------------------------------

  static reset() {
    this._loadSequence++;

    this.cache.clear();
    this.latest = [];

    this.error = null;
    this.lastUpdated = null;

    this._loadPromise = null;
    this._getPromises.clear();

    this._activeLoads = 0;
    this.loading = false;

    this.emit();
  }
}

// --------------------------------------------------
// Exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainBlock = ChainBlock;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainBlock;
}
