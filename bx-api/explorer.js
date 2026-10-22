
"use strict";

/**
 * BXS Network — Blockchain Explorer API
 * Version 3.0.0
 *
 * Responsibilities:
 * - Search blocks, transactions, addresses and contracts
 * - Retrieve blockchain and transaction details
 * - Provide paginated explorer queries
 * - Normalize explorer responses
 * - Cache read-only queries
 *
 * Depends on BXAPI from api.js.
 * Browser + CommonJS compatible.
 */

class BXExplorerError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXExplorerError";
    this.code = options.code || "EXPLORER_ERROR";
    this.status = options.status ?? null;
    this.endpoint = options.endpoint ?? null;
    this.details = options.details ?? null;
    this.cause = options.cause;
  }
}

class BXExplorer {
  static version = "3.0.0";

  static defaults = {
    prefix: "/explorer",
    timeout: 15000,
    cacheTTL: 3000,
    maxCacheEntries: 300,
    defaultLimit: 20,
    maxLimit: 100
  };

  static config = { ...this.defaults };
  static client = null;
  static cache = new Map();
  static inflight = new Map();
  static listeners = new Map();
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

    this.config.prefix = `/${String(this.config.prefix)
      .replace(/^\/+|\/+$/g, "")}`;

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
    if (this.client && typeof this.client.request === "function") {
      return this.client;
    }

    const client =
      this.getGlobal("BXAPI") ||
      this.getGlobal("$api");

    if (client && typeof client.request === "function") {
      this.client = client;
      return client;
    }

    throw new BXExplorerError(
      "BXAPI client is unavailable. Load api.js first.",
      { code: "CLIENT_UNAVAILABLE" }
    );
  }

  static setClient(client) {
    if (!client || typeof client.request !== "function") {
      throw new TypeError(
        "Client must expose request(method, endpoint, data, options)"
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
     VALIDATION
  ========================================== */

  static requireIdentifier(value, name = "Identifier") {
    if (
      (typeof value !== "string" && typeof value !== "number") ||
      String(value).trim() === ""
    ) {
      throw new BXExplorerError(
        `${name} must be a non-empty string or number`,
        { code: "INVALID_IDENTIFIER" }
      );
    }

    return String(value).trim();
  }

  static normalizePagination(query = {}) {
    if (!query || typeof query !== "object" || Array.isArray(query)) {
      throw new BXExplorerError(
        "Query must be an object",
        { code: "INVALID_QUERY" }
      );
    }

    const limit = Number(query.limit ?? this.config.defaultLimit);
    const page = Number(query.page ?? 1);

    if (!Number.isInteger(limit) || limit < 1) {
      throw new BXExplorerError(
        "limit must be a positive integer",
        { code: "INVALID_PAGINATION" }
      );
    }

    if (!Number.isInteger(page) || page < 1) {
      throw new BXExplorerError(
        "page must be a positive integer",
        { code: "INVALID_PAGINATION" }
      );
    }

    return {
      ...query,
      limit: Math.min(limit, this.config.maxLimit),
      page
    };
  }

  static encode(value, name) {
    return encodeURIComponent(this.requireIdentifier(value, name));
  }

  /* ==========================================
     CACHE
  ========================================== */

  static makeCacheKey(method, endpoint, query) {
    let serialized = "";

    if (query instanceof URLSearchParams) {
      serialized = query.toString();
    } else if (query && typeof query === "object") {
      serialized = JSON.stringify(
        Object.keys(query)
          .sort()
          .reduce((result, key) => {
            result[key] = query[key];
            return result;
          }, {})
      );
    }

    return `${method}:${endpoint}:${serialized}`;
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
      const oldest = this.cache.keys().next().value;

      if (oldest === undefined) break;

      this.cache.delete(oldest);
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

  /* ==========================================
     CORE REQUEST
  ========================================== */

  static async request(method, path, data = null, options = {}) {
    const client = this.getClient();
    const endpoint = `${this.config.prefix}/${String(path).replace(/^\/+/, "")}`;
    const verb = String(method).toUpperCase();

    const cacheable =
      verb === "GET" &&
      options.cache !== false &&
      options.signal === undefined;

    const key = this.makeCacheKey(
      verb,
      endpoint,
      options.query
    );

    if (cacheable) {
      const cached = this.getCached(key);

      if (cached !== null) return cached;

      if (this.inflight.has(key)) {
        return this.inflight.get(key);
      }
    }

    const promise = (async () => {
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
            credentials: options.credentials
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
        const normalized = new BXExplorerError(
          error?.message || "Explorer request failed",
          {
            code: error?.code || "EXPLORER_REQUEST_FAILED",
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
      this.inflight.set(key, promise);
    }

    return promise;
  }

  static get(path, query = null, options = {}) {
    return this.request("GET", path, null, {
      ...options,
      query
    });
  }

  /* ==========================================
     SEARCH
  ========================================== */

  static search(query, options = {}) {
    query = this.requireIdentifier(query, "Search query");

    return this.get(
      `search/${this.encode(query, "Search query")}`,
      null,
      options
    );
  }

  static searchAll(query, options = {}) {
    query = this.requireIdentifier(query, "Search query");

    return this.get(
      "search",
      { q: query },
      options
    );
  }

  /* ==========================================
     BLOCKS
  ========================================== */

  static getBlocks(query = {}, options = {}) {
    return this.get(
      "blocks",
      this.normalizePagination(query),
      options
    );
  }

  static getBlock(identifier, options = {}) {
    identifier = this.encode(identifier, "Block identifier");

    return this.get(`block/${identifier}`, null, options);
  }

  static getBlockByHeight(height, options = {}) {
    return this.getBlock(height, options);
  }

  static getBlockByHash(hash, options = {}) {
    hash = this.encode(hash, "Block hash");

    return this.get(`block/hash/${hash}`, null, options);
  }

  static getLatestBlock(options = {}) {
    return this.get("block/latest", null, options);
  }

  /* ==========================================
     TRANSACTIONS
  ========================================== */

  static getTransactions(query = {}, options = {}) {
    return this.get(
      "transactions",
      this.normalizePagination(query),
      options
    );
  }

  static getTransaction(hash, options = {}) {
    hash = this.encode(hash, "Transaction hash");

    return this.get(`tx/${hash}`, null, options);
  }

  static getTransactionStatus(hash, options = {}) {
    hash = this.encode(hash, "Transaction hash");

    return this.get(`tx/${hash}/status`, null, options);
  }

  /* ==========================================
     ADDRESSES
  ========================================== */

  static getAddress(address, options = {}) {
    address = this.encode(address, "Address");

    return this.get(`address/${address}`, null, options);
  }

  static getAddressBalance(address, options = {}) {
    address = this.encode(address, "Address");

    return this.get(
      `address/${address}/balance`,
      null,
      options
    );
  }

  static getAddressTransactions(address, query = {}, options = {}) {
    address = this.encode(address, "Address");

    return this.get(
      `address/${address}/transactions`,
      this.normalizePagination(query),
      options
    );
  }

  /* ==========================================
     CONTRACTS AND TOKENS
  ========================================== */

  static getContract(address, options = {}) {
    address = this.encode(address, "Contract address");

    return this.get(`contract/${address}`, null, options);
  }

  static getContractCode(address, options = {}) {
    address = this.encode(address, "Contract address");

    return this.get(
      `contract/${address}/code`,
      null,
      options
    );
  }

  static getContractTransactions(address, query = {}, options = {}) {
    address = this.encode(address, "Contract address");

    return this.get(
      `contract/${address}/transactions`,
      this.normalizePagination(query),
      options
    );
  }

  static getTokens(query = {}, options = {}) {
    return this.get(
      "tokens",
      this.normalizePagination(query),
      options
    );
  }

  static getToken(address, options = {}) {
    address = this.encode(address, "Token address");

    return this.get(`token/${address}`, null, options);
  }

  /* ==========================================
     VALIDATORS
  ========================================== */

  static getValidators(query = {}, options = {}) {
    return this.get(
      "validators",
      this.normalizePagination(query),
      options
    );
  }

  static getValidator(address, options = {}) {
    address = this.encode(address, "Validator address");

    return this.get(`validator/${address}`, null, options);
  }

  /* ==========================================
     CHAIN INFORMATION
  ========================================== */

  static getChainInfo(options = {}) {
    return this.get("chain", null, options);
  }

  static getNetworkStats(options = {}) {
    return this.get("stats", null, options);
  }

  /* ==========================================
     NORMALIZATION HELPERS
  ========================================== */

  static extractList(response, keys = []) {
    if (Array.isArray(response)) return response;

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of keys) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
    }

    if (Array.isArray(response.data)) {
      return response.data;
    }

    if (Array.isArray(response.items)) {
      return response.items;
    }

    return [];
  }

  static normalizePage(response, requestedPage = 1, requestedLimit = 20) {
    const items = this.extractList(response, [
      "items",
      "results",
      "blocks",
      "transactions",
      "validators",
      "tokens"
    ]);

    const source =
      response && typeof response === "object"
        ? response
        : {};

    return {
      items,
      page: Number(source.page ?? source.pagination?.page ?? requestedPage),
      limit: Number(source.limit ?? source.pagination?.limit ?? requestedLimit),
      total: Number(source.total ?? source.pagination?.total ?? items.length),
      totalPages: Number(
        source.totalPages ??
        source.pagination?.totalPages ??
        Math.ceil(
          Number(source.total ?? items.length) /
          Number(source.limit ?? requestedLimit)
        )
      ),
      hasMore: Boolean(
        source.hasMore ??
        source.pagination?.hasMore ??
        false
      )
    };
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
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) return false;

    const removed = callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) return;

    for (const callback of callbacks) {
      try {
        callback(payload);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error("[BXExplorer] Listener error:", error);
        }
      }
    }
  }

  /* ==========================================
     STATUS AND RESET
  ========================================== */

  static getStatus() {
    return {
      name: "BXExplorer",
      version: this.version,
      initialized: this.initialized,
      clientAvailable: Boolean(
        this.client ||
        this.getGlobal("BXAPI") ||
        this.getGlobal("$api")
      ),
      prefix: this.config.prefix,
      cacheEntries: this.cache.size,
      pendingRequests: this.inflight.size
    };
  }

  static reset(options = {}) {
    this.cache.clear();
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
  window.BXExplorer = BXExplorer;
  window.BXExplorerError = BXExplorerError;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXExplorer;
  module.exports.BXExplorer = BXExplorer;
  module.exports.BXExplorerError = BXExplorerError;
}
