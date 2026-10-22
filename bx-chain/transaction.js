
"use strict";

class ChainTransaction {
  static cache = new Map();
  static transactions = [];
  static loading = false;
  static submitting = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();

  static API() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit() {
    const state = this.getState();

    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (error) {
        console.error("[ChainTransaction] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      transactions: [...this.transactions],
      loading: this.loading,
      submitting: this.submitting,
      error: this.error,
      lastUpdated: this.lastUpdated,
      cachedTransactions: this.cache.size
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalize(transaction) {
    if (!transaction || typeof transaction !== "object") {
      throw new TypeError("Invalid transaction data");
    }

    const source = transaction.transaction ?? transaction.data ?? transaction;

    const hash =
      source.hash ??
      source.transactionHash ??
      source.txHash ??
      source.id ??
      null;

    return {
      ...source,
      hash,
      from: source.from ?? source.sender ?? source.fromAddress ?? null,
      to: source.to ?? source.recipient ?? source.toAddress ?? null,
      value: source.value ?? source.amount ?? null,
      nonce: this.toNumber(source.nonce),
      fee: source.fee ?? source.gasFee ?? null,
      gasLimit: this.toNumber(source.gasLimit),
      gasUsed: this.toNumber(source.gasUsed),
      blockHeight: this.toNumber(
        source.blockHeight ?? source.blockNumber ?? source.height
      ),
      timestamp: source.timestamp ?? source.time ?? null,
      status: source.status ?? "unknown"
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of ["transactions", "items", "data", "results"]) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
    }

    return [];
  }

  static cacheTransaction(transaction) {
    const normalized = this.normalize(transaction);

    if (normalized.hash !== null) {
      this.cache.set(String(normalized.hash), normalized);
    }

    return normalized;
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.transactions;
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getTransactions !== "function") {
        throw new Error("ChainAPI must implement getTransactions()");
      }

      const response = await api.getTransactions(options);

      this.transactions = this.extractList(response).map((transaction) =>
        this.cacheTransaction(transaction)
      );

      this.lastUpdated = new Date().toISOString();

      return [...this.transactions];
    } catch (error) {
      this.error = error;
      throw error;
    } finally {
      this.loading = false;
      this.emit();
    }
  }

  static async refresh(options = {}) {
    return this.load({ ...options, force: true });
  }

  static async get(hash, options = {}) {
    if (hash === undefined || hash === null || String(hash).trim() === "") {
      throw new TypeError("Transaction hash is required");
    }

    const key = String(hash).trim();

    if (!options.force && this.cache.has(key)) {
      return this.cache.get(key);
    }

    const api = this.API();

    if (typeof api.getTransaction === "function") {
      return this.cacheTransaction(await api.getTransaction(key));
    }

    if (typeof api.request === "function") {
      return this.cacheTransaction(
        await api.request("GET", `/transactions/${encodeURIComponent(key)}`)
      );
    }

    throw new Error("ChainAPI must implement getTransaction()");
  }

  static async submit(transaction) {
    if (!transaction || typeof transaction !== "object") {
      throw new TypeError("Transaction payload must be an object");
    }

    if (this.submitting) {
      throw new Error("A transaction submission is already in progress");
    }

    this.submitting = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.submitTransaction !== "function") {
        throw new Error("ChainAPI must implement submitTransaction()");
      }

      const response = await api.submitTransaction(transaction);

      const payload =
        response?.transaction ??
        response?.data ??
        response;

      if (payload && typeof payload === "object") {
        const hasIdentifier =
          payload.hash !== undefined ||
          payload.transactionHash !== undefined ||
          payload.txHash !== undefined ||
          payload.id !== undefined;

        if (hasIdentifier) {
          this.cacheTransaction(payload);
        }
      }

      return response;
    } catch (error) {
      this.error = error;
      throw error;
    } finally {
      this.submitting = false;
      this.emit();
    }
  }

  static getCached(hash) {
    if (hash === undefined || hash === null) {
      return null;
    }

    return this.cache.get(String(hash)) ?? null;
  }

  static getAll() {
    return [...this.transactions];
  }

  static getByStatus(status) {
    return this.transactions.filter(
      (transaction) => transaction.status === status
    );
  }

  static getByAddress(address) {
    if (typeof address !== "string" || !address.trim()) {
      throw new TypeError("Address is required");
    }

    const normalizedAddress = address.trim().toLowerCase();

    return this.transactions.filter(
      (transaction) =>
        String(transaction.from ?? "").toLowerCase() === normalizedAddress ||
        String(transaction.to ?? "").toLowerCase() === normalizedAddress
    );
  }

  static getByBlockHeight(height) {
    const normalizedHeight = this.toNumber(height);

    if (normalizedHeight === null) {
      throw new TypeError("A valid block height is required");
    }

    return this.transactions.filter(
      (transaction) => transaction.blockHeight === normalizedHeight
    );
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

  static clearCache() {
    this.cache.clear();
    this.transactions = [];
    this.lastUpdated = null;
    this.error = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainTransaction = ChainTransaction;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainTransaction;
}
