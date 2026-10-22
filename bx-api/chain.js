
"use strict";

/**
 * BXS Network — Chain API Integration
 * Version 3.0.0
 *
 * Responsibilities:
 * - Blockchain information
 * - Blocks and transactions
 * - Mempool and validators
 * - Consensus and genesis
 * - Network synchronization
 * - Forks and checkpoints
 * - Statistics and analytics
 *
 * Uses the shared BXAPI client when available.
 * Browser + CommonJS compatible.
 */

class BXChainAPIError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXChainAPIError";
    this.code = options.code || "CHAIN_API_ERROR";
    this.status = options.status ?? null;
    this.endpoint = options.endpoint ?? null;
    this.details = options.details ?? null;
    this.cause = options.cause;
  }
}

class BXChainAPI {
  static version = "3.0.0";

  static defaults = {
    prefix: "/chain",
    cacheTTL: 3000,
    maxCacheEntries: 300,
    timeout: 15000
  };

  static config = { ...this.defaults };
  static cache = new Map();
  static inflight = new Map();
  static listeners = new Map();
  static client = null;
  static initialized = false;

  /* ==========================================
     INITIALIZATION
  ========================================== */

  static initialize(options = {}) {
    this.config = {
      ...this.defaults,
      ...this.config,
      ...options
    };

    if (!this.config.prefix.startsWith("/")) {
      this.config.prefix = `/${this.config.prefix}`;
    }

    this.config.prefix = this.config.prefix.replace(/\/+$/, "");

    this.client =
      options.client ||
      this.getGlobal("BXAPI") ||
      this.getGlobal("$api") ||
      null;

    this.initialized = true;

    this.emit("initialized", this.getStatus());

    return this;
  }

  static getGlobal(name) {
    if (typeof window !== "undefined" && window[name]) {
      return window[name];
    }

    if (typeof globalThis !== "undefined" && globalThis[name]) {
      return globalThis[name];
    }

    return null;
  }

  static getClient() {
    if (
      this.client &&
      typeof this.client.request === "function"
    ) {
      return this.client;
    }

    const client = this.getGlobal("BXAPI") ||
      this.getGlobal("$api");

    if (client && typeof client.request === "function") {
      this.client = client;
      return client;
    }

    return null;
  }

  static setClient(client) {
    if (!client || typeof client.request !== "function") {
      throw new TypeError(
        "Client must expose a request(method, endpoint, data, options) method"
      );
    }

    this.client = client;

    return this;
  }

  static configure(options = {}) {
    this.config = {
      ...this.config,
      ...options
    };

    if (options.prefix !== undefined) {
      this.config.prefix = `/${String(options.prefix)
        .replace(/^\/+|\/+$/g, "")}`;
    }

    return this;
  }

  /* ==========================================
     REQUEST HELPERS
  ========================================== */

  static buildEndpoint(path) {
    const prefix = this.config.prefix;
    const cleanPath = String(path).replace(/^\/+/, "");

    return `${prefix}/${cleanPath}`;
  }

  static cacheKey(method, endpoint, query) {
    let serializedQuery = "";

    if (query instanceof URLSearchParams) {
      serializedQuery = query.toString();
    } else if (query && typeof query === "object") {
      serializedQuery = JSON.stringify(
        Object.keys(query)
          .sort()
          .reduce((result, key) => {
            result[key] = query[key];
            return result;
          }, {})
      );
    }

    return `${method}:${endpoint}:${serializedQuery}`;
  }

  static getCached(key) {
    const entry = this.cache.get(key);

    if (!entry) return null;

    if (Date.now() >= entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    return entry.value;
  }

  static setCached(key, value) {
    if (this.config.cacheTTL <= 0) return value;

    while (this.cache.size >= this.config.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;

      if (oldestKey === undefined) break;

      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.config.cacheTTL
    });

    return value;
  }

  static invalidateCache(prefix = "") {
    if (!prefix) {
      this.cache.clear();
      return;
    }

    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  static async request(method, path, data = null, options = {}) {
    const client = this.getClient();

    if (!client) {
      throw new BXChainAPIError(
        "BXAPI client is unavailable. Load api.js before chain.js.",
        { code: "CLIENT_UNAVAILABLE" }
      );
    }

    const endpoint = this.buildEndpoint(path);
    const verb = String(method).toUpperCase();
    const cacheable = verb === "GET" && options.cache !== false;

    const key = this.cacheKey(
      verb,
      endpoint,
      options.query
    );

    if (cacheable) {
      const cached = this.getCached(key);

      if (cached !== null) {
        return cached;
      }

      if (this.inflight.has(key)) {
        return this.inflight.get(key);
      }
    }

    const requestPromise = (async () => {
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
            silent: false
          }
        );

        if (cacheable) {
          this.setCached(key, result);
        }

        this.emit("request:success", {
          method: verb,
          endpoint
        });

        return result;
      } catch (error) {
        const normalized = new BXChainAPIError(
          error?.message || "Chain API request failed",
          {
            code: error?.code || "CHAIN_API_ERROR",
            status: error?.status ?? null,
            endpoint,
            details: error?.details ?? null,
            cause: error
          }
        );

        this.emit("request:error", {
          method: verb,
          endpoint,
          error: normalized
        });

        throw normalized;
      } finally {
        this.inflight.delete(key);
      }
    })();

    if (cacheable) {
      this.inflight.set(key, requestPromise);
    }

    return requestPromise;
  }

  static get(path, query = null, options = {}) {
    return this.request("GET", path, null, {
      ...options,
      query
    });
  }

  static post(path, data = null, options = {}) {
    this.invalidateCache();

    return this.request("POST", path, data, {
      ...options,
      cache: false
    });
  }

  static put(path, data = null, options = {}) {
    this.invalidateCache();

    return this.request("PUT", path, data, {
      ...options,
      cache: false
    });
  }

  static patch(path, data = null, options = {}) {
    this.invalidateCache();

    return this.request("PATCH", path, data, {
      ...options,
      cache: false
    });
  }

  static delete(path, options = {}) {
    this.invalidateCache();

    return this.request("DELETE", path, null, {
      ...options,
      cache: false
    });
  }

  /* ==========================================
     BLOCKCHAIN
  ========================================== */

  static getBlockchain(options = {}) {
    return this.get("blockchain", null, options);
  }

  static getChainInfo(options = {}) {
    return this.get("info", null, options);
  }

  static getChainStatus(options = {}) {
    return this.get("status", null, options);
  }

  static getHealth(options = {}) {
    return this.get("health", null, options);
  }

  /* ==========================================
     BLOCKS
  ========================================== */

  static getBlocks(query = {}, options = {}) {
    return this.get("blocks", query, options);
  }

  static getBlock(identifier, options = {}) {
    return this.get(
      `blocks/${encodeURIComponent(identifier)}`,
      null,
      options
    );
  }

  static getBlockByHeight(height, options = {}) {
    return this.getBlock(height, options);
  }

  static getBlockByHash(hash, options = {}) {
    return this.get(
      `blocks/hash/${encodeURIComponent(hash)}`,
      null,
      options
    );
  }

  static getLatestBlock(options = {}) {
    return this.get("latest-block", null, options);
  }

  /* ==========================================
     TRANSACTIONS
  ========================================== */

  static getTransactions(query = {}, options = {}) {
    return this.get("transactions", query, options);
  }

  static getTransaction(hash, options = {}) {
    return this.get(
      `transactions/${encodeURIComponent(hash)}`,
      null,
      options
    );
  }

  static submitTransaction(transaction, options = {}) {
    return this.post("transactions", transaction, options);
  }

  static getTransactionStatus(hash, options = {}) {
    return this.get(
      `transactions/${encodeURIComponent(hash)}/status`,
      null,
      options
    );
  }

  /* ==========================================
     MEMPOOL
  ========================================== */

  static getMempool(query = {}, options = {}) {
    return this.get("mempool", query, options);
  }

  static getMempoolStatistics(options = {}) {
    return this.get("mempool/statistics", null, options);
  }

  /* ==========================================
     VALIDATORS
  ========================================== */

  static getValidators(query = {}, options = {}) {
    return this.get("validators", query, options);
  }

  static getValidator(address, options = {}) {
    return this.get(
      `validators/${encodeURIComponent(address)}`,
      null,
      options
    );
  }

  /* ==========================================
     CONSENSUS
  ========================================== */

  static getConsensus(options = {}) {
    return this.get("consensus", null, options);
  }

  /* ==========================================
     GENESIS
  ========================================== */

  static getGenesis(options = {}) {
    return this.get("genesis", null, options);
  }

  /* ==========================================
     NETWORK AND PEERS
  ========================================== */

  static getNetwork(options = {}) {
    return this.get("network", null, options);
  }

  static getPeers(query = {}, options = {}) {
    return this.get("peers", query, options);
  }

  /* ==========================================
     SYNCHRONIZATION
  ========================================== */

  static getSynchronization(options = {}) {
    return this.get("synchronization", null, options);
  }

  /* ==========================================
     FORKS
  ========================================== */

  static getForks(query = {}, options = {}) {
    return this.get("forks", query, options);
  }

  static getFork(id, options = {}) {
    return this.get(
      `forks/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  /* ==========================================
     CHECKPOINTS
  ========================================== */

  static getCheckpoints(query = {}, options = {}) {
    return this.get("checkpoints", query, options);
  }

  static getCheckpoint(id, options = {}) {
    return this.get(
      `checkpoints/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  /* ==========================================
     STATISTICS AND ANALYTICS
  ========================================== */

  static getStatistics(options = {}) {
    return this.get("statistics", null, options);
  }

  static getAnalytics(query = {}, options = {}) {
    return this.get("analytics", query, options);
  }

  /* ==========================================
     NOTIFICATIONS
  ========================================== */

  static getNotifications(query = {}, options = {}) {
    return this.get("notifications", query, options);
  }

  static markNotificationRead(id, options = {}) {
    return this.patch(
      `notifications/${encodeURIComponent(id)}`,
      { read: true },
      options
    );
  }

  static markAllNotificationsRead(options = {}) {
    return this.post(
      "notifications/read-all",
      {},
      options
    );
  }

  /* ==========================================
     EVENTS
  ========================================== */

  static on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Callback must be a function");
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    this.listeners.get(eventName).add(callback);

    return () => this.off(eventName, callback);
  }

  static once(eventName, callback) {
    let unsubscribe;

    unsubscribe = this.on(eventName, payload => {
      unsubscribe();
      callback(payload);
    });

    return unsubscribe;
  }

  static off(eventName, callback) {
    const listeners = this.listeners.get(eventName);

    if (!listeners) return false;

    const removed = listeners.delete(callback);

    if (listeners.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const listeners = this.listeners.get(eventName);

    if (!listeners) return;

    for (const listener of listeners) {
      try {
        listener(payload);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error("[BXChainAPI] Listener error:", error);
        }
      }
    }
  }

  /* ==========================================
     STATUS AND CLEANUP
  ========================================== */

  static getStatus() {
    return {
      name: "BXChainAPI",
      version: this.version,
      initialized: this.initialized,
      clientAvailable: Boolean(this.getClient()),
      prefix: this.config.prefix,
      cacheEntries: this.cache.size,
      inflightRequests: this.inflight.size
    };
  }

  static reset(options = {}) {
    this.invalidateCache();
    this.listeners.clear();

    if (options.client !== false) {
      this.client = null;
    }

    this.initialized = false;
  }
}

/* ==========================================
   GLOBAL EXPORTS
========================================== */

if (typeof window !== "undefined") {
  window.BXChainAPI = BXChainAPI;
  window.BXChainAPIError = BXChainAPIError;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXChainAPI;
  module.exports.BXChainAPI = BXChainAPI;
  module.exports.BXChainAPIError = BXChainAPIError;
}

