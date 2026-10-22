
"use strict";

class ChainMempool {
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
        console.error("[ChainMempool] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      transactions: this.getAll(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      statistics: { ...this.statistics }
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
      throw new TypeError("Invalid mempool transaction");
    }

    const source = transaction.transaction ?? transaction.data ?? transaction;

    return {
      ...source,
      hash:
        source.hash ??
        source.transactionHash ??
        source.txHash ??
        source.id ??
        null,
      from: source.from ?? source.sender ?? source.fromAddress ?? null,
      to: source.to ?? source.recipient ?? source.toAddress ?? null,
      value: source.value ?? source.amount ?? null,
      fee: source.fee ?? source.gasFee ?? null,
      nonce: this.toNumber(source.nonce),
      timestamp: source.timestamp ?? source.time ?? null,
      status: source.status ?? "pending"
    };
  }

  static extractTransactions(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of [
      "transactions",
      "pendingTransactions",
      "mempool",
      "items",
      "data"
    ]) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
    }

    return [];
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.getAll();
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getMempool !== "function") {
        throw new Error("ChainAPI must implement getMempool()");
      }

      const response = await api.getMempool(options);
      const transactions = this.extractTransactions(response);
      const next = new Map();

      for (const item of transactions) {
        const transaction = this.normalize(item);

        if (transaction.hash !== null) {
          next.set(String(transaction.hash), transaction);
        }
      }

      this.transactions = next;
      this.updateStatistics(response);
      this.lastUpdated = new Date().toISOString();

      return this.getAll();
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

  static updateStatistics(response = {}) {
    const source =
      response && typeof response === "object" && !Array.isArray(response)
        ? response.statistics ?? response.stats ?? response
        : {};

    this.statistics = {
      size:
        this.toNumber(
          source.size ??
          source.count ??
          source.pendingCount ??
          source.transactionCount
        ) ?? this.transactions.size,
      pending:
        this.toNumber(source.pending ?? source.pendingTransactions) ??
        this.transactions.size,
      totalFees: source.totalFees ?? source.fees ?? null,
      totalValue: source.totalValue ?? source.value ?? null
    };
  }

  static async get(hash) {
    if (hash === undefined || hash === null || String(hash).trim() === "") {
      throw new TypeError("Transaction hash is required");
    }

    return this.transactions.get(String(hash)) ?? null;
  }

  static getAll() {
    return Array.from(this.transactions.values());
  }

  static getPending() {
    return this.getAll().filter(
      (transaction) =>
        String(transaction.status).toLowerCase() === "pending"
    );
  }

  static getByAddress(address) {
    if (typeof address !== "string" || !address.trim()) {
      throw new TypeError("Address is required");
    }

    const target = address.trim().toLowerCase();

    return this.getAll().filter(
      (transaction) =>
        String(transaction.from ?? "").toLowerCase() === target ||
        String(transaction.to ?? "").toLowerCase() === target
    );
  }

  static getBySender(address) {
    if (typeof address !== "string" || !address.trim()) {
      throw new TypeError("Sender address is required");
    }

    const target = address.trim().toLowerCase();

    return this.getAll().filter(
      (transaction) =>
        String(transaction.from ?? "").toLowerCase() === target
    );
  }

  static getSize() {
    return this.transactions.size;
  }

  static getStatistics() {
    return {
      ...this.statistics,
      size: this.transactions.size
    };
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
    return this.transactions.has(String(hash));
  }

  static clear() {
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
  }
}

if (typeof window !== "undefined") {
  window.ChainMempool = ChainMempool;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainMempool;
}
