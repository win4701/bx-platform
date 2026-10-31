
"use strict";

class ChainSynchronization {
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
    if (
      value === null ||
      value === undefined
    ) {
      return value;
    }

    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.clone(item));
    }

    if (this.isPlainObject(value)) {
      const result = Object.create(null);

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

  // --------------------------------------------------
  // Numeric normalization
  // --------------------------------------------------

  static toNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "boolean" ||
      typeof value === "bigint"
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

      return /^\d+$/.test(normalized)
        ? normalized
        : null;
    }

    return null;
  }

  static toSafeInteger(rawValue) {
    if (rawValue === null) {
      return null;
    }

    const number = Number(rawValue);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static normalizeHeight(value) {
    const raw = this.toRawInteger(value);

    return {
      raw,
      value: this.toSafeInteger(raw)
    };
  }

  // --------------------------------------------------
  // BigInt calculations
  // --------------------------------------------------

  static calculateRemaining(localRaw, networkRaw) {
    if (
      localRaw === null ||
      networkRaw === null
    ) {
      return null;
    }

    try {
      const local = BigInt(localRaw);
      const network = BigInt(networkRaw);

      if (network <= local) {
        return "0";
      }

      return (network - local).toString();
    } catch {
      return null;
    }
  }

  static calculateProgress(localRaw, networkRaw) {
    if (
      localRaw === null ||
      networkRaw === null
    ) {
      return null;
    }

    try {
      const local = BigInt(localRaw);
      const network = BigInt(networkRaw);

      if (network === 0n) {
        return local === 0n ? 100 : null;
      }

      if (local >= network) {
        return 100;
      }

      // Calculate using fixed-point integer arithmetic.
      // This avoids converting large heights directly to Number.
      const precision = 1000000n;

      const scaled =
        (local * 100n * precision) / network;

      return Number(scaled) / Number(precision);
    } catch {
      return null;
    }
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
        "Invalid synchronization response"
      );
    }

    let source = response;

    for (let depth = 0; depth < 4; depth++) {
      if (!this.isPlainObject(source)) {
        break;
      }

      const nested =
        source.synchronization ??
        source.sync ??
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
        "Synchronization data is missing or invalid"
      );
    }

    return source;
  }

  // --------------------------------------------------
  // Progress normalization
  // --------------------------------------------------

  static normalizeProgress(
    value,
    localRaw,
    networkRaw
  ) {
    const supplied = this.toNumber(value);

    if (supplied !== null) {
      return Math.min(
        100,
        Math.max(0, supplied)
      );
    }

    return this.calculateProgress(
      localRaw,
      networkRaw
    );
  }

  // --------------------------------------------------
  // Main normalization
  // --------------------------------------------------

  static normalize(response) {
    const source = this.extractSource(response);

    const local = this.normalizeHeight(
      this.firstDefined(source, [
        "localHeight",
        "currentHeight",
        "height"
      ])
    );

    const network = this.normalizeHeight(
      this.firstDefined(source, [
        "networkHeight",
        "targetHeight",
        "highestHeight"
      ])
    );

    const explicitRemaining = this.normalizeHeight(
      this.firstDefined(source, [
        "remainingBlocks",
        "blocksRemaining"
      ])
    );

    const remainingRaw =
      explicitRemaining.raw !== null
        ? explicitRemaining.raw
        : this.calculateRemaining(
            local.raw,
            network.raw
          );

    const remainingBlocks =
      this.toSafeInteger(remainingRaw);

    const syncing =
      typeof source.syncing === "boolean"
        ? source.syncing
        : typeof source.isSyncing === "boolean"
          ? source.isSyncing
          : null;

    const synced =
      typeof source.synced === "boolean"
        ? source.synced
        : typeof source.isSynced === "boolean"
          ? source.isSynced
          : null;

    const rawStatus =
      source.status ?? "unknown";

    const status =
      typeof rawStatus === "string" &&
      rawStatus.trim()
        ? rawStatus.trim()
        : "unknown";

    return {
      ...this.clone(source),

      status,
      syncing,
      synced,

      localHeight: local.value,
      localHeightRaw: local.raw,

      networkHeight: network.value,
      networkHeightRaw: network.raw,

      remainingBlocks,
      remainingBlocksRaw: remainingRaw,

      progress: this.normalizeProgress(
        source.progress ??
        source.progressPercentage,
        local.raw,
        network.raw
      ),

      startedAt:
        source.startedAt ??
        source.started_at ??
        null,

      lastSyncTime:
        source.lastSyncTime ??
        source.last_sync_time ??
        null,

      errorMessage:
        source.errorMessage ??
        source.error ??
        null
    };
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
        "[ChainSynchronization] Listener error:",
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

    if (
      typeof api.getSynchronization !== "function"
    ) {
      throw new Error(
        "ChainAPI must implement getSynchronization()"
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
        const response = await api.getSynchronization(
          requestOptions
        );

        const normalized = this.normalize(response);

        // Do not allow older requests to overwrite newer data.
        if (
          requestId !== this.requestSequence
        ) {
          return this.get();
        }

        this.data = normalized;
        this.lastUpdated = new Date().toISOString();
        this.error = null;

        return this.get();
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

  static getStatus() {
    return this.data?.status ?? "unknown";
  }

  static isSyncing() {
    if (
      typeof this.data?.syncing === "boolean"
    ) {
      return this.data.syncing;
    }

    return [
      "syncing",
      "catching_up",
      "catching-up"
    ].includes(
      String(this.getStatus()).toLowerCase()
    );
  }

  static isSynced() {
    if (
      typeof this.data?.synced === "boolean"
    ) {
      return this.data.synced;
    }

    const status = String(
      this.getStatus()
    ).toLowerCase();

    if (
      [
        "synced",
        "synchronized",
        "up_to_date",
        "up-to-date"
      ].includes(status)
    ) {
      return true;
    }

    if (
      [
        "syncing",
        "catching_up",
        "catching-up",
        "error",
        "failed",
        "stopped"
      ].includes(status)
    ) {
      return false;
    }

    return (
      this.data?.remainingBlocksRaw === "0" &&
      !this.isSyncing()
    );
  }

  // --------------------------------------------------
  // Heights
  // --------------------------------------------------

  static getLocalHeight() {
    return this.data?.localHeight ?? null;
  }

  static getLocalHeightRaw() {
    return this.data?.localHeightRaw ?? null;
  }

  static getNetworkHeight() {
    return this.data?.networkHeight ?? null;
  }

  static getNetworkHeightRaw() {
    return this.data?.networkHeightRaw ?? null;
  }

  // --------------------------------------------------
  // Remaining blocks
  // --------------------------------------------------

  static getRemainingBlocks() {
    return this.data?.remainingBlocks ?? null;
  }

  static getRemainingBlocksRaw() {
    return this.data?.remainingBlocksRaw ?? null;
  }

  // --------------------------------------------------
  // Progress
  // --------------------------------------------------

  static getProgress() {
    return this.data?.progress ?? null;
  }

  // --------------------------------------------------
  // Other fields
  // --------------------------------------------------

  static getLastSyncTime() {
    return this.data?.lastSyncTime ?? null;
  }

  static getStartedAt() {
    return this.data?.startedAt ?? null;
  }

  static getErrorMessage() {
    return this.data?.errorMessage ?? null;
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

  static hasError() {
    return this.error !== null;
  }

  // --------------------------------------------------
  // Summary and diagnostics
  // --------------------------------------------------

  static getSummary() {
    if (!this.data) {
      return null;
    }

    return {
      status: this.data.status,
      syncing: this.data.syncing,
      synced: this.data.synced,

      localHeight: this.data.localHeight,
      localHeightRaw: this.data.localHeightRaw,

      networkHeight: this.data.networkHeight,
      networkHeightRaw: this.data.networkHeightRaw,

      remainingBlocks: this.data.remainingBlocks,
      remainingBlocksRaw:
        this.data.remainingBlocksRaw,

      progress: this.data.progress,

      startedAt: this.data.startedAt,
      lastSyncTime: this.data.lastSyncTime,
      errorMessage: this.data.errorMessage
    };
  }

  static getInfo() {
    return {
      version: this.VERSION,
      loaded: this.isLoaded(),
      loading: this.loading,
      syncing: this.isSyncing(),
      synced: this.isSynced(),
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
    // Invalidate all pending requests.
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
  // Lifecycle
  // --------------------------------------------------

  static initialize() {
    this.destroyed = false;
    return this;
  }

  static destroy() {
    this.reset();

    this.listeners.clear();

    this.destroyed = true;

    return true;
  }
}

// --------------------------------------------------
// Environment exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainSynchronization =
    ChainSynchronization;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainSynchronization;
}
