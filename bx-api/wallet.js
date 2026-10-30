
/* =========================================================
 * BXS Network — bx-api/wallet.js
 * Version: 4.2.0
 * Wallet API Client
 * Browser + CommonJS compatible
 * ========================================================= */

(function (root) {
  "use strict";

  class BXWalletError extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "BXWalletError";
      this.code = options.code || "WALLET_ERROR";
      this.status = options.status ?? null;
      this.details = options.details ?? null;

      if (options.cause !== undefined) {
        this.cause = options.cause;
      }
    }
  }

  const DEFAULT_CONFIG = Object.freeze({
    prefix: "/wallet",
    timeout: 15000,
    cacheTTL: 3000,
    maxCacheEntries: 200,
    defaultLimit: 20,
    maxLimit: 100,
  });

  const BXWallet = {
    version: "4.2.0",

    config: { ...DEFAULT_CONFIG },
    client: null,
    initialized: false,

    cache: new Map(),
    inflight: new Map(),
    controllers: new Map(),
    events: new Map(),

    requestSequence: 0,

    // =======================================================
    // Initialization and configuration
    // =======================================================

    initialize(options = {}) {
      this.requireObject(options, "Initialization options");

      const { client, ...config } = options;

      this.config = {
        ...DEFAULT_CONFIG,
        ...this.config,
        ...config,
      };

      this.validateConfig();

      const resolvedClient =
        client ||
        root.BXAPI ||
        root.$api ||
        this.client;

      if (resolvedClient) {
        this.setClient(resolvedClient);
      }

      this.initialized = true;
      this.emit("initialized", this.getStatus());

      return this;
    },

    configure(options = {}) {
      this.requireObject(options, "Configuration options");

      const { client, ...config } = options;
      const previousConfig = this.config;

      this.config = {
        ...this.config,
        ...config,
      };

      try {
        this.validateConfig();
      } catch (error) {
        this.config = previousConfig;
        throw error;
      }

      if (client) {
        this.setClient(client);
      }

      this.clearCache();
      this.emit("configured", { ...this.config });

      return this;
    },

    validateConfig() {
      if (
        typeof this.config.prefix !== "string" ||
        !this.config.prefix.trim()
      ) {
        throw new BXWalletError("Invalid API prefix.", {
          code: "INVALID_CONFIG",
        });
      }

      for (const key of [
        "timeout",
        "maxCacheEntries",
        "defaultLimit",
        "maxLimit",
      ]) {
        if (
          !Number.isFinite(this.config[key]) ||
          this.config[key] <= 0
        ) {
          throw new BXWalletError(
            `Invalid configuration value: ${key}.`,
            { code: "INVALID_CONFIG" }
          );
        }
      }

      if (
        !Number.isFinite(this.config.cacheTTL) ||
        this.config.cacheTTL < 0
      ) {
        throw new BXWalletError(
          "cacheTTL must be zero or a positive number.",
          { code: "INVALID_CONFIG" }
        );
      }

      this.config.maxCacheEntries = Math.floor(
        this.config.maxCacheEntries
      );

      this.config.defaultLimit = Math.floor(
        this.config.defaultLimit
      );

      this.config.maxLimit = Math.floor(
        this.config.maxLimit
      );

      if (this.config.defaultLimit > this.config.maxLimit) {
        this.config.defaultLimit = this.config.maxLimit;
      }
    },

    setClient(client) {
      if (!client || typeof client.request !== "function") {
        throw new BXWalletError(
          "Client must implement request(method, endpoint, data, options).",
          { code: "INVALID_CLIENT" }
        );
      }

      this.client = client;
      this.initialized = true;
      this.clearCache();

      this.emit("client:changed", {
        clientAvailable: true,
      });

      return this;
    },

    getClient() {
      if (!this.client) {
        this.client = root.BXAPI || root.$api || null;
      }

      if (
        !this.client ||
        typeof this.client.request !== "function"
      ) {
        throw new BXWalletError(
          "BXAPI client is unavailable. Load api.js before wallet.js.",
          { code: "CLIENT_UNAVAILABLE" }
        );
      }

      return this.client;
    },

    // =======================================================
    // Endpoint and validation helpers
    // =======================================================

    endpoint(path = "") {
      const prefix = `/${String(this.config.prefix)
        .replace(/^\/+|\/+$/g, "")}`;

      const suffix = String(path).replace(/^\/+/, "");

      if (
        suffix.includes("?") ||
        suffix.includes("#") ||
        suffix.split("/").some(
          (part) => part === "." || part === ".."
        )
      ) {
        throw new BXWalletError("Invalid endpoint path.", {
          code: "INVALID_ENDPOINT",
        });
      }

      return suffix
        ? `${prefix}/${suffix}`
        : prefix;
    },

    encode(value, name = "id") {
      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        throw new BXWalletError(`${name} is required.`, {
          code: "INVALID_ARGUMENT",
        });
      }

      return encodeURIComponent(String(value).trim());
    },

    requireObject(value, label = "Payload") {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        throw new BXWalletError(
          `${label} must be an object.`,
          { code: "INVALID_ARGUMENT" }
        );
      }

      return value;
    },

    // =======================================================
    // Pagination and query
    // =======================================================

    pagination(options = {}) {
      const page = Number(options.page);
      const limit = Number(options.limit);

      return {
        page:
          Number.isFinite(page) && page > 0
            ? Math.floor(page)
            : 1,

        limit: Math.min(
          this.config.maxLimit,
          Math.max(
            1,
            Number.isFinite(limit) && limit > 0
              ? Math.floor(limit)
              : this.config.defaultLimit
          )
        ),

        ...(options.sort !== undefined
          ? { sort: options.sort }
          : {}),

        ...(options.order !== undefined
          ? { order: options.order }
          : {}),

        ...(options.from !== undefined
          ? { from: options.from }
          : {}),

        ...(options.to !== undefined
          ? { to: options.to }
          : {}),
      };
    },

    buildQuery(options = {}) {
      const query = {
        ...this.pagination(options),
      };

      if (
        options.filters &&
        typeof options.filters === "object" &&
        !Array.isArray(options.filters)
      ) {
        Object.assign(query, options.filters);
      }

      if (
        options.query &&
        typeof options.query === "object" &&
        !Array.isArray(options.query)
      ) {
        Object.assign(query, options.query);
      }

      return query;
    },

    // =======================================================
    // Cache management
    // =======================================================

    cacheKey(method, endpoint, query) {
      let serialized;

      try {
        serialized = JSON.stringify(query || {});
      } catch (error) {
        throw new BXWalletError(
          "Query cannot be serialized.",
          {
            code: "INVALID_QUERY",
            cause: error,
          }
        );
      }

      return `${method}:${endpoint}:${serialized}`;
    },

    getCached(key) {
      const entry = this.cache.get(key);

      if (!entry) {
        return { hit: false, value: undefined };
      }

      if (Date.now() >= entry.expiresAt) {
        this.cache.delete(key);
        return { hit: false, value: undefined };
      }

      // Refresh LRU position.
      this.cache.delete(key);
      this.cache.set(key, entry);

      return {
        hit: true,
        value: entry.value,
      };
    },

    setCached(key, value) {
      if (this.config.cacheTTL <= 0) {
        return this;
      }

      this.cache.delete(key);

      this.cache.set(key, {
        value,
        expiresAt: Date.now() + this.config.cacheTTL,
      });

      while (
        this.cache.size > this.config.maxCacheEntries
      ) {
        const oldestKey = this.cache.keys().next().value;
        this.cache.delete(oldestKey);
      }

      return this;
    },

    clearCache(pattern) {
      if (pattern === undefined || pattern === null) {
        this.cache.clear();
        return this;
      }

      for (const key of this.cache.keys()) {
        if (key.includes(String(pattern))) {
          this.cache.delete(key);
        }
      }

      return this;
    },

    // =======================================================
    // Request lifecycle
    // =======================================================

    async request(method, path, data = null, options = {}) {
      this.requireObject(options, "Request options");

      const client = this.getClient();
      const verb = String(method || "GET").toUpperCase();
      const endpoint = this.endpoint(path);

      // Financial mutations must never be automatically retried
      // by this client.
      const useCache =
        verb === "GET" &&
        options.cache !== false &&
        !options.signal;

      const query = options.query;
      const key = this.cacheKey(verb, endpoint, query);

      if (useCache) {
        const cached = this.getCached(key);

        if (cached.hit) {
          return cached.value;
        }

        const existing = this.inflight.get(key);

        if (existing) {
          return existing.promise;
        }
      }

      const requestId = ++this.requestSequence;

      const controller = options.signal
        ? null
        : new AbortController();

      if (controller) {
        this.controllers.set(requestId, controller);
      }

      const requestOptions = {
        timeout: options.timeout ?? this.config.timeout,
        query,
        headers: options.headers,
        signal: options.signal || controller?.signal,
        credentials: options.credentials,
        silent: options.silent ?? false,
      };

      const execute = async () => {
        this.emit("request", {
          id: requestId,
          method: verb,
          endpoint,
        });

        try {
          const result = await client.request(
            verb,
            endpoint,
            data,
            requestOptions
          );

          if (useCache) {
            this.setCached(key, result);
          } else if (verb !== "GET") {
            // Invalidate wallet reads after successful mutation.
            this.clearCache();
          }

          this.emit("response", {
            id: requestId,
            method: verb,
            endpoint,
            result,
          });

          return result;
        } catch (error) {
          const normalized =
            error instanceof BXWalletError
              ? error
              : new BXWalletError(
                  error?.message || "Wallet request failed.",
                  {
                    code: error?.code || "REQUEST_FAILED",
                    status:
                      error?.status ??
                      error?.statusCode ??
                      null,
                    details: error?.details ?? null,
                    cause: error,
                  }
                );

          this.emit("error", {
            id: requestId,
            method: verb,
            endpoint,
            error: normalized,
          });

          throw normalized;
        } finally {
          if (controller) {
            this.controllers.delete(requestId);
          }

          if (
            useCache &&
            this.inflight.get(key)?.requestId === requestId
          ) {
            this.inflight.delete(key);
          }

          this.emit("request:complete", {
            id: requestId,
            method: verb,
            endpoint,
          });
        }
      };

      // Register inflight before execute reaches finally.
      const promise = Promise.resolve().then(execute);

      if (useCache) {
        this.inflight.set(key, {
          requestId,
          promise,
        });
      }

      return promise;
    },

    abortRequest(requestId, reason = "Request cancelled") {
      const controller = this.controllers.get(requestId);

      if (!controller) {
        return false;
      }

      controller.abort(reason);
      this.controllers.delete(requestId);

      this.emit("request:aborted", {
        id: requestId,
        reason,
      });

      return true;
    },

    abortAll(reason = "Wallet requests cancelled") {
      let count = 0;

      for (const [id, controller] of this.controllers) {
        controller.abort(reason);
        count += 1;

        this.emit("request:aborted", {
          id,
          reason,
        });
      }

      this.controllers.clear();
      this.inflight.clear();

      this.emit("requests:aborted", {
        count,
        reason,
      });

      return count;
    },

    // =======================================================
    // Wallet information
    // =======================================================

    getWallet(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}`,
        null,
        options
      );
    },

    getBalance(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/balance`,
        null,
        options
      );
    },

    getBalances(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/balances`,
        null,
        options
      );
    },

    getNonce(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/nonce`,
        null,
        options
      );
    },

    getHistory(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/history`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
        }
      );
    },

    getTransactions(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/transactions`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
        }
      );
    },

    // =======================================================
    // Transactions
    // =======================================================

    sendTransaction(payload, options = {}) {
      this.requireObject(payload, "Transaction payload");

      return this.request(
        "POST",
        "transactions",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    estimateFee(payload, options = {}) {
      this.requireObject(payload, "Transaction payload");

      return this.request(
        "POST",
        "transactions/estimate-fee",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    getTransaction(transactionHash, options = {}) {
      return this.request(
        "GET",
        `transactions/${this.encode(
          transactionHash,
          "transactionHash"
        )}`,
        null,
        options
      );
    },

    getTransactionStatus(transactionHash, options = {}) {
      return this.request(
        "GET",
        `transactions/${this.encode(
          transactionHash,
          "transactionHash"
        )}/status`,
        null,
        {
          ...options,
          cache: false,
        }
      );
    },

    getPendingTransactions(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/transactions/pending`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
          cache: options.cache ?? false,
        }
      );
    },

    // =======================================================
    // Tokens
    // =======================================================

    getTokenBalance(address, tokenAddress, options = {}) {
      const owner = this.encode(address, "address");
      const token = this.encode(tokenAddress, "tokenAddress");

      return this.request(
        "GET",
        `address/${owner}/tokens/${token}/balance`,
        null,
        options
      );
    },

    getTokenBalances(address, options = {}) {
      const owner = this.encode(address, "address");

      return this.request(
        "GET",
        `address/${owner}/tokens`,
        null,
        options
      );
    },

    transferToken(payload, options = {}) {
      this.requireObject(payload, "Token transfer payload");

      return this.request(
        "POST",
        "tokens/transfer",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    // =======================================================
    // Staking
    // =======================================================

    getStakingInfo(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/staking`,
        null,
        options
      );
    },

    getStakePositions(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/staking/positions`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
        }
      );
    },

    stake(payload, options = {}) {
      this.requireObject(payload, "Stake payload");

      return this.request(
        "POST",
        "staking/stake",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    unstake(payload, options = {}) {
      this.requireObject(payload, "Unstake payload");

      return this.request(
        "POST",
        "staking/unstake",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    claimRewards(payload, options = {}) {
      this.requireObject(payload, "Rewards payload");

      return this.request(
        "POST",
        "staking/claim",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    // =======================================================
    // Wallet activity and validation
    // =======================================================

    validateAddress(address, options = {}) {
      return this.request(
        "GET",
        `validate-address/${this.encode(address, "address")}`,
        null,
        {
          ...options,
          cache: false,
        }
      );
    },

    getActivity(address, options = {}) {
      return this.request(
        "GET",
        `address/${this.encode(address, "address")}/activity`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
        }
      );
    },

    // =======================================================
    // Security
    // =======================================================

    getSecuritySettings(options = {}) {
      return this.request(
        "GET",
        "security",
        null,
        options
      );
    },

    updateSecuritySettings(payload, options = {}) {
      this.requireObject(payload, "Security settings payload");

      return this.request(
        "PATCH",
        "security",
        payload,
        {
          ...options,
          cache: false,
        }
      );
    },

    // =======================================================
    // Events
    // =======================================================

    on(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXWalletError(
          "Callback must be a function.",
          { code: "INVALID_CALLBACK" }
        );
      }

      if (!this.events.has(eventName)) {
        this.events.set(eventName, new Set());
      }

      this.events.get(eventName).add(callback);

      return () => this.off(eventName, callback);
    },

    once(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXWalletError(
          "Callback must be a function.",
          { code: "INVALID_CALLBACK" }
        );
      }

      const wrapper = (payload) => {
        this.off(eventName, wrapper);
        callback(payload);
      };

      return this.on(eventName, wrapper);
    },

    off(eventName, callback) {
      const listeners = this.events.get(eventName);

      if (!listeners) {
        return false;
      }

      const removed = listeners.delete(callback);

      if (listeners.size === 0) {
        this.events.delete(eventName);
      }

      return removed;
    },

    emit(eventName, payload) {
      const listeners = this.events.get(eventName);

      if (!listeners) {
        return;
      }

      for (const callback of [...listeners]) {
        try {
          callback(payload);
        } catch (error) {
          if (root.console?.error) {
            root.console.error(
              `[BXWallet] Event "${eventName}" listener failed:`,
              error
            );
          }
        }
      }
    },

    // =======================================================
    // Status and lifecycle
    // =======================================================

    getStatus() {
      return {
        version: this.version,
        initialized: this.initialized,

        clientAvailable: Boolean(
          this.client &&
          typeof this.client.request === "function"
        ),

        cacheEntries: this.cache.size,
        inflightRequests: this.inflight.size,
        activeControllers: this.controllers.size,

        prefix: this.config.prefix,
      };
    },

    reset(options = {}) {
      if (options.abortRequests === true) {
        this.abortAll("Wallet client reset");
      }

      this.clearCache();
      this.inflight.clear();
      this.events.clear();

      if (options.disconnect === true) {
        this.client = null;
        this.initialized = false;
      }

      return this;
    },

    destroy() {
      this.abortAll("Wallet client destroyed");
      this.clearCache();

      this.emit("destroy", this.getStatus());

      this.events.clear();
      this.client = null;
      this.initialized = false;

      return this;
    },
  };

  // =========================================================
  // Global and CommonJS exports
  // =========================================================

  root.BXWallet = BXWallet;
  root.BXWalletError = BXWalletError;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BXWallet;
    module.exports.BXWallet = BXWallet;
    module.exports.BXWalletError = BXWalletError;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
