
"use strict";

class ChainStatistics {
  static VERSION = "4.2.0";

  static data = null;
  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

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

    throw new Error(
      "ChainAPI is not initialized"
    );
  }

  // --------------------------------------------------
  // Utilities
  // --------------------------------------------------

  static isPlainObject(value) {
    if (
      value === null ||
      typeof value !== "object"
    ) {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
      prototype === Object.prototype ||
      prototype === null
    );
  }

  static clone(value) {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.clone(item));
    }

    if (this.isPlainObject(value)) {
      const result = Object.create(
        Object.getPrototypeOf(value)
      );

      for (const key of Object.keys(value)) {
        if (
          key === "__proto__" ||
          key === "constructor" ||
          key === "prototype"
        ) {
          continue;
        }

        result[key] = this.clone(value[key]);
      }

      return result;
    }

    return value;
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
      typeof value === "bigint" ||
      typeof value === "boolean"
    ) {
      return null;
    }

    if (
      typeof value === "string" &&
      !/^-?\d+(?:\.\d+)?$/.test(value.trim())
    ) {
      return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : null;
  }

  static toSafeInteger(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (typeof value === "bigint") {
      if (
        value > BigInt(Number.MAX_SAFE_INTEGER) ||
        value < BigInt(Number.MIN_SAFE_INTEGER)
      ) {
        return null;
      }

      return Number(value);
    }

    if (
      typeof value === "string" &&
      !/^-?\d+$/.test(value.trim())
    ) {
      return null;
    }

    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return null;
    }

    const number = Number(value);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static toRawInteger(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (typeof value === "bigint") {
      return value.toString();
    }

    if (typeof value === "number") {
      if (!Number.isSafeInteger(value)) {
        return null;
      }

      return String(value);
    }

    if (typeof value === "string") {
      const normalized = value.trim();

      return /^-?\d+$/.test(normalized)
        ? normalized
        : null;
    }

    return null;
  }

  static firstDefined(source, keys) {
    for (const key of keys) {
      const value = source[key];

      if (
        value !== undefined &&
        value !== null &&
        value !== ""
      ) {
        return value;
      }
    }

    return null;
  }

  static normalizeCount(source, keys) {
    const raw = this.toRawInteger(
      this.firstDefined(source, keys)
    );

    return {
      raw,
      value: raw === null
        ? null
        : this.toSafeInteger(raw)
    };
  }

  static normalizeDecimal(source, keys) {
    const raw = this.firstDefined(source, keys);

    return this.toNumber(raw);
  }

  // --------------------------------------------------
  // Response extraction
  // --------------------------------------------------

  static extractSource(response) {
    if (
      !response ||
      typeof response !== "object" ||
      Array.isArray(response)
    ) {
      throw new TypeError(
        "Invalid blockchain statistics response"
      );
    }

    let source = response;

    // Support common API response envelopes.
    for (let depth = 0; depth < 4; depth++) {
      if (!this.isPlainObject(source)) {
        break;
      }

      const nested =
        source.statistics ??
        source.stats ??
        source.data;

      if (
        !nested ||
        typeof nested !== "object" ||
        Array.isArray(nested) ||
        nested === source
      ) {
        break;
      }

      source = nested;
    }

    if (!this.isPlainObject(source)) {
      throw new TypeError(
        "Statistics data is missing or invalid"
      );
    }

    return source;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static normalize(response) {
    const source = this.extractSource(response);

    const height = this.normalizeCount(source, [
      "height",
      "blockHeight",
      "latestHeight"
    ]);

    const blockCount = this.normalizeCount(source, [
      "blockCount",
      "blocksCount",
      "totalBlocks"
    ]);

    const transactionCount = this.normalizeCount(source, [
      "transactionCount",
      "transactionsCount",
      "totalTransactions"
    ]);

    const pendingTransactions = this.normalizeCount(
      source,
      [
        "pendingTransactions",
        "pendingCount",
        "mempoolSize"
      ]
    );

    const validatorCount = this.normalizeCount(
      source,
      [
        "validatorCount",
        "validatorsCount",
        "totalValidators"
      ]
    );

    const activeValidators = this.normalizeCount(
      source,
      [
        "activeValidators",
        "activeValidatorCount"
      ]
    );

    const peerCount = this.normalizeCount(source, [
      "peerCount",
      "peersCount",
      "totalPeers"
    ]);

    const finalizedHeight = this.normalizeCount(
      source,
      [
        "finalizedHeight",
        "finalized_height"
      ]
    );

    const averageBlockTime = this.normalizeDecimal(
      source,
      [
        "averageBlockTime",
        "avgBlockTime"
      ]
    );

    const transactionsPerSecond =
      this.normalizeDecimal(source, [
        "transactionsPerSecond",
        "tps"
      ]);

    const normalized = {
      ...this.clone(source),

      height: height.value,
      heightRaw: height.raw,

      blockCount: blockCount.value,
      blockCountRaw: blockCount.raw,

      transactionCount: transactionCount.value,
      transactionCountRaw: transactionCount.raw,

      pendingTransactions: pendingTransactions.value,
      pendingTransactionsRaw: pendingTransactions.raw,

      validatorCount: validatorCount.value,
      validatorCountRaw: validatorCount.raw,

      activeValidators: activeValidators.value,
      activeValidatorsRaw: activeValidators.raw,

      peerCount: peerCount.value,
      peerCountRaw: peerCount.raw,

      finalizedHeight: finalizedHeight.value,
      finalizedHeightRaw: finalizedHeight.raw,

      averageBlockTime,
      transactionsPerSecond,

      totalSupply:
        this.firstDefined(source, [
          "totalSupply",
          "supply"
        ]),

      circulatingSupply:
        this.firstDefined(source, [
          "circulatingSupply",
          "circulating_supply"
        ]),

      lastUpdated:
        this.firstDefined(source, [
          "lastUpdated",
          "updatedAt",
          "timestamp"
        ])
    };

    return normalized;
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

    let active = true;

    return () => {
      if (!active) return false;

      active = false;

      return this.listeners.delete(listener);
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
            this.reportListenerError(error);
          });
        }
      } catch (error) {
        this.reportListenerError(error);
      }
    }
  }

  static reportListenerError(error) {
    if (typeof console !== "undefined") {
      console.error(
        "[ChainStatistics] Listener error:",
        error
      );
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  static getState() {
    return {
      data: this.data
        ? this.clone(this.data)
        : null,

      loading: this.loading,

      error: this.error
        ? {
            name: this.error.name || "Error",
            message:
              this.error.message ||
              String(this.error)
          }
        : null,

      lastUpdated: this.lastUpdated
    };
  }

  // --------------------------------------------------
  // Loading
  // --------------------------------------------------

  static async load(options = {}) {
    if (!this.isPlainObject(options)) {
      throw new TypeError(
        "Load options must be a plain object"
      );
    }

    const force = options.force === true;

    // Reuse an existing request unless forced.
    if (
      this.activeRequest &&
      !force
    ) {
      return this.activeRequest.promise;
    }

    const api = this.API();

    if (typeof api.getStatistics !== "function") {
      throw new Error(
        "ChainAPI must implement getStatistics()"
      );
    }

    const requestId = ++this.requestSequence;

    const requestOptions = {
      ...options
    };

    delete requestOptions.force;

    this.loading = true;
    this.error = null;

    this.emit();

    const request = {
      id: requestId,
      promise: null
    };

    this.activeRequest = request;

    request.promise = (async () => {
      try {
        const response = await api.getStatistics(
          requestOptions
        );

        const normalized = this.normalize(response);

        // Ignore responses from older requests.
        if (
          requestId !== this.requestSequence
        ) {
          return this.data
            ? this.clone(this.data)
            : null;
        }

        this.data = normalized;
        this.lastUpdated = new Date().toISOString();
        this.error = null;

        return this.clone(this.data);
      } catch (error) {
        if (
          requestId === this.requestSequence
        ) {
          this.error = error;
        }

        throw error;
      } finally {
        if (
          this.activeRequest === request
        ) {
          this.activeRequest = null;
          this.loading = false;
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

  // --------------------------------------------------
  // Data access
  // --------------------------------------------------

  static get() {
    return this.data
      ? this.clone(this.data)
      : null;
  }

  static getMetric(name) {
    if (
      typeof name !== "string" ||
      !name.trim()
    ) {
      throw new TypeError(
        "Metric name is required"
      );
    }

    if (!this.data) return null;

    const value = this.data[name];

    if (
      value !== null &&
      typeof value === "object"
    ) {
      return this.clone(value);
    }

    return value ?? null;
  }

  // --------------------------------------------------
  // Common metrics
  // --------------------------------------------------

  static getHeight() {
    return this.data?.height ?? null;
  }

  static getHeightRaw() {
    return this.data?.heightRaw ?? null;
  }

  static getBlockCount() {
    return this.data?.blockCount ?? null;
  }

  static getBlockCountRaw() {
    return this.data?.blockCountRaw ?? null;
  }

  static getTransactionCount() {
    return this.data?.transactionCount ?? null;
  }

  static getTransactionCountRaw() {
    return this.data?.transactionCountRaw ?? null;
  }

  static getPendingTransactions() {
    return this.data?.pendingTransactions ?? null;
  }

  static getPendingTransactionsRaw() {
    return this.data?.pendingTransactionsRaw ?? null;
  }

  static getValidatorCount() {
    return this.data?.validatorCount ?? null;
  }

  static getValidatorCountRaw() {
    return this.data?.validatorCountRaw ?? null;
  }

  static getActiveValidators() {
    return this.data?.activeValidators ?? null;
  }

  static getActiveValidatorsRaw() {
    return this.data?.activeValidatorsRaw ?? null;
  }

  static getPeerCount() {
    return this.data?.peerCount ?? null;
  }

  static getPeerCountRaw() {
    return this.data?.peerCountRaw ?? null;
  }

  static getFinalizedHeight() {
    return this.data?.finalizedHeight ?? null;
  }

  static getFinalizedHeightRaw() {
    return this.data?.finalizedHeightRaw ?? null;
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

  // --------------------------------------------------
  // Summary
  // --------------------------------------------------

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
      transactionCountRaw:
        this.data.transactionCountRaw,

      pendingTransactions:
        this.data.pendingTransactions,

      pendingTransactionsRaw:
        this.data.pendingTransactionsRaw,

      validators: this.data.validatorCount,
      activeValidators: this.data.activeValidators,

      peers: this.data.peerCount,

      finalizedHeight:
        this.data.finalizedHeight,

      finalizedHeightRaw:
        this.data.finalizedHeightRaw,

      averageBlockTime:
        this.data.averageBlockTime,

      transactionsPerSecond:
        this.data.transactionsPerSecond
    };
  }

  // --------------------------------------------------
  // Status
  // --------------------------------------------------

  static isLoaded() {
    return this.data !== null;
  }

  static isLoading() {
    return this.loading;
  }

  static hasError() {
    return this.error !== null;
  }

  static getError() {
    return this.error;
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getInfo() {
    return {
      version: this.VERSION,
      loaded: this.isLoaded(),
      loading: this.loading,
      hasError: this.hasError(),
      lastUpdated: this.lastUpdated,
      listenerCount: this.listeners.size,
      requestSequence: this.requestSequence
    };
  }

  // --------------------------------------------------
  // Reset
  // --------------------------------------------------

  static reset() {
    // Invalidate every pending request.
    this.requestSequence++;

    this.activeRequest = null;

    this.data = null;
    this.loading = false;
    this.error = null;
    this.lastUpdated = null;

    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Destroy
  // --------------------------------------------------

  static destroy() {
    this.reset();

    this.listeners.clear();

    this.destroyed = true;

    return true;
  }

  static initialize() {
    this.destroyed = false;
    return this;
  }
}

// --------------------------------------------------
// Environment exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainStatistics = ChainStatistics;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainStatistics;
}
