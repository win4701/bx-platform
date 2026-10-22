
"use strict";

class ChainAnalytics {
  static data = null;
  static loading = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();
  static history = new Map();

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
        console.error("[ChainAnalytics] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      data: this.data,
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      history: this.getHistory()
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
      throw new TypeError("Invalid blockchain analytics response");
    }

    const source =
      response.analytics ??
      response.data ??
      response;

    if (!source || typeof source !== "object") {
      throw new TypeError("Analytics data is missing");
    }

    return {
      ...source,

      height: this.toNumber(
        source.height ?? source.blockHeight ?? source.latestHeight
      ),

      blockCount: this.toNumber(
        source.blockCount ?? source.blocksCount ?? source.totalBlocks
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
        source.peerCount ?? source.peersCount ?? source.totalPeers
      ),

      transactionsPerSecond: this.toNumber(
        source.transactionsPerSecond ?? source.tps
      ),

      averageBlockTime: this.toNumber(
        source.averageBlockTime ?? source.avgBlockTime
      ),

      averageTransactionFee:
        source.averageTransactionFee ??
        source.avgTransactionFee ??
        null,

      totalFees: source.totalFees ?? null,
      totalSupply: source.totalSupply ?? source.supply ?? null,

      blockTimeSeries: this.normalizeSeries(
        source.blockTimeSeries ?? source.blockTimes
      ),

      transactionSeries: this.normalizeSeries(
        source.transactionSeries ?? source.transactionsOverTime
      ),

      tpsSeries: this.normalizeSeries(
        source.tpsSeries ?? source.transactionsPerSecondHistory
      ),

      timestamp:
        source.timestamp ??
        source.updatedAt ??
        source.lastUpdated ??
        null
    };
  }

  static normalizeSeries(series) {
    if (!Array.isArray(series)) {
      return [];
    }

    return series
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        ...item,
        timestamp: item.timestamp ?? item.time ?? item.date ?? null,
        value: this.toNumber(item.value ?? item.count ?? item.y),
        height: this.toNumber(item.height ?? item.blockHeight)
      }));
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

      if (typeof api.getAnalytics !== "function") {
        throw new Error("ChainAPI must implement getAnalytics()");
      }

      const response = await api.getAnalytics(options);
      const normalized = this.normalize(response);

      this.data = normalized;
      this.recordSnapshot(normalized);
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

  static recordSnapshot(data = this.data) {
    if (!data) {
      return null;
    }

    const timestamp = new Date().toISOString();

    const snapshot = {
      timestamp,
      height: data.height,
      blockCount: data.blockCount,
      transactionCount: data.transactionCount,
      pendingTransactions: data.pendingTransactions,
      validatorCount: data.validatorCount,
      activeValidators: data.activeValidators,
      peerCount: data.peerCount,
      transactionsPerSecond: data.transactionsPerSecond,
      averageBlockTime: data.averageBlockTime
    };

    this.history.set(timestamp, snapshot);
    return snapshot;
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

  static getTransactionSeries() {
    return [...(this.data?.transactionSeries ?? [])];
  }

  static getBlockTimeSeries() {
    return [...(this.data?.blockTimeSeries ?? [])];
  }

  static getTPSSeries() {
    return [...(this.data?.tpsSeries ?? [])];
  }

  static getHistory() {
    return Array.from(this.history.values());
  }

  static getLatestSnapshot() {
    const history = this.getHistory();
    return history[history.length - 1] ?? null;
  }

  static getGrowth(metric, previousValue) {
    const currentValue = this.toNumber(this.data?.[metric]);
    const previous = this.toNumber(previousValue);

    if (
      currentValue === null ||
      previous === null ||
      previous === 0
    ) {
      return null;
    }

    return ((currentValue - previous) / Math.abs(previous)) * 100;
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
      transactionsPerSecond: this.data.transactionsPerSecond,
      averageBlockTime: this.data.averageBlockTime,
      averageTransactionFee: this.data.averageTransactionFee,
      totalFees: this.data.totalFees,
      totalSupply: this.data.totalSupply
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

  static isLoaded() {
    return this.data !== null;
  }

  static clearHistory() {
    this.history.clear();
    this.emit();
  }

  static reset() {
    this.data = null;
    this.loading = false;
    this.error = null;
    this.lastUpdated = null;
    this.history.clear();
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainAnalytics = ChainAnalytics;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainAnalytics;
}
