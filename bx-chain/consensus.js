
"use strict";

class ChainConsensus {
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
        console.error("[ChainConsensus] Listener error:", error);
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

  static normalize(response) {
    if (!response || typeof response !== "object") {
      throw new TypeError("Invalid consensus response");
    }

    const source = response.consensus ?? response.data ?? response;

    if (!source || typeof source !== "object") {
      throw new TypeError("Consensus data is missing");
    }

    return {
      ...source,
      algorithm:
        source.algorithm ??
        source.type ??
        source.consensusType ??
        null,
      status: source.status ?? "unknown",
      height: this.toNumber(
        source.height ?? source.currentHeight ?? source.blockHeight
      ),
      round: this.toNumber(source.round ?? source.currentRound),
      validators: Array.isArray(source.validators)
        ? source.validators
        : [],
      proposer: source.proposer ?? source.leader ?? null,
      quorum: source.quorum ?? source.quorumThreshold ?? null,
      finalizedHeight: this.toNumber(
        source.finalizedHeight ?? source.finalized_height
      ),
      lastBlockTime:
        source.lastBlockTime ?? source.last_block_time ?? null
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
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

      if (typeof api.getConsensus !== "function") {
        throw new Error("ChainAPI must implement getConsensus()");
      }

      const response = await api.getConsensus(options);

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

  static getAlgorithm() {
    return this.data?.algorithm ?? null;
  }

  static getStatus() {
    return this.data?.status ?? "unknown";
  }

  static getHeight() {
    return this.data?.height ?? null;
  }

  static getRound() {
    return this.data?.round ?? null;
  }

  static getValidators() {
    return [...(this.data?.validators ?? [])];
  }

  static getProposer() {
    return this.data?.proposer ?? null;
  }

  static getQuorum() {
    return this.data?.quorum ?? null;
  }

  static getFinalizedHeight() {
    return this.data?.finalizedHeight ?? null;
  }

  static isActive() {
    return ["active", "running", "healthy", "online"].includes(
      String(this.getStatus()).toLowerCase()
    );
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
  window.ChainConsensus = ChainConsensus;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainConsensus;
}
