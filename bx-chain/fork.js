
"use strict";

/**
 * BX-CHAIN Fork Manager
 * Version: 4.2.0
 *
 * Responsibilities:
 * - Load and cache chain forks.
 * - Retrieve individual forks.
 * - Filter forks by status, height and canonical flag.
 * - Protect against stale asynchronous responses.
 * - Keep cached data isolated from external mutations.
 *
 * CommonJS + Browser compatible.
 */

class ChainFork {
  static forks = new Map();

  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

  static MAX_CACHE_ENTRIES = 1000;

  static _generation = 0;
  static _loadPromise = null;
  static _requestPromises = new Map();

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

    throw new Error("ChainAPI is not initialized");
  }

  // --------------------------------------------------
  // Utilities
  // --------------------------------------------------

  static clone(value, seen = new WeakMap()) {
    if (
      value === null ||
      typeof value !== "object"
    ) {
      return value;
    }

    if (seen.has(value)) {
      return seen.get(value);
    }

    if (Array.isArray(value)) {
      const result = [];
      seen.set(value, result);

      for (const item of value) {
        result.push(this.clone(item, seen));
      }

      return result;
    }

    const prototype = Object.getPrototypeOf(value);

    // API payloads should normally be JSON-compatible.
    // Preserve non-plain instances rather than pretending
    // that they have been safely cloned.
    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      return value;
    }

    const result = {};
    seen.set(value, result);

    for (const key of Object.keys(value)) {
      result[key] = this.clone(value[key], seen);
    }

    return result;
  }

  static toIntegerRaw(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      return String(value);
    }

    if (
      typeof value === "bigint" &&
      value >= 0n
    ) {
      return value.toString();
    }

    if (typeof value === "string") {
      const normalized = value.trim();

      if (!/^\d+$/.test(normalized)) {
        return null;
      }

      return normalized.replace(/^0+(?=\d)/, "");
    }

    return null;
  }

  static toNumber(value) {
    const raw = this.toIntegerRaw(value);

    if (raw === null) {
      return null;
    }

    const number = Number(raw);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static unwrap(response) {
    let value = response;

    for (let depth = 0; depth < 5; depth++) {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        break;
      }

      if (
        value.fork &&
        typeof value.fork === "object"
      ) {
        value = value.fork;
        continue;
      }

      if (
        value.data &&
        typeof value.data === "object" &&
        !Array.isArray(value.data)
      ) {
        value = value.data;
        continue;
      }

      break;
    }

    return value;
  }

  static getForkKey(fork) {
    const identifier = fork.id ?? fork.hash;

    if (
      identifier === null ||
      identifier === undefined
    ) {
      return null;
    }

    const key = String(identifier).trim();

    return key || null;
  }

  static validateIdentifier(identifier) {
    if (
      identifier === null ||
      identifier === undefined
    ) {
      throw new TypeError(
        "Fork identifier is required"
      );
    }

    const key = String(identifier).trim();

    if (!key || key.length > 512) {
      throw new TypeError(
        "Invalid fork identifier"
      );
    }

    return key;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static normalize(input) {
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input)
    ) {
      throw new TypeError("Invalid fork data");
    }

    const source = this.unwrap(input);

    if (
      !source ||
      typeof source !== "object" ||
      Array.isArray(source)
    ) {
      throw new TypeError("Invalid fork payload");
    }

    const heightRaw = this.toIntegerRaw(
      source.height ??
      source.blockHeight ??
      source.forkHeight
    );

    const depthRaw = this.toIntegerRaw(
      source.depth ??
      source.forkDepth
    );

    return {
      ...this.clone(source),

      id:
        source.id ??
        source.forkId ??
        source.fork_id ??
        source.hash ??
        null,

      height: this.toNumber(heightRaw),
      heightRaw,

      hash:
        source.hash ??
        source.blockHash ??
        null,

      parentHash:
        source.parentHash ??
        source.parent_hash ??
        null,

      chainId:
        source.chainId ??
        source.chain_id ??
        null,

      status:
        typeof source.status === "string"
          ? source.status
          : "unknown",

      detectedAt:
        source.detectedAt ??
        source.detected_at ??
        null,

      resolvedAt:
        source.resolvedAt ??
        source.resolved_at ??
        null,

      canonical:
        typeof source.canonical === "boolean"
          ? source.canonical
          : typeof source.isCanonical === "boolean"
            ? source.isCanonical
            : null,

      depth: this.toNumber(depthRaw),
      depthRaw,

      details:
        source.details ??
        source.description ??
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

    for (const key of [
      "forks",
      "items",
      "results"
    ]) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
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
  // Cache
  // --------------------------------------------------

  static cacheFork(input) {
    const fork = this.normalize(input);
    const key = this.getForkKey(fork);

    if (key === null) {
      throw new Error(
        "Fork must contain an id or hash"
      );
    }

    // Refresh insertion order for simple LRU behavior.
    this.forks.delete(key);
    this.forks.set(key, fork);

    this._trimCache();

    return this.clone(fork);
  }

  static _trimCache() {
    const limit = Math.max(
      1,
      Number(this.MAX_CACHE_ENTRIES) || 1000
    );

    while (this.forks.size > limit) {
      const oldestKey =
        this.forks.keys().next().value;

      this.forks.delete(oldestKey);
    }
  }

  static _replaceCache(items) {
    const next = new Map();

    for (const item of items) {
      const fork = this.normalize(item);
      const key = this.getForkKey(fork);

      if (key === null) {
        continue;
      }

      next.delete(key);
      next.set(key, fork);
    }

    const limit = Math.max(
      1,
      Number(this.MAX_CACHE_ENTRIES) || 1000
    );

    while (next.size > limit) {
      const oldestKey =
        next.keys().next().value;

      next.delete(oldestKey);
    }

    this.forks = next;
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError(
        "Listener must be a function"
      );
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of this.listeners) {
      try {
        const result = listener(state);

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch((error) => {
            console.error(
              "[ChainFork] Async listener error:",
              error
            );
          });
        }
      } catch (error) {
        console.error(
          "[ChainFork] Listener error:",
          error
        );
      }
    }
  }

  static getState() {
    return {
      forks: this.getAll(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      count: this.forks.size
    };
  }

  // --------------------------------------------------
  // Load / Refresh
  // --------------------------------------------------

  static async load(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Load options must be an object"
      );
    }

    if (this.loading && !options.force) {
      return this._loadPromise || this.getAll();
    }

    const generation = ++this._generation;
    const force = options.force === true;

    // Do not leak internal manager options to API.
    const apiOptions = { ...options };
    delete apiOptions.force;

    this.loading = true;
    this.error = null;

    this.emit();

    const promise = (async () => {
      try {
        const api = this.API();

        if (typeof api.getForks !== "function") {
          throw new Error(
            "ChainAPI must implement getForks()"
          );
        }

        const response = await api.getForks(apiOptions);

        // Ignore responses belonging to an older load.
        if (generation !== this._generation) {
          return this.getAll();
        }

        const items = this.extractList(response);

        this._replaceCache(items);

        this.lastUpdated =
          new Date().toISOString();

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
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Single Fork
  // --------------------------------------------------

  static async get(identifier, options = {}) {
    const key = this.validateIdentifier(identifier);

    if (this.forks.has(key)) {
      const cached = this.forks.get(key);

      // Refresh LRU position.
      this.forks.delete(key);
      this.forks.set(key, cached);

      return this.clone(cached);
    }

    if (
      !options.force &&
      this._requestPromises.has(key)
    ) {
      return this.clone(
        await this._requestPromises.get(key)
      );
    }

    const api = this.API();

    if (typeof api.getFork !== "function") {
      throw new Error(
        "ChainAPI must implement getFork()"
      );
    }

    const generation = this._generation;

    const apiOptions = { ...options };
    delete apiOptions.force;

    const request = (async () => {
      const response = await api.getFork(
        key,
        apiOptions
      );

      const fork = this.normalize(response);

      if (generation === this._generation) {
        const forkKey = this.getForkKey(fork);

        if (forkKey !== null) {
          this.forks.delete(forkKey);
          this.forks.set(forkKey, fork);
          this._trimCache();
          this.emit();
        }
      }

      return fork;
    })();

    if (!options.force) {
      this._requestPromises.set(key, request);
    }

    try {
      return this.clone(await request);
    } finally {
      if (
        this._requestPromises.get(key) === request
      ) {
        this._requestPromises.delete(key);
      }
    }
  }

  // --------------------------------------------------
  // Queries
  // --------------------------------------------------

  static getAll() {
    return Array.from(
      this.forks.values(),
      (fork) => this.clone(fork)
    );
  }

  static getActive() {
    const statuses = new Set([
      "active",
      "detected",
      "unresolved",
      "pending"
    ]);

    return this.getAll().filter((fork) =>
      statuses.has(
        String(fork.status).toLowerCase()
      )
    );
  }

  static getResolved() {
    const statuses = new Set([
      "resolved",
      "merged",
      "rejected",
      "orphaned"
    ]);

    return this.getAll().filter((fork) =>
      statuses.has(
        String(fork.status).toLowerCase()
      )
    );
  }

  static getCanonical() {
    return this.getAll().filter(
      (fork) => fork.canonical === true
    );
  }

  static getByHeight(height) {
    const raw = this.toIntegerRaw(height);

    if (raw === null) {
      throw new TypeError(
        "A valid fork height is required"
      );
    }

    return this.getAll().filter(
      (fork) => fork.heightRaw === raw
    );
  }

  static getByStatus(status) {
    if (
      typeof status !== "string" ||
      !status.trim()
    ) {
      throw new TypeError(
        "Fork status is required"
      );
    }

    const target = status.trim().toLowerCase();

    return this.getAll().filter(
      (fork) =>
        String(fork.status).toLowerCase() === target
    );
  }

  // --------------------------------------------------
  // Metrics / State
  // --------------------------------------------------

  static getCount() {
    return this.forks.size;
  }

  static getActiveCount() {
    return this.getActive().length;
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
  // Cache Management
  // --------------------------------------------------

  static clearCache() {
    // Invalidate all pending load/get operations.
    this._generation++;

    this.forks.clear();
    this._requestPromises.clear();

    this.loading = false;
    this.error = null;
    this.lastUpdated = null;
    this._loadPromise = null;

    this.emit();
  }

  static setCacheLimit(limit) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100000
    ) {
      throw new RangeError(
        "Cache limit must be an integer between 1 and 100000"
      );
    }

    this.MAX_CACHE_ENTRIES = limit;
    this._trimCache();

    this.emit();

    return this.MAX_CACHE_ENTRIES;
  }

  static getCacheInfo() {
    return {
      entries: this.forks.size,
      maxEntries: this.MAX_CACHE_ENTRIES,
      pendingRequests: this._requestPromises.size,
      loading: this.loading,
      lastUpdated: this.lastUpdated
    };
  }

  static reset() {
    this.clearCache();
    this.listeners.clear();
  }
}

// --------------------------------------------------
// Browser
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainFork = ChainFork;
}

// --------------------------------------------------
// CommonJS
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainFork;
}
