
"use strict";

/**
 * BX-CHAIN Checkpoint Manager
 * Version: 4.2.0
 *
 * Features:
 * - Safe checkpoint normalization
 * - BigInt-compatible height handling
 * - Separate ID, hash and height indexes
 * - Bounded LRU-style cache
 * - Request deduplication
 * - Stale request protection
 * - Load and refresh lifecycle protection
 * - Subscription management
 * - CommonJS and Browser support
 *
 * Note:
 * This module manages checkpoint data.
 * It does NOT cryptographically verify checkpoint finality,
 * signatures, state roots or consensus proofs.
 */

class ChainCheckpoint {
  static checkpoints = new Map();
  static indexes = {
    id: new Map(),
    hash: new Map(),
    height: new Map()
  };

  static listeners = new Set();

  static loading = false;
  static error = null;
  static lastUpdated = null;

  static maxCacheEntries = 2000;

  static _generation = 0;
  static _loadPromise = null;
  static _loadGeneration = 0;
  static _getPromises = new Map();

  // --------------------------------------------------
  // API
  // --------------------------------------------------

  static API() {
    if (
      typeof window !== "undefined" &&
      window.ChainAPI
    ) {
      return window.ChainAPI;
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis.ChainAPI
    ) {
      return globalThis.ChainAPI;
    }

    throw new Error(
      "ChainAPI is not initialized"
    );
  }

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  static validateOptions(options) {
    if (
      options === null ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Options must be an object"
      );
    }
  }

  static normalizeIdentifier(identifier) {
    if (
      identifier === null ||
      identifier === undefined
    ) {
      throw new TypeError(
        "Checkpoint identifier is required"
      );
    }

    if (
      typeof identifier !== "string" &&
      typeof identifier !== "number" &&
      typeof identifier !== "bigint"
    ) {
      throw new TypeError(
        "Invalid checkpoint identifier type"
      );
    }

    const value = String(identifier).trim();

    if (!value || value.length > 256) {
      throw new TypeError(
        "Invalid checkpoint identifier"
      );
    }

    return value;
  }

  static normalizeHeightRaw(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "number" &&
      (
        !Number.isSafeInteger(value) ||
        value < 0
      )
    ) {
      throw new TypeError(
        "Checkpoint height number must be a non-negative safe integer"
      );
    }

    const raw = String(value).trim();

    if (!/^\d+$/.test(raw)) {
      throw new TypeError(
        "Invalid checkpoint height"
      );
    }

    return raw.replace(/^0+(?=\d)/, "");
  }

  static toNumber(value) {
    const raw = this.normalizeHeightRaw(value);

    if (raw === null) {
      return null;
    }

    const number = Number(raw);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static validateCacheLimit(limit) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1
    ) {
      throw new TypeError(
        "Cache limit must be a positive safe integer"
      );
    }

    return limit;
  }

  // --------------------------------------------------
  // RESPONSE NORMALIZATION
  // --------------------------------------------------

  static unwrapCheckpoint(input) {
    let source = input;

    for (let depth = 0; depth < 4; depth++) {
      if (
        !source ||
        typeof source !== "object" ||
        Array.isArray(source)
      ) {
        break;
      }

      if (
        source.checkpoint &&
        typeof source.checkpoint === "object"
      ) {
        source = source.checkpoint;
        continue;
      }

      // Unwrap an API envelope only when the
      // nested object looks like checkpoint data.
      if (
        source.data &&
        typeof source.data === "object" &&
        !Array.isArray(source.data)
      ) {
        const nested = source.data;

        const looksLikeCheckpoint = [
          "id",
          "checkpointId",
          "checkpoint_id",
          "height",
          "blockHeight",
          "block_height",
          "hash",
          "blockHash",
          "block_hash"
        ].some((key) => nested[key] !== undefined);

        if (looksLikeCheckpoint) {
          source = nested;
          continue;
        }
      }

      break;
    }

    if (
      !source ||
      typeof source !== "object" ||
      Array.isArray(source)
    ) {
      throw new TypeError(
        "Invalid checkpoint response"
      );
    }

    return source;
  }

  static normalize(checkpoint) {
    const source = this.unwrapCheckpoint(checkpoint);

    const heightRaw = this.normalizeHeightRaw(
      source.height ??
      source.blockHeight ??
      source.block_height
    );

    const idValue =
      source.id ??
      source.checkpointId ??
      source.checkpoint_id ??
      heightRaw ??
      null;

    const id =
      idValue === null
        ? null
        : this.normalizeIdentifier(idValue);

    const hashValue =
      source.hash ??
      source.blockHash ??
      source.block_hash ??
      null;

    const stateRoot =
      source.stateRoot ??
      source.state_root ??
      null;

    const previousHash =
      source.previousHash ??
      source.previous_hash ??
      null;

    const hash =
      hashValue === null
        ? null
        : this.normalizeIdentifier(hashValue);

    const normalizedStateRoot =
      stateRoot === null
        ? null
        : this.normalizeIdentifier(stateRoot);

    const normalizedPreviousHash =
      previousHash === null
        ? null
        : this.normalizeIdentifier(previousHash);

    const finalized =
      typeof source.finalized === "boolean"
        ? source.finalized
        : typeof source.isFinalized === "boolean"
          ? source.isFinalized
          : null;

    return {
      ...source,

      id,

      height: this.toNumber(heightRaw),
      heightRaw,

      hash,
      stateRoot: normalizedStateRoot,
      previousHash: normalizedPreviousHash,

      timestamp:
        source.timestamp ??
        source.createdAt ??
        null,

      status:
        source.status ??
        "unknown",

      finalized,

      validator:
        source.validator ??
        source.proposer ??
        null,

      signature:
        source.signature ??
        null
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (
      !response ||
      typeof response !== "object"
    ) {
      return [];
    }

    if (Array.isArray(response.checkpoints)) {
      return response.checkpoints;
    }

    if (Array.isArray(response.items)) {
      return response.items;
    }

    if (Array.isArray(response.results)) {
      return response.results;
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    if (
      response.data &&
      typeof response.data === "object"
    ) {
      return this.extractList(response.data);
    }

    return [];
  }

  // --------------------------------------------------
  // CACHE INDEXES
  // --------------------------------------------------

  static makeKey(type, value) {
    return `${type}:${String(value)}`;
  }

  static touchCache(key) {
    if (!this.checkpoints.has(key)) {
      return null;
    }

    const checkpoint = this.checkpoints.get(key);

    this.checkpoints.delete(key);
    this.checkpoints.set(key, checkpoint);

    return checkpoint;
  }

  static removeIndexesForKey(key) {
    for (const index of Object.values(this.indexes)) {
      for (const [value, mappedKey] of index) {
        if (mappedKey === key) {
          index.delete(value);
        }
      }
    }
  }

  static removeCacheEntry(key) {
    if (!this.checkpoints.has(key)) {
      return false;
    }

    this.checkpoints.delete(key);
    this.removeIndexesForKey(key);

    return true;
  }

  static trimCache() {
    while (
      this.checkpoints.size >
      this.maxCacheEntries
    ) {
      const oldestKey =
        this.checkpoints.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.removeCacheEntry(oldestKey);
    }
  }

  static cacheCheckpoint(checkpoint) {
    const normalized = this.normalize(checkpoint);

    if (
      normalized.id === null &&
      normalized.hash === null &&
      normalized.heightRaw === null
    ) {
      throw new Error(
        "Checkpoint must contain an ID, hash or height"
      );
    }

    const primaryKey =
      normalized.id !== null
        ? this.makeKey("id", normalized.id)
        : normalized.hash !== null
          ? this.makeKey("hash", normalized.hash)
          : this.makeKey("height", normalized.heightRaw);

    // Remove an older copy of the same primary record.
    this.removeCacheEntry(primaryKey);

    this.checkpoints.set(
      primaryKey,
      normalized
    );

    if (normalized.id !== null) {
      this.indexes.id.set(
        normalized.id,
        primaryKey
      );
    }

    if (normalized.hash !== null) {
      this.indexes.hash.set(
        normalized.hash,
        primaryKey
      );
    }

    if (normalized.heightRaw !== null) {
      this.indexes.height.set(
        normalized.heightRaw,
        primaryKey
      );
    }

    this.trimCache();

    return normalized;
  }

  static findCached(identifier) {
    const key = this.normalizeIdentifier(identifier);

    const candidates = [
      this.indexes.id.get(key),
      this.indexes.hash.get(key),
      this.indexes.height.get(key)
    ];

    for (const cacheKey of candidates) {
      if (cacheKey) {
        const checkpoint = this.touchCache(cacheKey);

        if (checkpoint) {
          return checkpoint;
        }
      }
    }

    return null;
  }

  static setMaxCacheEntries(limit) {
    this.maxCacheEntries =
      this.validateCacheLimit(limit);

    this.trimCache();

    return this.maxCacheEntries;
  }

  // --------------------------------------------------
  // STATE AND SUBSCRIPTIONS
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError(
        "Listener must be a function"
      );
    }

    this.listeners.add(listener);

    return () => {
      return this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        listener(state);
      } catch (error) {
        this.logError(
          "State listener failed",
          error
        );
      }
    }
  }

  static logError(message, error) {
    if (
      typeof console !== "undefined" &&
      typeof console.error === "function"
    ) {
      console.error(
        `[ChainCheckpoint] ${message}:`,
        error
      );
    }
  }

  static getState() {
    return {
      checkpoints: this.getAll(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      count: this.checkpoints.size,
      maxCacheEntries: this.maxCacheEntries
    };
  }

  // --------------------------------------------------
  // LOAD
  // --------------------------------------------------

  static async load(options = {}) {
    this.validateOptions(options);

    if (this.loading && !options.force) {
      return this._loadPromise;
    }

    const api = this.API();

    if (typeof api.getCheckpoints !== "function") {
      throw new Error(
        "ChainAPI must implement getCheckpoints()"
      );
    }

    const generation = ++this._generation;

    this._loadGeneration = generation;
    this.loading = true;
    this.error = null;

    this.emit();

    // Internal options must not leak into API arguments.
    const {
      force,
      ...apiOptions
    } = options;

    const promise = (async () => {
      try {
        const response = await api.getCheckpoints(
          apiOptions
        );

        if (generation !== this._generation) {
          return this.getAll();
        }

        const next = new Map();
        const nextIndexes = {
          id: new Map(),
          hash: new Map(),
          height: new Map()
        };

        for (const item of this.extractList(response)) {
          const checkpoint = this.normalize(item);

          if (
            checkpoint.id === null &&
            checkpoint.hash === null &&
            checkpoint.heightRaw === null
          ) {
            continue;
          }

          const key =
            checkpoint.id !== null
              ? this.makeKey("id", checkpoint.id)
              : checkpoint.hash !== null
                ? this.makeKey("hash", checkpoint.hash)
                : this.makeKey("height", checkpoint.heightRaw);

          next.delete(key);
          next.set(key, checkpoint);

          if (checkpoint.id !== null) {
            nextIndexes.id.set(
              checkpoint.id,
              key
            );
          }

          if (checkpoint.hash !== null) {
            nextIndexes.hash.set(
              checkpoint.hash,
              key
            );
          }

          if (checkpoint.heightRaw !== null) {
            nextIndexes.height.set(
              checkpoint.heightRaw,
              key
            );
          }
        }

        if (generation !== this._generation) {
          return this.getAll();
        }

        this.checkpoints = next;
        this.indexes = nextIndexes;

        this.trimCache();

        this.lastUpdated =
          new Date().toISOString();

        this.error = null;

        return this.getAll();
      } catch (error) {
        if (generation === this._generation) {
          this.error = error;
        }

        throw error;
      } finally {
        if (generation === this._generation) {
          this.loading = false;
          this._loadPromise = null;
          this.emit();
        }
      }
    })();

    this._loadPromise = promise;

    return promise;
  }

  static async refresh(options = {}) {
    this.validateOptions(options);

    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // GET SINGLE CHECKPOINT
  // --------------------------------------------------

  static async get(identifier, options = {}) {
    const key = this.normalizeIdentifier(identifier);

    this.validateOptions(options);

    if (!options.force) {
      const cached = this.findCached(key);

      if (cached) {
        return cached;
      }
    }

    const requestKey = key;

    if (
      !options.force &&
      this._getPromises.has(requestKey)
    ) {
      return this._getPromises.get(requestKey);
    }

    const api = this.API();

    if (typeof api.getCheckpoint !== "function") {
      throw new Error(
        "ChainAPI must implement getCheckpoint()"
      );
    }

    const generation = this._generation;

    const {
      force,
      ...apiOptions
    } = options;

    const promise = (async () => {
      try {
        const response = await api.getCheckpoint(
          key,
          apiOptions
        );

        const checkpoint = this.normalize(response);

        if (generation === this._generation) {
          this.cacheCheckpoint(checkpoint);
          this.error = null;
          this.emit();
        }

        return checkpoint;
      } catch (error) {
        if (generation === this._generation) {
          this.error = error;
          this.emit();
        }

        throw error;
      } finally {
        if (
          this._getPromises.get(requestKey) === promise
        ) {
          this._getPromises.delete(requestKey);
        }
      }
    })();

    this._getPromises.set(requestKey, promise);

    return promise;
  }

  static async getByHeight(height, options = {}) {
    const normalizedHeight =
      this.normalizeHeightRaw(height);

    if (normalizedHeight === null) {
      throw new TypeError(
        "A valid checkpoint height is required"
      );
    }

    return this.get(
      normalizedHeight,
      options
    );
  }

  // --------------------------------------------------
  // QUERY METHODS
  // --------------------------------------------------

  static compareHeightsDescending(a, b) {
    if (a.heightRaw === null) {
      return b.heightRaw === null ? 0 : 1;
    }

    if (b.heightRaw === null) {
      return -1;
    }

    try {
      const left = BigInt(a.heightRaw);
      const right = BigInt(b.heightRaw);

      if (left > right) return -1;
      if (left < right) return 1;

      return 0;
    } catch {
      return 0;
    }
  }

  static getAll() {
    return Array.from(
      this.checkpoints.values()
    ).sort(
      (a, b) =>
        this.compareHeightsDescending(a, b)
    );
  }

  static getFinalized() {
    return this.getAll().filter((checkpoint) => {
      if (checkpoint.finalized !== null) {
        return checkpoint.finalized;
      }

      return [
        "finalized",
        "confirmed",
        "committed"
      ].includes(
        String(checkpoint.status).toLowerCase()
      );
    });
  }

  static getByStatus(status) {
    if (
      typeof status !== "string" ||
      !status.trim()
    ) {
      throw new TypeError(
        "Checkpoint status is required"
      );
    }

    const target = status.trim().toLowerCase();

    return this.getAll().filter(
      (checkpoint) =>
        String(checkpoint.status).toLowerCase() === target
    );
  }

  static getLatest() {
    return this.getAll()[0] ?? null;
  }

  static getCount() {
    return this.checkpoints.size;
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
  // CACHE LIFECYCLE
  // --------------------------------------------------

  static clearCache() {
    // Invalidate pending requests so they cannot
    // repopulate a cache that was explicitly cleared.
    this._generation++;

    this.checkpoints.clear();

    this.indexes = {
      id: new Map(),
      hash: new Map(),
      height: new Map()
    };

    this._getPromises.clear();

    this._loadPromise = null;
    this.loading = false;
    this._loadGeneration = 0;

    this.error = null;
    this.lastUpdated = null;

    this.emit();

    return true;
  }

  static reset(options = {}) {
    this.validateOptions(options);

    this.clearCache();

    if (options.maxCacheEntries !== undefined) {
      this.setMaxCacheEntries(
        options.maxCacheEntries
      );
    }

    return true;
  }

  // --------------------------------------------------
  // DESTROY
  // --------------------------------------------------

  static destroy() {
    this.clearCache();
    this.listeners.clear();

    return true;
  }
}

// --------------------------------------------------
// BROWSER EXPORT
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainCheckpoint = ChainCheckpoint;
}

// --------------------------------------------------
// COMMONJS EXPORT
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainCheckpoint;
}
