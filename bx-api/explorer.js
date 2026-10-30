
"use strict";

/**
 * BXS Network — Blockchain Explorer API
 * Version 4.2.0
 *
 * Responsibilities:
 * - Search blocks, transactions, addresses and contracts
 * - Retrieve blockchain and transaction details
 * - Provide paginated explorer queries
 * - Normalize explorer responses
 * - Cache read-only queries
 * - Deduplicate identical concurrent GET requests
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

    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

class BXExplorer {
  static version = "4.2.0";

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
    this.requireObject(options, "Initialization options");

    const nextConfig = {
      ...this.config,
      ...options
    };

    delete nextConfig.client;

    this.validateConfig(nextConfig);

    this.config = nextConfig;
    this.normalizePrefix();

    if (options.client !== undefined) {
      this.setClient(options.client);
    } else if (!this.client) {
      this.client =
        this.getGlobal("BXAPI") ||
        this.getGlobal("$api") ||
        null;
    }

    this.initialized = true;

    this.emit("initialized", this.getStatus());

    return this;
  }

  static getGlobal(name) {
    if (
      typeof window !== "undefined" &&
      window[name]
    ) {
      return window[name];
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis[name]
    ) {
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

    const client =
      this.getGlobal("BXAPI") ||
      this.getGlobal("$api");

    if (
      client &&
      typeof client.request === "function"
    ) {
      this.client = client;
      return client;
    }

    throw new BXExplorerError(
      "BXAPI client is unavailable. Load api.js first.",
      { code: "CLIENT_UNAVAILABLE" }
    );
  }

  static setClient(client) {
    if (
      !client ||
      typeof client.request !== "function"
    ) {
      throw new TypeError(
        "Client must expose request(method, endpoint, data, options)"
      );
    }

    this.client = client;

    return this;
  }

  static configure(options = {}) {
    this.requireObject(options, "Configuration options");

    const nextConfig = {
      ...this.config,
      ...options
    };

    this.validateConfig(nextConfig);

    this.config = nextConfig;
    this.normalizePrefix();

    this.emit("configured", this.getStatus());

    return this;
  }

  static validateConfig(config) {
    const positiveIntegers = [
      "timeout",
      "maxCacheEntries",
      "defaultLimit",
      "maxLimit"
    ];

    for (const key of positiveIntegers) {
      if (
        !Number.isSafeInteger(config[key]) ||
        config[key] < 1
      ) {
        throw new BXExplorerError(
          `${key} must be a positive integer`,
          { code: "INVALID_CONFIG" }
        );
      }
    }

    if (
      !Number.isFinite(config.cacheTTL) ||
      config.cacheTTL < 0
    ) {
      throw new BXExplorerError(
        "cacheTTL must be a non-negative number",
        { code: "INVALID_CONFIG" }
      );
    }

    if (config.defaultLimit > config.maxLimit) {
      throw new BXExplorerError(
        "defaultLimit cannot exceed maxLimit",
        { code: "INVALID_CONFIG" }
      );
    }

    if (
      typeof config.prefix !== "string" ||
      !config.prefix.trim()
    ) {
      throw new BXExplorerError(
        "prefix must be a non-empty string",
        { code: "INVALID_CONFIG" }
      );
    }
  }

  static normalizePrefix() {
    const prefix = String(this.config.prefix)
      .trim()
      .replace(/^\/+|\/+$/g, "");

    if (!prefix) {
      throw new BXExplorerError(
        "Explorer prefix cannot be empty",
        { code: "INVALID_CONFIG" }
      );
    }

    this.config.prefix = `/${prefix}`;
  }

  /* ==========================================
     VALIDATION
  ========================================== */

  static requireObject(value, name = "Value") {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new BXExplorerError(
        `${name} must be an object`,
        { code: "INVALID_INPUT" }
      );
    }
  }

  static requireIdentifier(
    value,
    name = "Identifier"
  ) {
    if (
      (typeof value !== "string" &&
        typeof value !== "number") ||
      String(value).trim() === ""
    ) {
      throw new BXExplorerError(
        `${name} must be a non-empty string or number`,
        { code: "INVALID_IDENTIFIER" }
      );
    }

    return String(value).trim();
  }

  static validateSignal(signal) {
    if (signal === undefined || signal === null) {
      return;
    }

    if (
      typeof signal.aborted !== "boolean" ||
      typeof signal.addEventListener !== "function"
    ) {
      throw new BXExplorerError(
        "Invalid AbortSignal",
        { code: "INVALID_SIGNAL" }
      );
    }

    if (signal.aborted) {
      throw new BXExplorerError(
        "Request was cancelled",
        { code: "REQUEST_ABORTED" }
      );
    }
  }

  static normalizePagination(query = {}) {
    this.requireObject(query, "Query");

    const limit = Number(
      query.limit ?? this.config.defaultLimit
    );

    const page = Number(query.page ?? 1);

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1
    ) {
      throw new BXExplorerError(
        "limit must be a positive integer",
        { code: "INVALID_PAGINATION" }
      );
    }

    if (
      !Number.isSafeInteger(page) ||
      page < 1
    ) {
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
    return encodeURIComponent(
      this.requireIdentifier(value, name)
    );
  }

  static normalizeEndpoint(path) {
    if (
      typeof path !== "string" ||
      !path.trim()
    ) {
      throw new BXExplorerError(
        "Endpoint path must be a non-empty string",
        { code: "INVALID_ENDPOINT" }
      );
    }

    const normalized = path.trim().replace(/^\/+/, "");

    if (
      normalized.includes("..") ||
      normalized.includes("?") ||
      normalized.includes("#")
    ) {
      throw new BXExplorerError(
        "Invalid explorer endpoint path",
        { code: "INVALID_ENDPOINT" }
      );
    }

    return `${this.config.prefix}/${normalized}`;
  }

  /* ==========================================
     CACHE KEY
  ========================================== */

  static stableSerialize(value) {
    if (value === null) {
      return "null";
    }

    if (value === undefined) {
      return "undefined";
    }

    if (typeof value !== "object") {
      if (typeof value === "bigint") {
        return JSON.stringify(`${value.toString()}n`);
      }

      return JSON.stringify(value);
    }

    if (value instanceof URLSearchParams) {
      return JSON.stringify(
        Array.from(value.entries()).sort(
          (a, b) =>
            a[0].localeCompare(b[0]) ||
            a[1].localeCompare(b[1])
        )
      );
    }

    if (Array.isArray(value)) {
      return `[${value
        .map(item => this.stableSerialize(item))
        .join(",")}]`;
    }

    const keys = Object.keys(value).sort();

    return `{${keys
      .map(key =>
        `${JSON.stringify(key)}:${this.stableSerialize(value[key])}`
      )
      .join(",")}}`;
  }

  static makeCacheKey(method, endpoint, query) {
    return [
      String(method).toUpperCase(),
      endpoint,
      this.stableSerialize(query ?? null)
    ].join(":");
  }

  /* ==========================================
     CACHE
  ========================================== */

  static getCached(key) {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    if (Date.now() >= entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    // Refresh insertion order for LRU behavior.
    this.cache.delete(key);
    this.cache.set(key, entry);

    return entry.value;
  }

  static setCached(key, value) {
    if (this.config.cacheTTL <= 0) {
      return value;
    }

    if (this.config.maxCacheEntries <= 0) {
      return value;
    }

    while (
      this.cache.size >= this.config.maxCacheEntries
    ) {
      const oldest = this.cache.keys().next().value;

      if (oldest === undefined) {
        break;
      }

      this.cache.delete(oldest);
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.config.cacheTTL
    });

    this.emit("cache:set", { key });

    return value;
  }

  static invalidateCache(prefix = "") {
    if (!prefix) {
      const count = this.cache.size;

      this.cache.clear();

      this.emit("cache:invalidated", {
        prefix: null,
        count
      });

      return count;
    }

    let count = 0;

    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) {
        this.cache.delete(key);
        count += 1;
      }
    }

    this.emit("cache:invalidated", {
      prefix,
      count
    });

    return count;
  }

  static clearExpiredCache() {
    const now = Date.now();
    let removed = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now >= entry.expiresAt) {
        this.cache.delete(key);
        removed += 1;
      }
    }

    return removed;
  }

  static getCacheStatus() {
    return {
      entries: this.cache.size,
      maxEntries: this.config.maxCacheEntries,
      ttl: this.config.cacheTTL,
      pendingRequests: this.inflight.size
    };
  }

  /* ==========================================
     CORE REQUEST
  ========================================== */

  static async request(
    method,
    path,
    data = null,
    options = {}
  ) {
    this.requireObject(options, "Request options");

    const verb = String(method).toUpperCase();

    if (!/^[A-Z]+$/.test(verb)) {
      throw new BXExplorerError(
        "Invalid HTTP method",
        { code: "INVALID_METHOD" }
      );
    }

    this.validateSignal(options.signal);

    const client = this.getClient();
    const endpoint = this.normalizeEndpoint(path);

    const timeout = options.timeout ?? this.config.timeout;

    if (
      !Number.isSafeInteger(timeout) ||
      timeout < 1
    ) {
      throw new BXExplorerError(
        "Request timeout must be a positive integer",
        { code: "INVALID_TIMEOUT" }
      );
    }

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

      if (cached !== null) {
        this.emit("cache:hit", {
          method: verb,
          endpoint
        });

        return cached;
      }

      if (this.inflight.has(key)) {
        this.emit("request:deduplicated", {
          method: verb,
          endpoint
        });

        return this.inflight.get(key);
      }
    }

    /*
     * Start the client request in a microtask.
     * This ensures the promise is registered before
     * its finally handler can run.
     */
    const promise = Promise.resolve()
      .then(() => {
        this.validateSignal(options.signal);

        return client.request(
          verb,
          endpoint,
          data,
          {
            timeout,
            query: options.query,
            headers: options.headers,
            signal: options.signal,
            credentials: options.credentials
          }
        );
      })
      .then(result => {
        if (cacheable) {
          this.setCached(key, result);
        }

        this.emit("request:success", {
          method: verb,
          endpoint
        });

        return result;
      })
      .catch(error => {
        const normalized =
          error instanceof BXExplorerError
            ? error
            : new BXExplorerError(
                error?.message || "Explorer request failed",
                {
                  code:
                    error?.code ||
                    "EXPLORER_REQUEST_FAILED",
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
      })
      .finally(() => {
        /*
         * Delete only if this is still the registered
         * promise for this cache key.
         */
        if (
          cacheable &&
          this.inflight.get(key) === promise
        ) {
          this.inflight.delete(key);
        }
      });

    if (cacheable) {
      this.inflight.set(key, promise);
    }

    return promise;
  }

  static get(path, query = null, options = {}) {
    return this.request(
      "GET",
      path,
      null,
      {
        ...options,
        query
      }
    );
  }

  /* ==========================================
     SEARCH
  ========================================== */

  static search(query, options = {}) {
    query = this.requireIdentifier(
      query,
      "Search query"
    );

    return this.get(
      `search/${this.encode(query, "Search query")}`,
      null,
      options
    );
  }

  static searchAll(query, options = {}) {
    query = this.requireIdentifier(
      query,
      "Search query"
    );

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
    identifier = this.encode(
      identifier,
      "Block identifier"
    );

    return this.get(
      `block/${identifier}`,
      null,
      options
    );
  }

  static getBlockByHeight(height, options = {}) {
    return this.getBlock(height, options);
  }

  static getBlockByHash(hash, options = {}) {
    hash = this.encode(hash, "Block hash");

    return this.get(
      `block/hash/${hash}`,
      null,
      options
    );
  }

  static getLatestBlock(options = {}) {
    return this.get(
      "block/latest",
      null,
      options
    );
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

    return this.get(
      `tx/${hash}`,
      null,
      options
    );
  }

  static getTransactionStatus(hash, options = {}) {
    hash = this.encode(hash, "Transaction hash");

    return this.get(
      `tx/${hash}/status`,
      null,
      options
    );
  }

  /* ==========================================
     ADDRESSES
  ========================================== */

  static getAddress(address, options = {}) {
    address = this.encode(address, "Address");

    return this.get(
      `address/${address}`,
      null,
      options
    );
  }

  static getAddressBalance(address, options = {}) {
    address = this.encode(address, "Address");

    return this.get(
      `address/${address}/balance`,
      null,
      options
    );
  }

  static getAddressTransactions(
    address,
    query = {},
    options = {}
  ) {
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
    address = this.encode(
      address,
      "Contract address"
    );

    return this.get(
      `contract/${address}`,
      null,
      options
    );
  }

  static getContractCode(address, options = {}) {
    address = this.encode(
      address,
      "Contract address"
    );

    return this.get(
      `contract/${address}/code`,
      null,
      options
    );
  }

  static getContractTransactions(
    address,
    query = {},
    options = {}
  ) {
    address = this.encode(
      address,
      "Contract address"
    );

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

    return this.get(
      `token/${address}`,
      null,
      options
    );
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
    address = this.encode(
      address,
      "Validator address"
    );

    return this.get(
      `validator/${address}`,
      null,
      options
    );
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
    if (Array.isArray(response)) {
      return response;
    }

    if (
      !response ||
      typeof response !== "object"
    ) {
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

  static normalizePage(
    response,
    requestedPage = 1,
    requestedLimit = 20
  ) {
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

    const page = Number(
      source.page ??
      source.pagination?.page ??
      requestedPage
    );

    const limit = Number(
      source.limit ??
      source.pagination?.limit ??
      requestedLimit
    );

    const total = Number(
      source.total ??
      source.pagination?.total ??
      items.length
    );

    const totalPages = Number(
      source.totalPages ??
      source.pagination?.totalPages ??
      Math.ceil(total / Math.max(limit, 1))
    );

    return {
      items,
      page,
      limit,
      total,
      totalPages,
      hasMore: Boolean(
        source.hasMore ??
        source.pagination?.hasMore ??
        page < totalPages
      )
    };
  }

  /* ==========================================
     EVENTS
  ========================================== */

  static on(eventName, callback) {
    this.requireIdentifier(eventName, "Event name");

    if (typeof callback !== "function") {
      throw new TypeError(
        "Callback must be a function"
      );
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(
        eventName,
        new Set()
      );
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

    if (!callbacks) {
      return false;
    }

    const removed = callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) {
      return;
    }

    for (const callback of Array.from(callbacks)) {
      try {
        callback(payload);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error(
            "[BXExplorer] Listener error:",
            error
          );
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
      pendingRequests: this.inflight.size,
      cache: this.getCacheStatus()
    };
  }

  static reset(options = {}) {
    this.requireObject(options, "Reset options");

    this.cache.clear();

    /*
     * Existing requests are not forcibly cancelled here.
     * Their completion handlers remove their own entries.
     */
    this.inflight.clear();
    this.listeners.clear();

    if (options.client !== false) {
      this.client = null;
    }

    this.config = { ...this.defaults };
    this.initialized = false;

    return this;
  }
}

/* ==========================================
   GLOBAL EXPORTS
========================================== */

if (typeof window !== "undefined") {
  window.BXExplorer = BXExplorer;
  window.BXExplorerError = BXExplorerError;
}

if (
  typeof globalThis !== "undefined" &&
  typeof window === "undefined"
) {
  globalThis.BXExplorer = BXExplorer;
  globalThis.BXExplorerError = BXExplorerError;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = BXExplorer;
  module.exports.BXExplorer = BXExplorer;
  module.exports.BXExplorerError = BXExplorerError;
}
