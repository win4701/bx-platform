
"use strict";

class ChainMempool {
  static version = "4.2.0";

  static transactions = new Map();
  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

  static statistics = {
    size: 0,
    pending: 0,
    totalFees: null,
    totalValue: null
  };

  static requestSequence = 0;
  static activeRequest = null;
  static destroyed = false;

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

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : null;
  }

  static normalizeHash(value) {
    if (
      value === null ||
      value === undefined
    ) {
      return null;
    }

    const hash = String(value).trim();

    return hash.length > 0
      ? hash
      : null;
  }

  static cloneTransaction(transaction) {
    if (!this.isObject(transaction)) {
      return transaction;
    }

    return { ...transaction };
  }

  static cloneTransactions(transactions) {
    return transactions.map((transaction) =>
      this.cloneTransaction(transaction)
    );
  }

  static extractSource(transaction) {
    if (!this.isObject(transaction)) {
      throw new TypeError("Invalid mempool transaction");
    }

    let source = transaction;

    if (this.isObject(source.transaction)) {
      source = source.transaction;
    } else if (this.isObject(source.data)) {
      source = source.data;
    }

    return source;
  }

  // --------------------------------------------------
  // Transaction normalization
  // --------------------------------------------------

  static normalize(transaction) {
    const source = this.extractSource(transaction);

    const hash = this.normalizeHash(
      source.hash ??
      source.transactionHash ??
      source.txHash ??
      source.txid ??
      source.id
    );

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

      // Keep monetary values in their original representation.
      // Never convert token amounts or fees to Number here.
      value:
        source.value ??
        source.amount ??
        null,

      fee:
        source.fee ??
        source.gasFee ??
        null,

      nonce: this.toNumber(source.nonce),

      timestamp:
        source.timestamp ??
        source.time ??
        null,

      status:
        source.status ??
        "pending"
    };
  }

  // --------------------------------------------------
  // Response extraction
  // --------------------------------------------------

  static extractTransactions(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!this.isObject(response)) {
      return [];
    }

    const candidates = [
      response.transactions,
      response.pendingTransactions,
      response.mempool,
      response.items,
      response.data
    ];

    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate;
      }

      if (this.isObject(candidate)) {
        const nested = this.extractTransactions(candidate);

        if (nested.length > 0) {
          return nested;
        }
      }
    }

    return [];
  }

  static extractStatistics(response) {
    if (!this.isObject(response)) {
      return {};
    }

    if (this.isObject(response.statistics)) {
      return response.statistics;
    }

    if (this.isObject(response.stats)) {
      return response.stats;
    }

    if (this.isObject(response.data)) {
      return this.extractStatistics(response.data);
    }

    return response;
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        const result = listener(state);

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch((error) => {
            this.error = error;
          });
        }
      } catch (error) {
        this.error = error;
      }
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  static getState() {
    return {
      transactions: this.getAll(),
      loading: this.loading,
      error: this.error
        ? this.getErrorMessage(this.error)
        : null,
      lastUpdated: this.lastUpdated,
      statistics: this.getStatistics()
    };
  }

  static getErrorMessage(error) {
    return error && typeof error.message === "string"
      ? error.message
      : String(error || "Unknown error");
  }

  // --------------------------------------------------
  // Load
  // --------------------------------------------------

  static async load(options = {}) {
    if (
      !this.isObject(options)
    ) {
      throw new TypeError("Load options must be an object");
    }

    if (this.destroyed) {
      this.destroyed = false;
    }

    const force = options.force === true;

    if (
      this.activeRequest &&
      !force
    ) {
      return this.activeRequest.promise;
    }

    const sequence = ++this.requestSequence;

    const apiOptions = { ...options };
    delete apiOptions.force;

    this.loading = true;
    this.error = null;

    this.emit();

    const request = {
      sequence,
      promise: null
    };

    request.promise = this.loadInternal(
      apiOptions,
      sequence
    );

    this.activeRequest = request;

    try {
      return await request.promise;
    } finally {
      if (this.activeRequest === request) {
        this.activeRequest = null;
        this.loading = false;
        this.emit();
      }
    }
  }

  static async loadInternal(options, sequence) {
    try {
      const api = this.API();

      if (typeof api.getMempool !== "function") {
        throw new Error(
          "ChainAPI must implement getMempool()"
        );
      }

      const response = await api.getMempool(options);

      // Ignore data from superseded requests.
      if (
        sequence !== this.requestSequence ||
        this.destroyed
      ) {
        throw new Error("Mempool request was superseded");
      }

      const rawTransactions = this.extractTransactions(response);
      const next = new Map();

      for (const item of rawTransactions) {
        const transaction = this.normalize(item);

        if (!transaction.hash) {
          continue;
        }

        next.set(transaction.hash, transaction);
      }

      // Commit only after the complete response is normalized.
      this.transactions = next;

      this.updateStatistics(response);

      this.lastUpdated = new Date().toISOString();
      this.error = null;

      this.emit();

      return this.getAll();
    } catch (error) {
      if (sequence === this.requestSequence) {
        this.error = error;
        this.emit();
      }

      throw error;
    }
  }

  // --------------------------------------------------
  // Refresh
  // --------------------------------------------------

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Statistics
  // --------------------------------------------------

  static updateStatistics(response = {}) {
    const source = this.extractStatistics(response);

    const size = this.toNumber(
      source.size ??
      source.count ??
      source.pendingCount ??
      source.transactionCount
    );

    const pending = this.toNumber(
      source.pending ??
      source.pendingTransactions
    );

    this.statistics = {
      size: size ?? this.transactions.size,

      pending: pending ?? this.transactions.size,

      // Preserve exact representation.
      totalFees:
        source.totalFees ??
        source.fees ??
        null,

      totalValue:
        source.totalValue ??
        source.value ??
        null
    };
  }

  static getStatistics() {
    return {
      ...this.statistics,
      size: this.transactions.size
    };
  }

  // --------------------------------------------------
  // Transaction lookup
  // --------------------------------------------------

  static async get(hash) {
    const key = this.normalizeHash(hash);

    if (!key) {
      throw new TypeError("Transaction hash is required");
    }

    return this.cloneTransaction(
      this.transactions.get(key) ?? null
    );
  }

  static getAll() {
    return this.cloneTransactions(
      Array.from(this.transactions.values())
    );
  }

  static getPending() {
    return this.getAll().filter(
      (transaction) =>
        String(transaction.status).toLowerCase() === "pending"
    );
  }

  static getByAddress(address) {
    if (
      typeof address !== "string" ||
      !address.trim()
    ) {
      throw new TypeError("Address is required");
    }

    const target = address.trim();

    return this.getAll().filter(
      (transaction) =>
        transaction.from === target ||
        transaction.to === target
    );
  }

  static getBySender(address) {
    if (
      typeof address !== "string" ||
      !address.trim()
    ) {
      throw new TypeError("Sender address is required");
    }

    const target = address.trim();

    return this.getAll().filter(
      (transaction) =>
        transaction.from === target
    );
  }

  static getByRecipient(address) {
    if (
      typeof address !== "string" ||
      !address.trim()
    ) {
      throw new TypeError("Recipient address is required");
    }

    const target = address.trim();

    return this.getAll().filter(
      (transaction) =>
        transaction.to === target
    );
  }

  static getByStatus(status) {
    if (
      typeof status !== "string" ||
      !status.trim()
    ) {
      throw new TypeError("Status is required");
    }

    const target = status.trim().toLowerCase();

    return this.getAll().filter(
      (transaction) =>
        String(transaction.status).toLowerCase() === target
    );
  }

  // --------------------------------------------------
  // Basic queries
  // --------------------------------------------------

  static getSize() {
    return this.transactions.size;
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

  static has(hash) {
    const key = this.normalizeHash(hash);

    return key
      ? this.transactions.has(key)
      : false;
  }

  // --------------------------------------------------
  // Manual transaction operations
  // --------------------------------------------------

  static add(transaction) {
    const normalized = this.normalize(transaction);

    if (!normalized.hash) {
      throw new Error(
        "Cannot add mempool transaction without hash"
      );
    }

    this.transactions.set(
      normalized.hash,
      normalized
    );

    this.updateLocalStatistics();
    this.emit();

    return this.cloneTransaction(normalized);
  }

  static remove(hash) {
    const key = this.normalizeHash(hash);

    if (!key) {
      throw new TypeError("Transaction hash is required");
    }

    const removed = this.transactions.delete(key);

    if (removed) {
      this.updateLocalStatistics();
      this.emit();
    }

    return removed;
  }

  static updateLocalStatistics() {
    const pending = this.getPending().length;

    this.statistics = {
      ...this.statistics,
      size: this.transactions.size,
      pending
    };
  }

  // --------------------------------------------------
  // Cache management
  // --------------------------------------------------

  static clear() {
    // Invalidate all outstanding requests.
    ++this.requestSequence;

    this.activeRequest = null;
    this.loading = false;

    this.transactions.clear();

    this.error = null;
    this.lastUpdated = null;

    this.statistics = {
      size: 0,
      pending: 0,
      totalFees: null,
      totalValue: null
    };

    this.emit();

    return true;
  }

  static reset() {
    this.clear();

    return true;
  }

  static destroy(options = {}) {
    this.clear();

    this.destroyed = true;

    if (options.preserveListeners !== true) {
      this.listeners.clear();
    }

    return true;
  }

  static getInfo() {
    return {
      version: this.version,
      size: this.transactions.size,
      loading: this.loading,
      hasError: Boolean(this.error),
      lastUpdated: this.lastUpdated,
      activeRequest: Boolean(this.activeRequest),
      listeners: this.listeners.size,
      destroyed: this.destroyed
    };
  }
}

// Browser global.
if (typeof window !== "undefined") {
  window.ChainMempool = ChainMempool;
}

// CommonJS.
if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainMempool;
}
