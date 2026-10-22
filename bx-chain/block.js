
"use strict";

class ChainBlock {
  static cache = new Map();
  static latest = [];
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
        console.error("[ChainBlock] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      blocks: [...this.latest],
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated,
      cachedBlocks: this.cache.size
    };
  }

  static normalize(block) {
    if (!block || typeof block !== "object") {
      throw new TypeError("Invalid block data");
    }

    const source = block.block ?? block.data ?? block;

    return {
      ...source,
      height: this.toNumber(
        source.height ?? source.blockHeight ?? source.number
      ),
      hash: source.hash ?? source.blockHash ?? null,
      previousHash:
        source.previousHash ?? source.previous_hash ?? source.parentHash ?? null,
      timestamp: source.timestamp ?? source.time ?? null,
      transactions: Array.isArray(source.transactions)
        ? source.transactions
        : [],
      transactionCount: this.toNumber(
        source.transactionCount ??
        source.transactionsCount ??
        (Array.isArray(source.transactions)
          ? source.transactions.length
          : null)
      ),
      validator: source.validator ?? source.proposer ?? source.miner ?? null
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    if (Array.isArray(response.blocks)) {
      return response.blocks;
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    if (Array.isArray(response.items)) {
      return response.items;
    }

    return [];
  }

  static cacheBlock(block) {
    const normalized = this.normalize(block);

    if (normalized.hash) {
      this.cache.set(String(normalized.hash), normalized);
    }

    if (normalized.height !== null) {
      this.cache.set(String(normalized.height), normalized);
    }

    return normalized;
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.latest;
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getBlocks !== "function") {
        throw new Error("ChainAPI must implement getBlocks()");
      }

      const response = await api.getBlocks(options);
      const blocks = this.extractList(response);

      this.latest = blocks.map((block) => this.cacheBlock(block));
      this.lastUpdated = new Date().toISOString();

      return [...this.latest];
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
    if (identifier === undefined || identifier === null || identifier === "") {
      throw new TypeError("Block height or hash is required");
    }

    const key = String(identifier);

    if (!options.force && this.cache.has(key)) {
      return this.cache.get(key);
    }

    const api = this.API();

    if (typeof api.getBlock !== "function") {
      throw new Error("ChainAPI must implement getBlock()");
    }

    const response = await api.getBlock(identifier);
    return this.cacheBlock(response);
  }

  static async getByHeight(height, options = {}) {
    const normalizedHeight = this.toNumber(height);

    if (normalizedHeight === null || normalizedHeight < 0) {
      throw new TypeError("A valid block height is required");
    }

    return this.get(normalizedHeight, options);
  }

  static async getByHash(hash, options = {}) {
    if (typeof hash !== "string" || !hash.trim()) {
      throw new TypeError("A valid block hash is required");
    }

    return this.get(hash.trim(), options);
  }

  static async getLatest(options = {}) {
    const api = this.API();

    if (typeof api.getLatestBlock === "function") {
      return this.cacheBlock(await api.getLatestBlock(options));
    }

    const blockchain =
      typeof window !== "undefined" ? window.ChainBlockchain : null;

    const height = blockchain?.getHeight?.();

    if (height !== null && height !== undefined) {
      return this.getByHeight(height, options);
    }

    if (this.latest.length > 0) {
      return this.latest[0];
    }

    throw new Error("Latest block endpoint is unavailable");
  }

  static getCached(identifier) {
    if (identifier === undefined || identifier === null) {
      return null;
    }

    return this.cache.get(String(identifier)) ?? null;
  }

  static getLatestBlocks() {
    return [...this.latest];
  }

  static getByCachedHeight(height) {
    return this.getCached(height);
  }

  static getByCachedHash(hash) {
    return this.getCached(hash);
  }

  static clearCache() {
    this.cache.clear();
    this.latest = [];
    this.lastUpdated = null;
    this.emit();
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
}

if (typeof window !== "undefined") {
  window.ChainBlock = ChainBlock;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainBlock;
}
