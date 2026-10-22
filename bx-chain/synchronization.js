
"use strict";

class ChainSynchronization {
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
        console.error("[ChainSynchronization] Listener error:", error);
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
      throw new TypeError("Invalid synchronization response");
    }

    const source =
      response.synchronization ??
      response.sync ??
      response.data ??
      response;

    const localHeight = this.toNumber(
      source.localHeight ??
      source.currentHeight ??
      source.height
    );

    const networkHeight = this.toNumber(
      source.networkHeight ??
      source.targetHeight ??
      source.highestHeight
    );

    const explicitRemaining = this.toNumber(
      source.remainingBlocks ?? source.blocksRemaining
    );

    return {
      ...source,
      status: source.status ?? (source.synced === true ? "synced" : "unknown"),
      syncing:
        typeof source.syncing === "boolean"
          ? source.syncing
          : typeof source.isSyncing === "boolean"
            ? source.isSyncing
            : null,
      synced:
        typeof source.synced === "boolean"
          ? source.synced
          : typeof source.isSynced === "boolean"
            ? source.isSynced
            : null,
      localHeight,
      networkHeight,
      remainingBlocks:
        explicitRemaining ??
        (localHeight !== null && networkHeight !== null
          ? Math.max(0, networkHeight - localHeight)
          : null),
      progress: this.normalizeProgress(
        source.progress ?? source.progressPercentage,
        localHeight,
        networkHeight
      ),
      startedAt: source.startedAt ?? source.started_at ?? null,
      lastSyncTime: source.lastSyncTime ?? source.last_sync_time ?? null,
      errorMessage: source.errorMessage ?? source.error ?? null
    };
  }

  static normalizeProgress(value, localHeight, networkHeight) {
    const supplied = this.toNumber(value);

    if (supplied !== null) {
      return Math.min(100, Math.max(0, supplied));
    }

    if (
      localHeight !== null &&
      networkHeight !== null &&
      networkHeight > 0
    ) {
      return Math.min(100, Math.max(0, (localHeight / networkHeight) * 100));
    }

    return null;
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

      if (typeof api.getSynchronization !== "function") {
        throw new Error("ChainAPI must implement getSynchronization()");
      }

      const response = await api.getSynchronization(options);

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

  static getStatus() {
    return this.data?.status ?? "unknown";
  }

  static isSyncing() {
    if (typeof this.data?.syncing === "boolean") {
      return this.data.syncing;
    }

    return ["syncing", "catching_up", "catching-up"].includes(
      String(this.getStatus()).toLowerCase()
    );
  }

  static isSynced() {
    if (typeof this.data?.synced === "boolean") {
      return this.data.synced;
    }

    return (
      ["synced", "synchronized", "up_to_date", "up-to-date"].includes(
        String(this.getStatus()).toLowerCase()
      ) ||
      (this.data?.remainingBlocks === 0 && !this.isSyncing())
    );
  }

  static getLocalHeight() {
    return this.data?.localHeight ?? null;
  }

  static getNetworkHeight() {
    return this.data?.networkHeight ?? null;
  }

  static getRemainingBlocks() {
    return this.data?.remainingBlocks ?? null;
  }

  static getProgress() {
    return this.data?.progress ?? null;
  }

  static getLastSyncTime() {
    return this.data?.lastSyncTime ?? null;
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

  static reset() {
    this.data = null;
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainSynchronization = ChainSynchronization;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainSynchronization;
}
