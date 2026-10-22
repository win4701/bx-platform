
"use strict";

class ChainFork {
  static forks = new Map();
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
        console.error("[ChainFork] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      forks: this.getAll(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      count: this.forks.size
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalize(fork) {
    if (!fork || typeof fork !== "object") {
      throw new TypeError("Invalid fork data");
    }

    const source = fork.fork ?? fork.data ?? fork;

    return {
      ...source,
      id:
        source.id ??
        source.forkId ??
        source.fork_id ??
        source.hash ??
        null,
      height: this.toNumber(
        source.height ?? source.blockHeight ?? source.forkHeight
      ),
      hash: source.hash ?? source.blockHash ?? null,
      parentHash: source.parentHash ?? source.parent_hash ?? null,
      chainId: source.chainId ?? source.chain_id ?? null,
      status: source.status ?? "unknown",
      detectedAt: source.detectedAt ?? source.detected_at ?? null,
      resolvedAt: source.resolvedAt ?? source.resolved_at ?? null,
      canonical:
        typeof source.canonical === "boolean"
          ? source.canonical
          : typeof source.isCanonical === "boolean"
            ? source.isCanonical
            : null,
      depth: this.toNumber(source.depth ?? source.forkDepth),
      details: source.details ?? source.description ?? null
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of ["forks", "items", "data", "results"]) {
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

      if (typeof api.getForks !== "function") {
        throw new Error("ChainAPI must implement getForks()");
      }

      const response = await api.getForks(options);
      const next = new Map();

      for (const item of this.extractList(response)) {
        const fork = this.normalize(item);
        const key = fork.id ?? fork.hash;

        if (key !== null && key !== undefined) {
          next.set(String(key), fork);
        }
      }

      this.forks = next;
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

  static async get(identifier) {
    if (
      identifier === undefined ||
      identifier === null ||
      String(identifier).trim() === ""
    ) {
      throw new TypeError("Fork identifier is required");
    }

    const key = String(identifier).trim();

    if (this.forks.has(key)) {
      return this.forks.get(key);
    }

    const api = this.API();

    if (typeof api.getFork === "function") {
      const response = await api.getFork(key);
      const fork = this.normalize(response);
      const forkKey = fork.id ?? fork.hash;

      if (forkKey !== null && forkKey !== undefined) {
        this.forks.set(String(forkKey), fork);
      }

      return fork;
    }

    throw new Error("ChainAPI must implement getFork()");
  }

  static getAll() {
    return Array.from(this.forks.values());
  }

  static getActive() {
    return this.getAll().filter((fork) =>
      ["active", "detected", "unresolved", "pending"].includes(
        String(fork.status).toLowerCase()
      )
    );
  }

  static getResolved() {
    return this.getAll().filter((fork) =>
      ["resolved", "merged", "rejected", "orphaned"].includes(
        String(fork.status).toLowerCase()
      )
    );
  }

  static getCanonical() {
    return this.getAll().filter((fork) => fork.canonical === true);
  }

  static getByHeight(height) {
    const normalizedHeight = this.toNumber(height);

    if (normalizedHeight === null) {
      throw new TypeError("A valid fork height is required");
    }

    return this.getAll().filter(
      (fork) => fork.height === normalizedHeight
    );
  }

  static getByStatus(status) {
    if (typeof status !== "string" || !status.trim()) {
      throw new TypeError("Fork status is required");
    }

    const target = status.trim().toLowerCase();

    return this.getAll().filter(
      (fork) => String(fork.status).toLowerCase() === target
    );
  }

  static getCount() {
    return this.forks.size;
  }

  static getActiveCount() {
    return this.getActive().length;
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

  static clearCache() {
    this.forks.clear();
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainFork = ChainFork;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainFork;
}
