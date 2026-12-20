
"use strict";

/**
 * BXS Chain Blockchain Manager
 * Version: 4.2.0
 *
 * Responsibilities:
 * - Load blockchain metadata.
 * - Manage loading and error states.
 * - Prevent stale concurrent requests from overwriting newer data.
 * - Expose block and health API helpers.
 * - Support CommonJS and browser environments.
 *
 * Important:
 * This module does not verify blockchain consensus,
 * cryptographic proofs, block hashes, or finality.
 */

class ChainBlockchain {
  static VERSION = "4.2.0";

  static state = {
    data: null,
    loading: false,
    error: null,
    lastUpdated: null
  };

  static listeners = new Set();

  static _loadSequence = 0;
  static _loadPromise = null;

  // --------------------------------------------------
  // API ACCESS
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

  static _assertAPI(api) {
    if (
      !api ||
      (
        typeof api !== "object" &&
        typeof api !== "function"
      )
    ) {
      throw new TypeError(
        "Invalid ChainAPI instance"
      );
    }

    return api;
  }

  // --------------------------------------------------
  // EVENTS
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
    const snapshot = this.getState();

    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error(
            "[ChainBlockchain] Listener error:",
            error
          );
        }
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

  // --------------------------------------------------
  // NORMALIZATION
  // --------------------------------------------------

  static _unwrap(data) {
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
      throw new TypeError(
        "Invalid blockchain response"
      );
    }

    let source = data;

    // Support common API response wrappers.
    for (let i = 0; i < 3; i++) {
      const nested =
        source.blockchain ??
        source.chain ??
        source.data;

      if (
        !nested ||
        typeof nested !== "object" ||
        Array.isArray(nested)
      ) {
        break;
      }

      source = nested;
    }

    return source;
  }

  static toNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    let number;

    if (typeof value === "bigint") {
      if (
        value < 0n ||
        value > BigInt(Number.MAX_SAFE_INTEGER)
      ) {
        return null;
      }

      number = Number(value);
    } else if (typeof value === "number") {
      number = value;
    } else if (typeof value === "string") {
      const normalized = value.trim();

      if (!/^\d+$/.test(normalized)) {
        return null;
      }

      number = Number(normalized);
    } else {
      return null;
    }

    if (
      !Number.isSafeInteger(number) ||
      number < 0
    ) {
      return null;
    }

    return number;
  }

  static normalize(data) {
    const source = this._unwrap(data);

    const rawHeight =
      source.height ??
      source.blockHeight ??
      source.latestHeight ??
      null;

    const rawBlockCount =
      source.blockCount ??
      source.blocksCount ??
      source.totalBlocks ??
      null;

    const rawTransactionCount =
      source.transactionCount ??
      source.transactionsCount ??
      source.totalTransactions ??
      null;

    const rawValidatorCount =
      source.validatorCount ??
      source.validatorsCount ??
      null;

    return {
      ...source,

      height: this.toNumber(rawHeight),
      heightRaw: rawHeight,

      blockCount: this.toNumber(rawBlockCount),
      transactionCount: this.toNumber(
        rawTransactionCount
      ),
      validatorCount: this.toNumber(
        rawValidatorCount
      ),

      chainId:
        source.chainId ??
        source.chain_id ??
        null,

      network:
        source.network ??
        source.networkName ??
        null,

      status:
        typeof source.status === "string"
          ? source.status
          : "unknown"
    };
  }

  // --------------------------------------------------
  // LOAD BLOCKCHAIN DATA
  // --------------------------------------------------

  static async load(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Load options must be an object"
      );
    }

    // Reuse the current request unless force is enabled.
    if (
      this.state.loading &&
      !options.force &&
      this._loadPromise
    ) {
      return this._loadPromise;
    }

    const sequence = ++this._loadSequence;

    this.state.loading = true;
    this.state.error = null;

    this.emit();

    const requestOptions = {
      ...options
    };

    delete requestOptions.force;

    const request = (async () => {
      try {
        const api = this._assertAPI(
          this.API()
        );

        let response;

        if (
          typeof api.getBlockchain === "function"
        ) {
          response = await api.getBlockchain(
            requestOptions
          );
        } else if (
          typeof api.getChainInfo === "function"
        ) {
          response = await api.getChainInfo(
            requestOptions
          );
        } else {
          throw new Error(
            "ChainAPI must implement getBlockchain() or getChainInfo()"
          );
        }

        const normalized = this.normalize(response);

        // Ignore stale responses.
        if (sequence !== this._loadSequence) {
          return this.state.data;
        }

        this.state.data = normalized;
        this.state.error = null;
        this.state.lastUpdated =
          new Date().toISOString();

        return normalized;
      } catch (error) {
        if (sequence === this._loadSequence) {
          this.state.error = error;
        }

        throw error;
      } finally {
        // Only the newest request controls visible state.
        if (sequence === this._loadSequence) {
          this.state.loading = false;
          this._loadPromise = null;
          this.emit();
        }
      }
    })();

    this._loadPromise = request;

    return request;
  }

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // BLOCKCHAIN STATE
  // --------------------------------------------------

  static get() {
    return this.state.data;
  }

  static getHeight() {
    return this.state.data?.height ?? null;
  }

  static getRawHeight() {
    return this.state.data?.heightRaw ?? null;
  }

  static getBlockCount() {
    return this.state.data?.blockCount ?? null;
  }

  static getTransactionCount() {
    return (
      this.state.data?.transactionCount ?? null
    );
  }

  static getValidatorCount() {
    return (
      this.state.data?.validatorCount ?? null
    );
  }

  static getChainId() {
    return this.state.data?.chainId ?? null;
  }

  static getNetwork() {
    return this.state.data?.network ?? null;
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

  // --------------------------------------------------
  // BLOCK HELPERS
  // --------------------------------------------------

  static _validateBlockIdentifier(identifier) {
    if (
      identifier === null ||
      identifier === undefined
    ) {
      throw new TypeError(
        "Block height or hash is required"
      );
    }

    if (typeof identifier === "number") {
      if (
        !Number.isSafeInteger(identifier) ||
        identifier < 0
      ) {
        throw new TypeError(
          "Block height must be a non-negative safe integer"
        );
      }

      return identifier;
    }

    if (typeof identifier === "bigint") {
      if (identifier < 0n) {
        throw new TypeError(
          "Block height cannot be negative"
        );
      }

      return identifier.toString();
    }

    if (typeof identifier === "string") {
      const value = identifier.trim();

      if (!value || value.length > 256) {
        throw new TypeError(
          "Invalid block identifier"
        );
      }

      return value;
    }

    throw new TypeError(
      "Unsupported block identifier type"
    );
  }

  static async getBlock(heightOrHash, options = {}) {
    const identifier =
      this._validateBlockIdentifier(
        heightOrHash
      );

    const api = this._assertAPI(this.API());

    if (typeof api.getBlock !== "function") {
      throw new Error(
        "ChainAPI must implement getBlock()"
      );
    }

    return api.getBlock(identifier, options);
  }

  static async getLatestBlock() {
    const api = this._assertAPI(this.API());

    if (
      typeof api.getLatestBlock === "function"
    ) {
      return api.getLatestBlock();
    }

    const height = this.getHeight();

    if (height !== null) {
      return this.getBlock(height);
    }

    throw new Error(
      "Latest block endpoint is unavailable"
    );
  }

  static async getBlocks(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Block options must be an object"
      );
    }

    const api = this._assertAPI(this.API());

    if (typeof api.getBlocks !== "function") {
      throw new Error(
        "ChainAPI must implement getBlocks()"
      );
    }

    return api.getBlocks(options);
  }

  // --------------------------------------------------
  // HEALTH
  // --------------------------------------------------

  static async getHealth() {
    const api = this._assertAPI(this.API());

    if (typeof api.getHealth !== "function") {
      throw new Error(
        "ChainAPI must implement getHealth()"
      );
    }

    return api.getHealth();
  }

  // --------------------------------------------------
  // RESET
  // --------------------------------------------------

  static reset() {
    // Invalidate all pending load requests.
    this._loadSequence++;

    this._loadPromise = null;

    this.state.data = null;
    this.state.loading = false;
    this.state.error = null;
    this.state.lastUpdated = null;

    this.emit();
  }
}

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainBlockchain = ChainBlockchain;
}

if (
  typeof globalThis !== "undefined" &&
  typeof window === "undefined"
) {
  globalThis.ChainBlockchain = ChainBlockchain;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainBlockchain;
}
