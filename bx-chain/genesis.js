
"use strict";

/**
 * BX-CHAIN Genesis Manager
 * Version: 4.2.0
 *
 * Responsibilities:
 * - Load and normalize genesis configuration.
 * - Preserve large integer values without precision loss.
 * - Protect state from stale asynchronous responses.
 * - Deduplicate concurrent load requests.
 * - Return isolated copies of cached data.
 *
 * CommonJS + Browser compatible.
 */

class ChainGenesis {
  static VERSION = "4.2.0";

  static data = null;
  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

  static _generation = 0;
  static _loadPromise = null;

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

    throw new Error("ChainAPI is not initialized");
  }

  // --------------------------------------------------
  // Utilities
  // --------------------------------------------------

  static clone(value, seen = new WeakMap()) {
    if (
      value === null ||
      typeof value !== "object"
    ) {
      return value;
    }

    if (seen.has(value)) {
      return seen.get(value);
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
      return value;
    }

    const result = {};
    seen.set(value, result);

    for (const key of Object.keys(value)) {
      result[key] = this.clone(value[key], seen);
    }

    return result;
  }

  static toIntegerRaw(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      return String(value);
    }

    if (
      typeof value === "bigint" &&
      value >= 0n
    ) {
      return value.toString();
    }

    if (typeof value === "string") {
      const normalized = value.trim();

      if (!/^\d+$/.test(normalized)) {
        return null;
      }

      return normalized.replace(/^0+(?=\d)/, "");
    }

    return null;
  }

  static toNumber(value) {
    const raw = this.toIntegerRaw(value);

    if (raw === null) {
      return null;
    }

    const number = Number(raw);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

  static unwrap(response) {
    let source = response;

    for (let depth = 0; depth < 5; depth++) {
      if (
        !source ||
        typeof source !== "object" ||
        Array.isArray(source)
      ) {
        break;
      }

      if (
        source.genesis &&
        typeof source.genesis === "object" &&
        !Array.isArray(source.genesis)
      ) {
        source = source.genesis;
        continue;
      }

      if (
        source.data &&
        typeof source.data === "object" &&
        !Array.isArray(source.data)
      ) {
        source = source.data;
        continue;
      }

      break;
    }

    return source;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static normalize(response) {
    if (
      !response ||
      typeof response !== "object" ||
      Array.isArray(response)
    ) {
      throw new TypeError(
        "Invalid genesis response"
      );
    }

    const source = this.unwrap(response);

    if (
      !source ||
      typeof source !== "object" ||
      Array.isArray(source)
    ) {
      throw new TypeError(
        "Genesis data is missing"
      );
    }

    const initialHeightRaw = this.toIntegerRaw(
      source.initialHeight ??
      source.initial_height ??
      source.height
    );

    const initialSupply =
      source.initialSupply ??
      source.initial_supply ??
      source.totalSupply ??
      null;

    const validators = Array.isArray(source.validators)
      ? source.validators
      : [];

    const allocations = Array.isArray(source.allocations)
      ? source.allocations
      : [];

    return {
      ...this.clone(source),

      chainId:
        source.chainId ??
        source.chain_id ??
        null,

      network:
        source.network ??
        source.networkName ??
        source.network_name ??
        null,

      genesisTime:
        source.genesisTime ??
        source.genesis_time ??
        null,

      genesisHash:
        source.genesisHash ??
        source.genesis_hash ??
        null,

      initialHeight:
        this.toNumber(initialHeightRaw),

      initialHeightRaw,

      // Preserve monetary values exactly as supplied.
      // Do not convert supply or allocations to Number.
      initialSupply:
        this.clone(initialSupply),

      validators:
        this.clone(validators),

      allocations:
        this.clone(allocations),

      parameters:
        this.clone(
          source.parameters ??
          source.consensusParams ??
          source.consensus_params ??
          null
        )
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

    return () => {
      this.listeners.delete(listener);
    };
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
            console.error(
              "[ChainGenesis] Async listener error:",
              error
            );
          });
        }
      } catch (error) {
        console.error(
          "[ChainGenesis] Listener error:",
          error
        );
      }
    }
  }

  static getState() {
    return {
      data: this.get(),
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated
    };
  }

  // --------------------------------------------------
  // Load
  // --------------------------------------------------

  static async load(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Genesis load options must be an object"
      );
    }

    if (this.loading && options.force !== true) {
      return this._loadPromise || this.get();
    }

    const generation = ++this._generation;

    // Internal option must not leak into API.
    const apiOptions = { ...options };
    delete apiOptions.force;

    this.loading = true;
    this.error = null;

    this.emit();

    const promise = (async () => {
      try {
        const api = this.API();

        if (typeof api.getGenesis !== "function") {
          throw new Error(
            "ChainAPI must implement getGenesis()"
          );
        }

        const response = await api.getGenesis(apiOptions);

        // Ignore stale responses.
        if (generation !== this._generation) {
          return this.get();
        }

        const normalized = this.normalize(response);

        this.data = normalized;
        this.lastUpdated = new Date().toISOString();

        return this.get();
      } catch (error) {
        if (generation === this._generation) {
          this.error = error;
        }

        throw error;
      } finally {
        if (generation === this._generation) {
          this.loading = false;
          this._loadPromise = null;
          this.emit();
        }
      }
    })();

    this._loadPromise = promise;

    return promise;
  }

  // --------------------------------------------------
  // Refresh
  // --------------------------------------------------

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Getters
  // --------------------------------------------------

  static get() {
    return this.data === null
      ? null
      : this.clone(this.data);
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

  static getInitialHeightRaw() {
    return this.data?.initialHeightRaw ?? null;
  }

  static getInitialSupply() {
    return this.clone(
      this.data?.initialSupply ?? null
    );
  }

  static getValidators() {
    return this.clone(
      this.data?.validators ?? []
    );
  }

  static getAllocations() {
    return this.clone(
      this.data?.allocations ?? []
    );
  }

  static getParameters() {
    return this.clone(
      this.data?.parameters ?? null
    );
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

  // --------------------------------------------------
  // State Management
  // --------------------------------------------------

  static reset() {
    // Invalidate pending requests.
    this._generation++;

    this.data = null;
    this.loading = false;
    this.error = null;
    this.lastUpdated = null;
    this._loadPromise = null;

    this.emit();
  }

  static destroy() {
    this.reset();
    this.listeners.clear();
  }
}

// --------------------------------------------------
// Browser
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainGenesis = ChainGenesis;
}

// --------------------------------------------------
// CommonJS
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainGenesis;
}
