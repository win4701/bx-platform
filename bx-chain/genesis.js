
"use strict";

class ChainGenesis {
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
        console.error("[ChainGenesis] Listener error:", error);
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
      throw new TypeError("Invalid genesis response");
    }

    const source = response.genesis ?? response.data ?? response;

    if (!source || typeof source !== "object") {
      throw new TypeError("Genesis data is missing");
    }

    return {
      ...source,
      chainId: source.chainId ?? source.chain_id ?? null,
      network: source.network ?? source.networkName ?? null,
      genesisTime: source.genesisTime ?? source.genesis_time ?? null,
      genesisHash: source.genesisHash ?? source.genesis_hash ?? null,
      initialHeight: this.toNumber(
        source.initialHeight ?? source.initial_height ?? source.height
      ),
      initialSupply:
        source.initialSupply ?? source.initial_supply ?? source.totalSupply ?? null,
      validators: Array.isArray(source.validators)
        ? source.validators
        : [],
      allocations: Array.isArray(source.allocations)
        ? source.allocations
        : [],
      parameters: source.parameters ?? source.consensusParams ?? null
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

      if (typeof api.getGenesis !== "function") {
        throw new Error("ChainAPI must implement getGenesis()");
      }

      const response = await api.getGenesis(options);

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

  static getChainId() {
    return this.data?.chainId ?? null;
  }

  static getNetwork() {
    return this.data?.network ?? null;
  }

  static getGenesisTime() {
    return this.data?.genesisTime ?? null;
  }

  static getGenesisHash() {
    return this.data?.genesisHash ?? null;
  }

  static getInitialHeight() {
    return this.data?.initialHeight ?? null;
  }

  static getInitialSupply() {
    return this.data?.initialSupply ?? null;
  }

  static getValidators() {
    return [...(this.data?.validators ?? [])];
  }

  static getAllocations() {
    return [...(this.data?.allocations ?? [])];
  }

  static getParameters() {
    return this.data?.parameters ?? null;
  }

  static isLoaded() {
    return this.data !== null;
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
  window.ChainGenesis = ChainGenesis;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainGenesis;
}
