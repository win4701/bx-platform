/* =========================================================
 * BXS Network — bx-api/wallet.js
 * Version 3
 * Wallet API client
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
    }
  }

  const BXWallet = {
    config: {
      prefix: "/wallet",
      timeout: 15000,
      cacheTTL: 3000,
      maxCacheEntries: 200,
      defaultLimit: 20,
      maxLimit: 100,
    },

    client: null,
    initialized: false,
    cache: new Map(),
    inflight: new Map(),
    events: new Map(),

    initialize(options = {}) {
      this.config = { ...this.config, ...options };
      this.client =
        options.client ||
        root.BXAPI ||
        root.$api ||
        this.client;

      this.initialized = true;
      return this;
    },

    configure(options = {}) {
      this.config = { ...this.config, ...options };

      if (options.client) {
        this.setClient(options.client);
      }

      this.emit("configured", { ...this.config });
      return this;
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
      return this;
    },

    getClient() {
      if (!this.client) {
        this.client = root.BXAPI || root.$api || null;
      }

      if (!this.client || typeof this.client.request !== "function") {
        throw new BXWalletError(
          "BXAPI client is unavailable. Load api.js before wallet.js.",
          { code: "CLIENT_UNAVAILABLE" }
        );
      }

      return this.client;
    },

    endpoint(path = "") {
      const prefix = `/${String(this.config.prefix || "/wallet")
        .replace(/^\/+|\/+$/g, "")}`;

      const suffix = String(path).replace(/^\/+/g, "");
      return suffix ? `${prefix}/${suffix}` : prefix;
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

    pagination(options = {}) {
      return {
        page: Math.max(1, Number(options.page) || 1),
        limit: Math.min(
          this.config.maxLimit,
          Math.max(1, Number(options.limit) || this.config.defaultLimit)
        ),
        ...(options.sort ? { sort: options.sort } : {}),
        ...(options.order ? { order: options.order } : {}),
        ...(options.from ? { from: options.from } : {}),
        ...(options.to ? { to: options.to } : {}),
      };
    },

    cacheKey(method, endpoint, query) {
      let serialized = "";

      try {
        serialized = JSON.stringify(query || {});
      } catch {
        serialized = "";
      }

      return `${method}:${endpoint}:${serialized}`;
    },

    getCached(key) {
      const entry = this.cache.get(key);
      if (!entry) return undefined;

      if (Date.now() >= entry.expiresAt) {
        this.cache.delete(key);
        return undefined;
      }

      this.cache.delete(key);
      this.cache.set(key, entry);
      return entry.value;
    },

    setCached(key, value) {
      if (this.config.cacheTTL <= 0) return;

      this.cache.delete(key);
      this.cache.set(key, {
        value,
        expiresAt: Date.now() + this.config.cacheTTL,
      });

      while (this.cache.size > this.config.maxCacheEntries) {
        this.cache.delete(this.cache.keys().next().value);
      }
    },

    clearCache(pattern) {
      if (!pattern) {
        this.cache.clear();
        return;
      }

      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) this.cache.delete(key);
      }
    },

    async request(method, path, data, options = {}) {
      const client = this.getClient();
      const verb = String(method || "GET").toUpperCase();
      const endpoint = this.endpoint(path);
      const useCache = verb === "GET" && options.cache !== false;
      const key = this.cacheKey(verb, endpoint, options.query);

      if (useCache) {
        const cached = this.getCached(key);
        if (cached !== undefined) return cached;

        if (!options.signal && this.inflight.has(key)) {
          return this.inflight.get(key);
        }
      }

      const execute = async () => {
        try {
          const result = await client.request(
            verb,
            endpoint,
            data,
            {
              timeout: options.timeout ?? this.config.timeout,
              query: options.query,
              headers: options.headers,
              signal: options.signal,
              credentials: options.credentials,
              silent: false,
            }
          );

          if (useCache) {
            this.setCached(key, result);
          } else if (verb !== "GET") {
            this.clearCache();
          }

          this.emit("response", { method: verb, endpoint, result });
          return result;
        } catch (error) {
          const normalized =
            error instanceof BXWalletError
              ? error
              : new BXWalletError(
                  error?.message || "Wallet request failed.",
                  {
                    code: error?.code || "REQUEST_FAILED",
                    status: error?.status ?? error?.statusCode ?? null,
                    details: error?.details ?? null,
                  }
                );

          this.emit("error", {
            method: verb,
            endpoint,
            error: normalized,
          });

          throw normalized;
        }
      };

      if (useCache && !options.signal) {
        const promise = execute();
        this.inflight.set(key, promise);

        try {
          return await promise;
        } finally {
          this.inflight.delete(key);
        }
      }

      return execute();
    },

    // -------------------------------------------------------
    // Wallet information
    // -------------------------------------------------------

    getWallet(address, options = {}) {
      const id = this.encode(address, "address");
      return this.request("GET", `address/${id}`, null, options);
    },

    getBalance(address, options = {}) {
      const id = this.encode(address, "address");
      return this.request("GET", `address/${id}/balance`, null, options);
    },

    getBalances(address, options = {}) {
      const id = this.encode(address, "address");
      return this.request("GET", `address/${id}/balances`, null, options);
    },

    getNonce(address, options = {}) {
      const id = this.encode(address, "address");
      return this.request("GET", `address/${id}/nonce`, null, options);
    },

    getHistory(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request("GET", `address/${id}/history`, null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getTransactions(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request("GET", `address/${id}/transactions`, null, {
        ...options,
        query: this.pagination(options),
      });
    },

    // -------------------------------------------------------
    // Transactions
    // -------------------------------------------------------

    sendTransaction(payload, options = {}) {
      this.requireObject(payload, "Transaction payload");

      return this.request("POST", "transactions", payload, {
        ...options,
        cache: false,
      });
    },

    estimateFee(payload, options = {}) {
      this.requireObject(payload, "Transaction payload");

      return this.request("POST", "transactions/estimate-fee", payload, {
        ...options,
        cache: false,
      });
    },

    getTransaction(transactionHash, options = {}) {
      const hash = this.encode(transactionHash, "transactionHash");

      return this.request(
        "GET",
        `transactions/${hash}`,
        null,
        options
      );
    },

    getTransactionStatus(transactionHash, options = {}) {
      const hash = this.encode(transactionHash, "transactionHash");

      return this.request(
        "GET",
        `transactions/${hash}/status`,
        null,
        options
      );
    },

    getPendingTransactions(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request(
        "GET",
        `address/${id}/transactions/pending`,
        null,
        options
      );
    },

    // -------------------------------------------------------
    // Tokens
    // -------------------------------------------------------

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

      return this.request("POST", "tokens/transfer", payload, {
        ...options,
        cache: false,
      });
    },

    // -------------------------------------------------------
    // Staking
    // -------------------------------------------------------

    getStakingInfo(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request("GET", `address/${id}/staking`, null, options);
    },

    getStakePositions(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request(
        "GET",
        `address/${id}/staking/positions`,
        null,
        {
          ...options,
          query: this.pagination(options),
        }
      );
    },

    stake(payload, options = {}) {
      this.requireObject(payload, "Stake payload");

      return this.request("POST", "staking/stake", payload, {
        ...options,
        cache: false,
      });
    },

    unstake(payload, options = {}) {
      this.requireObject(payload, "Unstake payload");

      return this.request("POST", "staking/unstake", payload, {
        ...options,
        cache: false,
      });
    },

    claimRewards(payload, options = {}) {
      this.requireObject(payload, "Rewards payload");

      return this.request("POST", "staking/claim", payload, {
        ...options,
        cache: false,
      });
    },

    // -------------------------------------------------------
    // Wallet activity and validation
    // -------------------------------------------------------

    validateAddress(address, options = {}) {
      const value = this.encode(address, "address");

      return this.request(
        "GET",
        `validate-address/${value}`,
        null,
        options
      );
    },

    getActivity(address, options = {}) {
      const id = this.encode(address, "address");

      return this.request("GET", `address/${id}/activity`, null, {
        ...options,
        query: this.pagination(options),
      });
    },

    // -------------------------------------------------------
    // Security
    // -------------------------------------------------------

    getSecuritySettings(options = {}) {
      return this.request("GET", "security", null, options);
    },

    updateSecuritySettings(payload, options = {}) {
      this.requireObject(payload, "Security settings payload");

      return this.request("PATCH", "security", payload, {
        ...options,
        cache: false,
      });
    },

    // -------------------------------------------------------
    // Utility methods
    // -------------------------------------------------------

    requireObject(value, label) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new BXWalletError(`${label} must be an object.`, {
          code: "INVALID_ARGUMENT",
        });
      }
    },

    on(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXWalletError("Callback must be a function.", {
          code: "INVALID_CALLBACK",
        });
      }

      if (!this.events.has(eventName)) {
        this.events.set(eventName, new Set());
      }

      this.events.get(eventName).add(callback);
      return () => this.off(eventName, callback);
    },

    once(eventName, callback) {
      let unsubscribe;

      unsubscribe = this.on(eventName, (payload) => {
        unsubscribe();
        callback(payload);
      });

      return unsubscribe;
    },

    off(eventName, callback) {
      const listeners = this.events.get(eventName);
      if (!listeners) return false;

      const removed = listeners.delete(callback);

      if (listeners.size === 0) {
        this.events.delete(eventName);
      }

      return removed;
    },

    emit(eventName, payload) {
      const listeners = this.events.get(eventName);
      if (!listeners) return;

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

    getStatus() {
      return {
        initialized: this.initialized,
        clientAvailable: Boolean(
          this.client && typeof this.client.request === "function"
        ),
        cacheEntries: this.cache.size,
        inflightRequests: this.inflight.size,
        prefix: this.config.prefix,
      };
    },

    reset() {
      this.clearCache();
      this.inflight.clear();
      this.events.clear();
      return this;
    },
  };

  root.BXWallet = BXWallet;
  root.BXWalletError = BXWalletError;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BXWallet;
    module.exports.BXWallet = BXWallet;
    module.exports.BXWalletError = BXWalletError;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
