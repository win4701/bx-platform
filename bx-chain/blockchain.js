
"use strict";

class ChainBlockchain {
  static API() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  static state = {
    data: null,
    loading: false,
    error: null,
    lastUpdated: null
  };

  static listeners = new Set();

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit() {
    const snapshot = this.getState();

    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (error) {
        console.error("[ChainBlockchain] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      data: this.state.data,
      loading: this.state.loading,
      error: this.state.error,
      lastUpdated: this.state.lastUpdated
    };
  }

  static normalize(data) {
    if (!data || typeof data !== "object") {
      throw new TypeError("Invalid blockchain response");
    }

    const source = data.blockchain ?? data.chain ?? data;

    if (!source || typeof source !== "object") {
      throw new TypeError("Blockchain data is missing");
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
      validatorCount: this.toNumber(
        source.validatorCount ?? source.validatorsCount
      ),
      chainId: source.chainId ?? source.chain_id ?? null,
      network: source.network ?? source.networkName ?? null,
      status: source.status ?? "unknown"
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
    if (this.state.loading && !options.force) {
      return this.state.data;
    }

    this.state.loading = true;
    this.state.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getBlockchain === "function") {
        const response = await api.getBlockchain(options);
        this.state.data = this.normalize(response);
      } else if (typeof api.getChainInfo === "function") {
        const response = await api.getChainInfo(options);
        this.state.data = this.normalize(response);
      } else {
        throw new Error(
          "ChainAPI must implement getBlockchain() or getChainInfo()"
        );
      }

      this.state.lastUpdated = new Date().toISOString();
      return this.state.data;
    } catch (error) {
      this.state.error = error;
      throw error;
    } finally {
      this.state.loading = false;
      this.emit();
    }
  }

  static async refresh() {
    return this.load({ force: true });
  }

  static get() {
    return this.state.data;
  }

  static getHeight() {
    return this.state.data?.height ?? null;
  }

  static getBlockCount() {
    return this.state.data?.blockCount ?? null;
  }

  static getTransactionCount() {
    return this.state.data?.transactionCount ?? null;
  }

  static getValidatorCount() {
    return this.state.data?.validatorCount ?? null;
  }

  static getStatus() {
    return this.state.data?.status ?? "unknown";
  }

  static isLoaded() {
    return this.state.data !== null;
  }

  static isLoading() {
    return this.state.loading;
  }

  static getError() {
    return this.state.error;
  }

  static getLastUpdated() {
    return this.state.lastUpdated;
  }

  static async getBlock(heightOrHash) {
    if (heightOrHash === undefined || heightOrHash === null) {
      throw new TypeError("Block height or hash is required");
    }

    const api = this.API();

    if (typeof api.getBlock === "function") {
      return api.getBlock(heightOrHash);
    }

    throw new Error("ChainAPI must implement getBlock()");
  }

  static async getLatestBlock() {
    const api = this.API();

    if (typeof api.getLatestBlock === "function") {
      return api.getLatestBlock();
    }

    const height = this.getHeight();

    if (height !== null) {
      return this.getBlock(height);
    }

    throw new Error("Latest block endpoint is unavailable");
  }

  static async getBlocks(options = {}) {
    const api = this.API();

    if (typeof api.getBlocks !== "function") {
      throw new Error("ChainAPI must implement getBlocks()");
    }

    return api.getBlocks(options);
  }

  static async getHealth() {
    const api = this.API();

    if (typeof api.getHealth === "function") {
      return api.getHealth();
    }

    throw new Error("ChainAPI must implement getHealth()");
  }

  static reset() {
    this.state.data = null;
    this.state.loading = false;
    this.state.error = null;
    this.state.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainBlockchain = ChainBlockchain;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainBlockchain;
}
