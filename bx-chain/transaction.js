
"use strict";

/**
 * BX-CHAIN Transaction Manager
 * Version: 4.2.0
 *
 * Responsibilities:
 * - Normalize transaction responses.
 * - Load and retrieve transactions.
 * - Submit transactions through ChainAPI.
 * - Maintain bounded in-memory cache.
 * - Preserve financial precision.
 * - Notify subscribers about state changes.
 *
 * CommonJS + Browser compatible.
 */

class ChainTransaction {
  static VERSION = "4.2.0";

  // State
  static cache = new Map();
  static transactions = [];

  static loading = false;
  static submitting = false;

  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

  // Configuration
  static maxCacheSize = 2000;

  // Internal concurrency control
  static _loadPromise = null;
  static _loadSequence = 0;
  static _activeLoads = 0;

  static _getPromises = new Map();
  static _submitPromise = null;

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
  // Utilities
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

  static normalizeIdentifier(value) {
    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {
      return null;
    }

    const result = String(value).trim();

    return result.length > 0 ? result : null;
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
          console.error(
            "[ChainTransaction] Listener error:",
            error
          );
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
      transactions: [...this.transactions],

      loading: this.loading,
      submitting: this.submitting,

      error: this.error,
      lastUpdated: this.lastUpdated,

      cachedTransactions: this.cache.size
    };
  }

  static getAll() {
    return [...this.transactions];
  }

  static getCount() {
    return this.transactions.length;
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

  static isSubmitting() {
    return this.submitting;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static normalize(transaction) {
    if (!this.isObject(transaction)) {
      throw new TypeError("Invalid transaction data");
    }

    let source = transaction;

    if (this.isObject(transaction.transaction)) {
      source = transaction.transaction;
    } else if (this.isObject(transaction.data)) {
      source = transaction.data;
    }

    const hash =
      source.hash ??
      source.transactionHash ??
      source.txHash ??
      source.txid ??
      source.id ??
      null;

    return {
      ...source,

      hash,

      from:
        source.from ??
        source.sender ??
        source.fromAddress ??
        null,

      to:
        source.to ??
        source.recipient ??
        source.toAddress ??
        null,

      // Never convert financial values to Number.
      value:
        source.value ??
        source.amount ??
        null,

      fee:
        source.fee ??
        source.gasFee ??
        null,

      nonce: this.toNumber(source.nonce),

      gasLimit: this.toNumber(source.gasLimit),

      gasUsed: this.toNumber(source.gasUsed),

      blockHeight: this.toNumber(
        source.blockHeight ??
        source.blockNumber ??
        source.height
      ),

      timestamp:
        source.timestamp ??
        source.time ??
        null,

      status:
        source.status ??
        "unknown"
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

    const containers = [
      response,
      response.data
    ];

    for (const container of containers) {
      if (!this.isObject(container)) {
        continue;
      }

      for (const key of [
        "transactions",
        "items",
        "results"
      ]) {
        if (Array.isArray(container[key])) {
          return container[key];
        }
      }
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    return [];
  }

  // --------------------------------------------------
  // Cache
  // --------------------------------------------------

  static _cacheKey(hash) {
    return `tx:${String(hash)}`;
  }

  static _touchCache(key, transaction) {
    this.cache.delete(key);
    this.cache.set(key, transaction);
  }

  static _trimCache() {
    const limit = this.maxCacheSize;

    while (this.cache.size > limit) {
      const oldestKey = this.cache.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.cache.delete(oldestKey);
    }
  }

  static cacheTransaction(transaction) {
    const normalized = this.normalize(transaction);

    const identifier = this.normalizeIdentifier(
      normalized.hash
    );

    if (identifier !== null) {
      normalized.hash = identifier;

      const key = this._cacheKey(identifier);

      this._touchCache(key, normalized);

      this._trimCache();
    }

    return normalized;
  }

  static getCached(hash) {
    const identifier = this.normalizeIdentifier(hash);

    if (identifier === null) {
      return null;
    }

    const key = this._cacheKey(identifier);

    if (!this.cache.has(key)) {
      return null;
    }

    const transaction = this.cache.get(key);

    this._touchCache(key, transaction);

    return transaction;
  }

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
  // Load transactions
  // --------------------------------------------------

  static async load(options = {}) {
    if (!this.isObject(options)) {
      throw new TypeError(
        "Load options must be an object"
      );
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

        this._assertMethod(api, "getTransactions");

        const response = await api.getTransactions(options);

        const result = this.extractList(response);

        const normalized = result.map((transaction) =>
          this.cacheTransaction(transaction)
        );

        // Only the latest request can replace visible state.
        if (sequence === this._loadSequence) {
          this.transactions = normalized;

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
  // Get transaction
  // --------------------------------------------------

  static async get(hash, options = {}) {
    const identifier = this.normalizeIdentifier(hash);

    if (identifier === null) {
      throw new TypeError(
        "Transaction hash is required"
      );
    }

    if (!this.isObject(options)) {
      throw new TypeError(
        "Get options must be an object"
      );
    }

    if (!options.force) {
      const cached = this.getCached(identifier);

      if (cached) {
        return cached;
      }

      if (this._getPromises.has(identifier)) {
        return this._getPromises.get(identifier);
      }
    }

    const api = this.API();

    this._assertMethod(api, "getTransaction");

    const request = (async () => {
      try {
        const response = await api.getTransaction(
          identifier,
          options
        );

        if (!this.isObject(response)) {
          throw new TypeError(
            "ChainAPI returned an invalid transaction response"
          );
        }

        return this.cacheTransaction(response);
      } finally {
        if (
          this._getPromises.get(identifier) === request
        ) {
          this._getPromises.delete(identifier);
        }
      }
    })();

    if (!options.force) {
      this._getPromises.set(identifier, request);
    }

    return request;
  }

  // --------------------------------------------------
  // Submit transaction
  // --------------------------------------------------

  static async submit(transaction) {
    if (!this.isObject(transaction)) {
      throw new TypeError(
        "Transaction payload must be an object"
      );
    }

    if (this._submitPromise) {
      throw new Error(
        "A transaction submission is already in progress"
      );
    }

    this.submitting = true;
    this.error = null;

    this.emit();

    const request = (async () => {
      try {
        const api = this.API();

        this._assertMethod(
          api,
          "submitTransaction"
        );

        const response = await api.submitTransaction(
          transaction
        );

        // Do not assume every successful response
        // contains a transaction hash.
        if (this.isObject(response)) {
          let payload = response;

          if (this.isObject(response.transaction)) {
            payload = response.transaction;
          } else if (this.isObject(response.data)) {
            payload = response.data;
          }

          const identifier =
            payload.hash ??
            payload.transactionHash ??
            payload.txHash ??
            payload.txid ??
            payload.id ??
            null;

          if (identifier !== null) {
            this.cacheTransaction(payload);
          }
        }

        return response;
      } catch (error) {
        this.error = error;

        throw error;
      } finally {
        this._submitPromise = null;

        this.submitting = false;

        this.emit();
      }
    })();

    this._submitPromise = request;

    return request;
  }

  // --------------------------------------------------
  // Filtering
  // --------------------------------------------------

  static getByStatus(status) {
    if (
      typeof status !== "string" ||
      !status.trim()
    ) {
      throw new TypeError("Transaction status is required");
    }

    const normalizedStatus = status.trim().toLowerCase();

    return this.transactions.filter(
      (transaction) =>
        String(transaction.status).toLowerCase() ===
        normalizedStatus
    );
  }

  static getByAddress(address) {
    if (
      typeof address !== "string" ||
      !address.trim()
    ) {
      throw new TypeError("Address is required");
    }

    const normalizedAddress = address.trim().toLowerCase();

    return this.transactions.filter((transaction) => {
      const from = String(
        transaction.from ?? ""
      ).toLowerCase();

      const to = String(
        transaction.to ?? ""
      ).toLowerCase();

      return (
        from === normalizedAddress ||
        to === normalizedAddress
      );
    });
  }

  static getByBlockHeight(height) {
    const normalizedHeight = this.toNumber(height);

    if (normalizedHeight === null) {
      throw new TypeError(
        "A valid safe block height is required"
      );
    }

    return this.transactions.filter(
      (transaction) =>
        transaction.blockHeight === normalizedHeight
    );
  }

  // --------------------------------------------------
  // Reset
  // --------------------------------------------------

  static clearCache() {
    this.cache.clear();

    this.transactions = [];

    this.lastUpdated = null;
    this.error = null;

    this.emit();
  }

  static reset() {
    this._loadSequence++;

    this.cache.clear();

    this.transactions = [];

    this.loading = false;
    this.submitting = false;

    this.error = null;
    this.lastUpdated = null;

    this._loadPromise = null;
    this._submitPromise = null;

    this._activeLoads = 0;

    this._getPromises.clear();

    this.emit();
  }
}

// --------------------------------------------------
// Exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainTransaction = ChainTransaction;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainTransaction;
}
