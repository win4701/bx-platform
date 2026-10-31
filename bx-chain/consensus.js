
"use strict";

/**
 * BX-CHAIN Consensus Manager
 * Version: 4.2.0
 *
 * Features:
 * - Safe consensus normalization
 * - BigInt-compatible height and round values
 * - Immutable-by-copy state access
 * - Request deduplication
 * - Stale response protection
 * - Refresh lifecycle management
 * - Listener isolation
 * - CommonJS and Browser support
 *
 * Security:
 * This module displays consensus information.
 * It does NOT verify consensus proofs, validator signatures,
 * quorum certificates or blockchain finality.
 */

class ChainConsensus {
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

    throw new Error(
      "ChainAPI is not initialized"
    );
  }

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  static validateOptions(options) {
    if (
      options === null ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Options must be an object"
      );
    }
  }

  static normalizeIntegerRaw(value, fieldName) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (
      typeof value === "number" &&
      (
        !Number.isSafeInteger(value) ||
        value < 0
      )
    ) {
      throw new TypeError(
        `${fieldName} must be a non-negative safe integer when supplied as a number`
      );
    }

    const raw = String(value).trim();

    if (!/^\d+$/.test(raw)) {
      throw new TypeError(
        `Invalid ${fieldName}`
      );
    }

    return raw.replace(/^0+(?=\d)/, "");
  }

  static toNumber(value) {
    const raw = this.normalizeIntegerRaw(
      value,
      "integer"
    );

    if (raw === null) {
      return null;
    }

    const number = Number(raw);

    return Number.isSafeInteger(number)
      ? number
      : null;
  }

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
        result.push(
          this.clone(item, seen)
        );
      }

      return result;
    }

    const prototype = Object.getPrototypeOf(value);

    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      // Preserve non-plain objects as references.
      // API data should normally be JSON-compatible.
      return value;
    }

    const result = Object.create(prototype);
    seen.set(value, result);

    for (const key of Object.keys(value)) {
      result[key] = this.clone(
        value[key],
        seen
      );
    }

    return result;
  }

  // --------------------------------------------------
  // RESPONSE NORMALIZATION
  // --------------------------------------------------

  static unwrap(response) {
    let source = response;

    for (let depth = 0; depth < 4; depth++) {
      if (
        !source ||
        typeof source !== "object" ||
        Array.isArray(source)
      ) {
        break;
      }

      if (
        source.consensus &&
        typeof source.consensus === "object"
      ) {
        source = source.consensus;
        continue;
      }

      if (
        source.data &&
        typeof source.data === "object" &&
        !Array.isArray(source.data)
      ) {
        const nested = source.data;

        const looksLikeConsensus = [
          "algorithm",
          "type",
          "consensusType",
          "status",
          "height",
          "currentHeight",
          "round",
          "validators",
          "proposer",
          "leader",
          "quorum",
          "finalizedHeight"
        ].some(
          (key) => nested[key] !== undefined
        );

        if (looksLikeConsensus) {
          source = nested;
          continue;
        }
      }

      break;
    }

    if (
      !source ||
      typeof source !== "object" ||
      Array.isArray(source)
    ) {
      throw new TypeError(
        "Invalid consensus response"
      );
    }

    return source;
  }

  static normalize(response) {
    const source = this.unwrap(response);

    const heightRaw = this.normalizeIntegerRaw(
      source.height ??
      source.currentHeight ??
      source.blockHeight ??
      source.block_height,
      "consensus height"
    );

    const roundRaw = this.normalizeIntegerRaw(
      source.round ??
      source.currentRound ??
      source.current_round,
      "consensus round"
    );

    const finalizedHeightRaw =
      this.normalizeIntegerRaw(
        source.finalizedHeight ??
        source.finalized_height,
        "finalized height"
      );

    const validators = Array.isArray(source.validators)
      ? this.clone(source.validators)
      : [];

    return {
      ...this.clone(source),

      algorithm:
        source.algorithm ??
        source.type ??
        source.consensusType ??
        source.consensus_type ??
        null,

      status:
        source.status ??
        "unknown",

      height: this.toNumber(heightRaw),
      heightRaw,

      round: this.toNumber(roundRaw),
      roundRaw,

      validators,

      proposer:
        source.proposer ??
        source.leader ??
        null,

      quorum:
        source.quorum ??
        source.quorumThreshold ??
        source.quorum_threshold ??
        null,

      finalizedHeight:
        this.toNumber(finalizedHeightRaw),

      finalizedHeightRaw,

      lastBlockTime:
        source.lastBlockTime ??
        source.last_block_time ??
        null
    };
  }

  // --------------------------------------------------
  // SUBSCRIPTIONS
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError(
        "Listener must be a function"
      );
    }

    this.listeners.add(listener);

    return () => {
      return this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        listener(state);
      } catch (error) {
        this.logError(
          "State listener failed",
          error
        );
      }
    }
  }

  static logError(message, error) {
    if (
      typeof console !== "undefined" &&
      typeof console.error === "function"
    ) {
      console.error(
        `[ChainConsensus] ${message}:`,
        error
      );
    }
  }

  // --------------------------------------------------
  // STATE
  // --------------------------------------------------

  static getState() {
    return {
      data: this.data === null
        ? null
        : this.clone(this.data),

      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated
    };
  }

  // --------------------------------------------------
  // LOAD
  // --------------------------------------------------

  static async load(options = {}) {
    this.validateOptions(options);

    if (this.loading && !options.force) {
      return this._loadPromise;
    }

    const api = this.API();

    if (typeof api.getConsensus !== "function") {
      throw new Error(
        "ChainAPI must implement getConsensus()"
      );
    }

    const generation = ++this._generation;

    this.loading = true;
    this.error = null;

    this.emit();

    // force is an internal manager option.
    // Do not pass it to the API.
    const {
      force,
      ...apiOptions
    } = options;

    const promise = (async () => {
      try {
        const response = await api.getConsensus(
          apiOptions
        );

        const normalized = this.normalize(response);

        // Ignore outdated responses.
        if (generation !== this._generation) {
          return this.data === null
            ? null
            : this.clone(this.data);
        }

        this.data = normalized;

        this.lastUpdated =
          new Date().toISOString();

        this.error = null;

        return this.clone(this.data);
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
  // REFRESH
  // --------------------------------------------------

  static async refresh(options = {}) {
    this.validateOptions(options);

    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // DATA ACCESS
  // --------------------------------------------------

  static get() {
    return this.data === null
      ? null
      : this.clone(this.data);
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

  static getHeightRaw() {
    return this.data?.heightRaw ?? null;
  }

  static getRound() {
    return this.data?.round ?? null;
  }

  static getRoundRaw() {
    return this.data?.roundRaw ?? null;
  }

  static getValidators() {
    return this.data
      ? this.clone(this.data.validators)
      : [];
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

  static getFinalizedHeightRaw() {
    return this.data?.finalizedHeightRaw ?? null;
  }

  static getLastBlockTime() {
    return this.data?.lastBlockTime ?? null;
  }

  // --------------------------------------------------
  // STATUS HELPERS
  // --------------------------------------------------

  static isActive() {
    return [
      "active",
      "running",
      "healthy",
      "online"
    ].includes(
      String(this.getStatus()).toLowerCase()
    );
  }

  static isLoading() {
    return this.loading;
  }

  static getError() {
    return this.error;
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getStats() {
    return {
      loaded: this.data !== null,
      loading: this.loading,
      hasError: this.error !== null,

      algorithm: this.getAlgorithm(),
      status: this.getStatus(),

      height: this.getHeight(),
      heightRaw: this.getHeightRaw(),

      round: this.getRound(),
      roundRaw: this.getRoundRaw(),

      validatorCount:
        this.data?.validators.length ?? 0,

      lastUpdated: this.lastUpdated
    };
  }

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  static reset() {
    // Invalidate all pending requests.
    this._generation++;

    this.data = null;
    this.error = null;
    this.lastUpdated = null;

    this.loading = false;
    this._loadPromise = null;

    this.emit();

    return true;
  }

  static destroy() {
    this.reset();
    this.listeners.clear();

    return true;
  }
}

// --------------------------------------------------
// BROWSER EXPORT
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainConsensus = ChainConsensus;
}

// --------------------------------------------------
// COMMONJS EXPORT
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainConsensus;
}
