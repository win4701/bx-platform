
"use strict";

class ChainCheckpoint {
  static checkpoints = new Map();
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
        console.error("[ChainCheckpoint] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      checkpoints: this.getAll(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      count: this.checkpoints.size
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalize(checkpoint) {
    if (!checkpoint || typeof checkpoint !== "object") {
      throw new TypeError("Invalid checkpoint data");
    }

    const source = checkpoint.checkpoint ?? checkpoint.data ?? checkpoint;

    return {
      ...source,
      id:
        source.id ??
        source.checkpointId ??
        source.checkpoint_id ??
        source.height ??
        source.blockHeight ??
        null,
      height: this.toNumber(
        source.height ?? source.blockHeight ?? source.block_height
      ),
      hash: source.hash ?? source.blockHash ?? source.block_hash ?? null,
      stateRoot: source.stateRoot ?? source.state_root ?? null,
      previousHash:
        source.previousHash ?? source.previous_hash ?? null,
      timestamp: source.timestamp ?? source.createdAt ?? null,
      status: source.status ?? "unknown",
      finalized:
        typeof source.finalized === "boolean"
          ? source.finalized
          : typeof source.isFinalized === "boolean"
            ? source.isFinalized
            : null,
      validator: source.validator ?? source.proposer ?? null,
      signature: source.signature ?? null
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of [
      "checkpoints",
      "items",
      "data",
      "results"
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

      if (typeof api.getCheckpoints !== "function") {
        throw new Error("ChainAPI must implement getCheckpoints()");
      }

      const response = await api.getCheckpoints(options);
      const next = new Map();

      for (const item of this.extractList(response)) {
        const checkpoint = this.normalize(item);
        const key = checkpoint.id ?? checkpoint.hash;

        if (key !== null && key !== undefined) {
          next.set(String(key), checkpoint);

          if (checkpoint.height !== null) {
            next.set(String(checkpoint.height), checkpoint);
          }
        }
      }

      this.checkpoints = next;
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

  static async get(identifier, options = {}) {
    if (
      identifier === undefined ||
      identifier === null ||
      String(identifier).trim() === ""
    ) {
      throw new TypeError("Checkpoint identifier is required");
    }

    const key = String(identifier).trim();

    if (!options.force && this.checkpoints.has(key)) {
      return this.checkpoints.get(key);
    }

    const api = this.API();

    if (typeof api.getCheckpoint !== "function") {
      throw new Error("ChainAPI must implement getCheckpoint()");
    }

    const checkpoint = this.normalize(await api.getCheckpoint(key));
    const checkpointKey = checkpoint.id ?? checkpoint.hash;

    if (checkpointKey !== null && checkpointKey !== undefined) {
      this.checkpoints.set(String(checkpointKey), checkpoint);
    }

    if (checkpoint.height !== null) {
      this.checkpoints.set(String(checkpoint.height), checkpoint);
    }

    this.emit();
    return checkpoint;
  }

  static async getByHeight(height, options = {}) {
    const normalizedHeight = this.toNumber(height);

    if (normalizedHeight === null || normalizedHeight < 0) {
      throw new TypeError("A valid checkpoint height is required");
    }

    return this.get(normalizedHeight, options);
  }

  static getAll() {
    const unique = new Map();

    for (const checkpoint of this.checkpoints.values()) {
      const key = checkpoint.id ?? checkpoint.hash ?? checkpoint.height;

      if (key !== null && key !== undefined) {
        unique.set(String(key), checkpoint);
      }
    }

    return Array.from(unique.values()).sort((a, b) => {
      if (a.height === null) return 1;
      if (b.height === null) return -1;
      return b.height - a.height;
    });
  }

  static getFinalized() {
    return this.getAll().filter((checkpoint) => {
      if (checkpoint.finalized !== null) {
        return checkpoint.finalized;
      }

      return ["finalized", "confirmed", "committed"].includes(
        String(checkpoint.status).toLowerCase()
      );
    });
  }

  static getByStatus(status) {
    if (typeof status !== "string" || !status.trim()) {
      throw new TypeError("Checkpoint status is required");
    }

    const target = status.trim().toLowerCase();

    return this.getAll().filter(
      (checkpoint) =>
        String(checkpoint.status).toLowerCase() === target
    );
  }

  static getLatest() {
    return this.getAll()[0] ?? null;
  }

  static getCount() {
    return this.getAll().length;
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
    this.checkpoints.clear();
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainCheckpoint = ChainCheckpoint;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainCheckpoint;
}
