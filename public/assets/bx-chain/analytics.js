
"use strict";

/**
 * ============================================================
 * BXS NETWORK - CHAIN ANALYTICS
 * Version: 4.2.0
 * ============================================================
 *
 * Improvements:
 * - Request deduplication and stale-response protection
 * - Safe integer handling for blockchain counters
 * - Raw values preserved for large integer metrics
 * - Defensive cloning of returned data
 * - Bounded historical snapshots
 * - Safer time-series normalization
 * - Async listener error isolation
 * - Reset invalidates pending requests
 * - CommonJS and browser support
 *
 * Notes:
 * - This module does not verify blockchain data cryptographically.
 * - API compatibility must be confirmed against api.js.
 * ============================================================
 */

class ChainAnalytics {
  static VERSION = "4.2.0";

  static MAX_HISTORY = 500;

  static data = null;
  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();
  static history = new Map();

  static requestSequence = 0;
  static activeRequest = null;
  static destroyed = false;

  // ----------------------------------------------------------
  // API
  // ----------------------------------------------------------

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

  // ----------------------------------------------------------
  // GENERAL HELPERS
  // ----------------------------------------------------------

  static isObject(value) {
    return value !== null && typeof value === "object";
  }

  static clone(value, seen = new WeakMap()) {
    if (value === null || typeof value !== "object") {
      return value;
    }

    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch (_) {
        // Continue with fallback.
      }
    }

    if (seen.has(value)) {
      return seen.get(value);
    }

    if (value instanceof Date) {
      return new Date(value.getTime());
    }

    if (value instanceof Map) {
      const result = new Map();
      seen.set(value, result);

      for (const [key, item] of value.entries()) {
        result.set(
          this.clone(key, seen),
          this.clone(item, seen)
        );
      }

      return result;
    }

    if (value instanceof Set) {
      const result = new Set();
      seen.set(value, result);

      for (const item of value.values()) {
        result.add(this.clone(item, seen));
      }

      return result;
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

    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      throw new TypeError(
        "Unsupported object type in analytics data"
      );
    }

    const result = Object.create(prototype);
    seen.set(value, result);

    for (const key of Object.keys(value)) {
      result[key] = this.clone(value[key], seen);
    }

    return result;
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
      typeof value === "bigint" &&
      (
        value > BigInt(Number.MAX_SAFE_INTEGER) ||
        value < BigInt(Number.MIN_SAFE_INTEGER)
      )
    ) {
      return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : null;
  }

  /**
   * Preserve integer values as strings.
   * Avoid Number precision loss for blockchain counters.
   */
  static toRawInteger(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    if (typeof value === "bigint") {
      return value >= BigInt(0)
        ? value.toString()
        : null;
    }

    if (typeof value === "number") {
      if (
        !Number.isSafeInteger(value) ||
        value < 0
      ) {
        return null;
      }

      return String(value);
    }

    if (typeof value === "string") {
      const normalized = value.trim();

      if (!/^\d+$/.test(normalized)) {
        return null;
      }

      try {
        return BigInt(normalized).toString();
      } catch (_) {
        return null;
      }
    }

    return null;
  }

  static toSafeInteger(value) {
    const raw = this.toRawInteger(value);

    if (raw === null) {
      return null;
    }

    const number = Number(raw);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static firstDefined(...values) {
    return values.find(
      (value) => value !== undefined && value !== null
    );
  }

  static normalizeCount(value) {
    const raw = this.toRawInteger(value);

    if (raw === null) {
      return {
        raw: null,
        value: null
      };
    }

    return {
      raw,
      value: this.toSafeInteger(raw)
    };
  }

  static normalizeDecimal(value) {
    const number = this.toNumber(value);

    if (number === null || number < 0) {
      return null;
    }

    return number;
  }

  // ----------------------------------------------------------
  // RESPONSE EXTRACTION
  // ----------------------------------------------------------

  static extractSource(response) {
    if (!this.isObject(response)) {
      throw new TypeError(
        "Invalid blockchain analytics response"
      );
    }

    let source = response;

    for (let depth = 0; depth < 4; depth++) {
      if (!this.isObject(source)) {
        break;
      }

      const nested = this.firstDefined(
        source.analytics,
        source.data
      );

      if (!this.isObject(nested) || nested === source) {
        break;
      }

      source = nested;
    }

    if (!this.isObject(source)) {
      throw new TypeError("Analytics data is missing");
    }

    return source;
  }

  // ----------------------------------------------------------
  // TIME SERIES
  // ----------------------------------------------------------

  static normalizeSeries(series) {
    if (!Array.isArray(series)) {
      return [];
    }

    return series
      .filter((item) => this.isObject(item))
      .map((item) => {
        const height = this.normalizeCount(
          this.firstDefined(
            item.height,
            item.blockHeight
          )
        );

        return {
          ...this.clone(item),

          timestamp: this.firstDefined(
            item.timestamp,
            item.time,
            item.date
          ) ?? null,

          value: this.toNumber(
            this.firstDefined(
              item.value,
              item.count,
              item.y
            )
          ),

          height: height.value,
          heightRaw: height.raw
        };
      });
  }

  // ----------------------------------------------------------
  // NORMALIZATION
  // ----------------------------------------------------------

  static normalize(response) {
    const source = this.extractSource(response);

    const height = this.normalizeCount(
      this.firstDefined(
        source.height,
        source.blockHeight,
        source.latestHeight
      )
    );

    const blockCount = this.normalizeCount(
      this.firstDefined(
        source.blockCount,
        source.blocksCount,
        source.totalBlocks
      )
    );

    const transactionCount = this.normalizeCount(
      this.firstDefined(
        source.transactionCount,
        source.transactionsCount,
        source.totalTransactions
      )
    );

    const pendingTransactions = this.normalizeCount(
      this.firstDefined(
        source.pendingTransactions,
        source.pendingCount,
        source.mempoolSize
      )
    );

    const validatorCount = this.normalizeCount(
      this.firstDefined(
        source.validatorCount,
        source.validatorsCount,
        source.totalValidators
      )
    );

    const activeValidators = this.normalizeCount(
      this.firstDefined(
        source.activeValidators,
        source.activeValidatorCount
      )
    );

    const peerCount = this.normalizeCount(
      this.firstDefined(
        source.peerCount,
        source.peersCount,
        source.totalPeers
      )
    );

    return {
      ...this.clone(source),

      // Safe numeric values.
      height: height.value,
      blockCount: blockCount.value,
      transactionCount: transactionCount.value,
      pendingTransactions: pendingTransactions.value,
      validatorCount: validatorCount.value,
      activeValidators: activeValidators.value,
      peerCount: peerCount.value,

      // Exact integer values.
      heightRaw: height.raw,
      blockCountRaw: blockCount.raw,
      transactionCountRaw: transactionCount.raw,
      pendingTransactionsRaw: pendingTransactions.raw,
      validatorCountRaw: validatorCount.raw,
      activeValidatorsRaw: activeValidators.raw,
      peerCountRaw: peerCount.raw,

      // Performance metrics.
      transactionsPerSecond: this.normalizeDecimal(
        this.firstDefined(
          source.transactionsPerSecond,
          source.tps
        )
      ),

      averageBlockTime: this.normalizeDecimal(
        this.firstDefined(
          source.averageBlockTime,
          source.avgBlockTime
        )
      ),

      // Financial metrics remain unconverted.
      averageTransactionFee:
        this.clone(
          this.firstDefined(
            source.averageTransactionFee,
            source.avgTransactionFee
          ) ?? null
        ),

      totalFees: this.clone(source.totalFees ?? null),

      totalSupply: this.clone(
        this.firstDefined(
          source.totalSupply,
          source.supply
        ) ?? null
      ),

      // Charts.
      blockTimeSeries: this.normalizeSeries(
        this.firstDefined(
          source.blockTimeSeries,
          source.blockTimes
        )
      ),

      transactionSeries: this.normalizeSeries(
        this.firstDefined(
          source.transactionSeries,
          source.transactionsOverTime
        )
      ),

      tpsSeries: this.normalizeSeries(
        this.firstDefined(
          source.tpsSeries,
          source.transactionsPerSecondHistory
        )
      ),

      timestamp: this.firstDefined(
        source.timestamp,
        source.updatedAt,
        source.lastUpdated
      ) ?? null
    };
  }

  // ----------------------------------------------------------
  // EVENTS
  // ----------------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.destroyed = false;
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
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
            this.reportListenerError(error);
          });
        }
      } catch (error) {
        this.reportListenerError(error);
      }
    }
  }

  static reportListenerError(error) {
    if (typeof console !== "undefined" && console.error) {
      console.error(
        "[ChainAnalytics] Listener error:",
        error
      );
    }
  }

  // ----------------------------------------------------------
  // STATE
  // ----------------------------------------------------------

  static getState() {
    return {
      data: this.clone(this.data),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      history: this.getHistory()
    };
  }

  static get() {
    return this.clone(this.data);
  }

  static getMetric(name) {
    if (
      typeof name !== "string" ||
      !name.trim()
    ) {
      throw new TypeError("Metric name is required");
    }

    return this.clone(
      this.data?.[name] ?? null
    );
  }

  // ----------------------------------------------------------
  // LOADING
  // ----------------------------------------------------------

  static async load(options = {}) {
    if (!this.isObject(options) || Array.isArray(options)) {
      throw new TypeError("Options must be an object");
    }

    this.destroyed = false;

    if (this.activeRequest && !options.force) {
      return this.activeRequest.promise;
    }

    const sequence = ++this.requestSequence;

    const request = {
      sequence,
      promise: null
    };

    this.activeRequest = request;
    this.loading = true;
    this.error = null;

    this.emit();

    request.promise = (async () => {
      try {
        const api = this.API();

        if (typeof api.getAnalytics !== "function") {
          throw new Error(
            "ChainAPI must implement getAnalytics()"
          );
        }

        // "force" is local client behavior, not an API parameter.
        const apiOptions = { ...options };
        delete apiOptions.force;

        const response = await api.getAnalytics(apiOptions);
        const normalized = this.normalize(response);

        // Ignore stale responses.
        if (sequence !== this.requestSequence) {
          return this.get();
        }

        this.data = normalized;
        this.lastUpdated = new Date().toISOString();

        this.recordSnapshot(normalized);

        return this.get();
      } catch (error) {
        if (sequence === this.requestSequence) {
          this.error = error;
        }

        throw error;
      } finally {
        if (
          this.activeRequest === request &&
          sequence === this.requestSequence
        ) {
          this.loading = false;
          this.activeRequest = null;
          this.emit();
        }
      }
    })();

    return request.promise;
  }

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // ----------------------------------------------------------
  // HISTORY
  // ----------------------------------------------------------

  static recordSnapshot(data = this.data) {
    if (!data) {
      return null;
    }

    const timestamp = new Date().toISOString();

    const snapshot = {
      timestamp,

      height: data.height,
      heightRaw: data.heightRaw,

      blockCount: data.blockCount,
      blockCountRaw: data.blockCountRaw,

      transactionCount: data.transactionCount,
      transactionCountRaw: data.transactionCountRaw,

      pendingTransactions: data.pendingTransactions,
      pendingTransactionsRaw: data.pendingTransactionsRaw,

      validatorCount: data.validatorCount,
      validatorCountRaw: data.validatorCountRaw,

      activeValidators: data.activeValidators,
      activeValidatorsRaw: data.activeValidatorsRaw,

      peerCount: data.peerCount,
      peerCountRaw: data.peerCountRaw,

      transactionsPerSecond: data.transactionsPerSecond,
      averageBlockTime: data.averageBlockTime
    };

    // Avoid timestamp key collisions.
    let key = timestamp;
    let suffix = 1;

    while (this.history.has(key)) {
      key = `${timestamp}#${suffix++}`;
    }

    this.history.set(key, snapshot);

    this.trimHistory();

    return this.clone(snapshot);
  }

  static trimHistory() {
    while (this.history.size > this.MAX_HISTORY) {
      const oldestKey = this.history.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.history.delete(oldestKey);
    }
  }

  static setHistoryLimit(limit) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100000
    ) {
      throw new RangeError(
        "History limit must be an integer between 1 and 100000"
      );
    }

    this.MAX_HISTORY = limit;
    this.trimHistory();

    this.emit();

    return this.MAX_HISTORY;
  }

  static getHistory() {
    return Array.from(
      this.history.values(),
      (snapshot) => this.clone(snapshot)
    );
  }

  static getLatestSnapshot() {
    const values = Array.from(this.history.values());

    return values.length
      ? this.clone(values[values.length - 1])
      : null;
  }

  static clearHistory() {
    this.history.clear();
    this.emit();

    return true;
  }

  // ----------------------------------------------------------
  // SERIES GETTERS
  // ----------------------------------------------------------

  static getTransactionSeries() {
    return this.clone(
      this.data?.transactionSeries ?? []
    );
  }

  static getBlockTimeSeries() {
    return this.clone(
      this.data?.blockTimeSeries ?? []
    );
  }

  static getTPSSeries() {
    return this.clone(
      this.data?.tpsSeries ?? []
    );
  }

  // ----------------------------------------------------------
  // ANALYTICS
  // ----------------------------------------------------------

  static getGrowth(metric, previousValue) {
    if (
      typeof metric !== "string" ||
      !metric.trim()
    ) {
      throw new TypeError("Metric name is required");
    }

    const currentValue = this.toNumber(
      this.data?.[metric]
    );

    const previous = this.toNumber(previousValue);

    if (
      currentValue === null ||
      previous === null ||
      previous === 0
    ) {
      return null;
    }

    return (
      (currentValue - previous) /
      Math.abs(previous)
    ) * 100;
  }

  static getGrowthFromSnapshot(metric, snapshot) {
    if (!snapshot || typeof snapshot !== "object") {
      return null;
    }

    return this.getGrowth(
      metric,
      snapshot[metric]
    );
  }

  static getSummary() {
    if (!this.data) {
      return null;
    }

    return {
      height: this.data.height,
      heightRaw: this.data.heightRaw,

      blocks: this.data.blockCount,
      blockCountRaw: this.data.blockCountRaw,

      transactions: this.data.transactionCount,
      transactionCountRaw: this.data.transactionCountRaw,

      pendingTransactions: this.data.pendingTransactions,
      pendingTransactionsRaw:
        this.data.pendingTransactionsRaw,

      validators: this.data.validatorCount,
      validatorCountRaw: this.data.validatorCountRaw,

      activeValidators: this.data.activeValidators,
      activeValidatorsRaw: this.data.activeValidatorsRaw,

      peers: this.data.peerCount,
      peerCountRaw: this.data.peerCountRaw,

      transactionsPerSecond:
        this.data.transactionsPerSecond,

      averageBlockTime: this.data.averageBlockTime,

      averageTransactionFee:
        this.clone(this.data.averageTransactionFee),

      totalFees: this.clone(this.data.totalFees),

      totalSupply: this.clone(this.data.totalSupply)
    };
  }

  // ----------------------------------------------------------
  // STATUS
  // ----------------------------------------------------------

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

  static getInfo() {
    return {
      version: this.VERSION,
      loaded: this.isLoaded(),
      loading: this.loading,
      hasError: this.error !== null,
      lastUpdated: this.lastUpdated,
      historySize: this.history.size,
      historyLimit: this.MAX_HISTORY,
      hasActiveRequest: this.activeRequest !== null,
      destroyed: this.destroyed
    };
  }

  // ----------------------------------------------------------
  // RESET / DESTROY
  // ----------------------------------------------------------

  static reset() {
    // Invalidate all pending requests.
    this.requestSequence++;

    this.activeRequest = null;

    this.data = null;
    this.loading = false;
    this.error = null;
    this.lastUpdated = null;

    this.history.clear();

    this.emit();

    return true;
  }

  static destroy() {
    this.reset();

    this.listeners.clear();
    this.destroyed = true;

    return true;
  }

  static initialize() {
    this.destroyed = false;
    return true;
  }
}

// ------------------------------------------------------------
// GLOBAL EXPORT
// ------------------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainAnalytics = ChainAnalytics;
}

if (
  typeof globalThis !== "undefined" &&
  typeof window === "undefined"
) {
  globalThis.ChainAnalytics = ChainAnalytics;
}

// ------------------------------------------------------------
// COMMONJS
// ------------------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainAnalytics;
}
