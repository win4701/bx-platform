
"use strict";

class ChainStatistics {
  static data = null;
  static loading = false;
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
        console.error("[ChainStatistics] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      data: this.data,
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalize(response) {
    if (!response || typeof response !== "object") {
      throw new TypeError("Invalid blockchain statistics response");
    }

    const source =
      response.statistics ??
      response.stats ??
      response.data ??
      response;

    if (!source || typeof source !== "object") {
      throw new TypeError("Statistics data is missing");
    }

    return {
      ...source,

      height: this.toNumber(
        source.height ??
        source.blockHeight ??
        source.latestHeight
      ),

      blockCount: this.toNumber(
        source.blockCount ??
        source.blocksCount ??
        source.totalBlocks
      ),

      transactionCount: this.toNumber(
        source.transactionCount ??
        source.transactionsCount ??
        source.totalTransactions
      ),

      pendingTransactions: this.toNumber(
        source.pendingTransactions ??
        source.pendingCount ??
        source.mempoolSize
      ),

      validatorCount: this.toNumber(
        source.validatorCount ??
        source.validatorsCount ??
        source.totalValidators
      ),

      activeValidators: this.toNumber(
        source.activeValidators ??
        source.activeValidatorCount
      ),

      peerCount: this.toNumber(
        source.peerCount ??
        source.peersCount ??
        source.totalPeers
      ),

      finalizedHeight: this.toNumber(
        source.finalizedHeight ??
        source.finalized_height
      ),

      averageBlockTime: this.toNumber(
        source.averageBlockTime ??
        source.avgBlockTime
      ),

      transactionsPerSecond: this.toNumber(
        source.transactionsPerSecond ??
        source.tps
      ),

      totalSupply:
        source.totalSupply ??
        source.supply ??
        null,

      circulatingSupply:
        source.circulatingSupply ??
        source.circulating_supply ??
        null,

      lastUpdated:
        source.lastUpdated ??
        source.updatedAt ??
        source.timestamp ??
        null
    };
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.data;
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getStatistics !== "function") {
        throw new Error("ChainAPI must implement getStatistics()");
      }

      const response = await api.getStatistics(options);

      this.data = this.normalize(response);
      this.lastUpdated = new Date().toISOString();

      return this.data;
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

  static get() {
    return this.data;
  }

  static getMetric(name) {
    if (typeof name !== "string" || !name.trim()) {
      throw new TypeError("Metric name is required");
    }

    return this.data?.[name] ?? null;
  }

  static getHeight() {
    return this.data?.height ?? null;
  }

  static getBlockCount() {
    return this.data?.blockCount ?? null;
  }

  static getTransactionCount() {
    return this.data?.transactionCount ?? null;
  }

  static getPendingTransactions() {
    return this.data?.pendingTransactions ?? null;
  }

  static getValidatorCount() {
    return this.data?.validatorCount ?? null;
  }

  static getActiveValidators() {
    return this.data?.activeValidators ?? null;
  }

  static getPeerCount() {
    return this.data?.peerCount ?? null;
  }

  static getFinalizedHeight() {
    return this.data?.finalizedHeight ?? null;
  }

  static getAverageBlockTime() {
    return this.data?.averageBlockTime ?? null;
  }

  static getTransactionsPerSecond() {
    return this.data?.transactionsPerSecond ?? null;
  }

  static getTotalSupply() {
    return this.data?.totalSupply ?? null;
  }

  static getCirculatingSupply() {
    return this.data?.circulatingSupply ?? null;
  }

  static getSummary() {
    if (!this.data) {
      return null;
    }

    return {
      height: this.data.height,
      blocks: this.data.blockCount,
      transactions: this.data.transactionCount,
      pendingTransactions: this.data.pendingTransactions,
      validators: this.data.validatorCount,
      activeValidators: this.data.activeValidators,
      peers: this.data.peerCount,
      finalizedHeight: this.data.finalizedHeight,
      averageBlockTime: this.data.averageBlockTime,
      transactionsPerSecond: this.data.transactionsPerSecond
    };
  }

  static isLoaded() {
    return this.data !== null;
  }

  static isLoading() {
    return this.loading;
  }

  static getError() {
    return this.error;
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static reset() {
    this.data = null;
    this.loading = false;
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainStatistics = ChainStatistics;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainStatistics;
}
