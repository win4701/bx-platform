
"use strict";

/**
 * =========================================================
 * BXS NETWORK
 * CHAIN API INTEGRATION
 * Version: 4.2.0
 * =========================================================
 *
 * Responsibilities:
 * - Blockchain information
 * - Blocks and transactions
 * - Mempool and validators
 * - Consensus and genesis
 * - Network synchronization
 * - Forks and checkpoints
 * - Statistics and analytics
 * - Notifications
 *
 * Uses the shared BXAPI client.
 * Browser + CommonJS compatible.
 * =========================================================
 */

/* =========================================================
   ERROR CLASS
========================================================= */

class BXChainAPIError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXChainAPIError";
    this.code = options.code || "CHAIN_API_ERROR";
    this.status = options.status ?? null;
    this.endpoint = options.endpoint ?? null;
    this.details = options.details ?? null;

    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      status: this.status,
      endpoint: this.endpoint,
      details: this.details
    };
  }
}

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function validatePrefix(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("Chain API prefix must be a string");
  }

  const prefix = value.trim();

  if (
    prefix.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(prefix) ||
    /^[a-z][a-z0-9+.-]*:/i.test(prefix) ||
    prefix.startsWith("//")
  ) {
    throw new TypeError("Invalid Chain API prefix");
  }

  const normalized = `/${prefix.replace(/^\/+|\/+$/g, "")}`;

  if (normalized === "/") {
    throw new TypeError("Chain API prefix cannot be empty");
  }

  return normalized;
}

function validatePath(path) {
  if (typeof path !== "string" || !path.trim()) {
    throw new TypeError("Chain API path must be a string");
  }

  const value = path.trim();

  if (
    value.startsWith("//") ||
    value.includes("\\") ||
    /^[a-z][a-z0-9+.-]*:/i.test(value) ||
    /[\u0000-\u001F\u007F]/.test(value)
  ) {
    throw new TypeError("Invalid Chain API path");
  }

  const pathname = value.split(/[?#]/, 1)[0];

  for (const segment of pathname.split("/")) {
    let decoded;

    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new TypeError("Invalid path encoding");
    }

    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\")
    ) {
      throw new TypeError("Path traversal is not allowed");
    }
  }

  return value.replace(/^\/+/, "");
}

function stableSerialize(value, seen = new WeakSet()) {
  if (value === null || typeof value !== "object") {
    if (typeof value === "bigint") {
      return JSON.stringify(`${value.toString()}n`);
    }

    return JSON.stringify(value);
  }

  if (seen.has(value)) {
    throw new TypeError("Circular query data is not supported");
  }

  seen.add(value);

  let result;

  if (Array.isArray(value)) {
    result = `[${value.map(item =>
      stableSerialize(item, seen)
    ).join(",")}]`;
  } else if (
    typeof URLSearchParams !== "undefined" &&
    value instanceof URLSearchParams
  ) {
    result = JSON.stringify(
      Array.from(value.entries()).sort(
        (a, b) =>
          a[0].localeCompare(b[0]) ||
          a[1].localeCompare(b[1])
      )
    );
  } else {
    const keys = Object.keys(value).sort();

    result = `{${keys.map(key =>
      `${JSON.stringify(key)}:${stableSerialize(value[key], seen)}`
    ).join(",")}}`;
  }

  seen.delete(value);

  return result;
}

/* =========================================================
   BX CHAIN API
========================================================= */

class BXChainAPI {
  static version = "4.2.0";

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
  static controllers = new Map();

  static client = null;
  static initialized = false;

  /* =======================================================
     INITIALIZATION
  ======================================================= */

  static initialize(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError("Options must be an object");
    }

    const nextConfig = {
      ...this.defaults,
      ...this.config,
      ...options
    };

    nextConfig.prefix = validatePrefix(
      nextConfig.prefix
    );

    nextConfig.cacheTTL = Number(nextConfig.cacheTTL);
    nextConfig.maxCacheEntries = Number(
      nextConfig.maxCacheEntries
    );
    nextConfig.timeout = Number(nextConfig.timeout);

    this.validateConfig(nextConfig);

    this.config = nextConfig;

    this.client =
      options.client ||
      this.getGlobal("BXAPI") ||
      this.getGlobal("$api") ||
      this.client ||
      null;

    if (
      this.client &&
      typeof this.client.request !== "function"
    ) {
      throw new TypeError(
        "Chain API client must expose request()"
      );
    }

    this.initialized = true;

    this.emit("initialized", this.getStatus());

    return this;
  }

  static validateConfig(config) {
    if (
      !Number.isFinite(config.cacheTTL) ||
      config.cacheTTL < 0
    ) {
      throw new TypeError("Invalid cacheTTL");
    }

    if (
      !Number.isInteger(config.maxCacheEntries) ||
      config.maxCacheEntries < 1
    ) {
      throw new TypeError("Invalid maxCacheEntries");
    }

    if (
      !Number.isFinite(config.timeout) ||
      config.timeout < 0
    ) {
      throw new TypeError("Invalid Chain API timeout");
    }

    return true;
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

    return null;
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

    this.emit("client:changed", {
      available: true
    });

    return this;
  }

  static configure(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError("Options must be an object");
    }

    const nextConfig = {
      ...this.config,
      ...options
    };

    if (options.prefix !== undefined) {
      nextConfig.prefix = validatePrefix(
        options.prefix
      );
    }

    nextConfig.cacheTTL = Number(nextConfig.cacheTTL);
    nextConfig.maxCacheEntries = Number(
      nextConfig.maxCacheEntries
    );
    nextConfig.timeout = Number(nextConfig.timeout);

    this.validateConfig(nextConfig);

    this.config = nextConfig;

    this.emit("configured", this.getStatus());

    return this;
  }

  /* =======================================================
     ENDPOINT HELPERS
  ======================================================= */

  static buildEndpoint(path) {
    const cleanPath = validatePath(path);

    return `${this.config.prefix}/${cleanPath}`;
  }

  /* =======================================================
     CACHE MANAGEMENT
  ======================================================= */

  static cacheKey(method, endpoint, query) {
    return [
      method,
      endpoint,
      stableSerialize(query ?? null)
    ].join(":");
  }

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

  static hasCached(key) {
    const entry = this.cache.get(key);

    if (!entry) {
      return false;
    }

    if (Date.now() >= entry.expiresAt) {
      this.cache.delete(key);
      return false;
    }

    return true;
  }

  static setCached(key, value) {
    if (this.config.cacheTTL <= 0) {
      return value;
    }

    if (this.config.maxCacheEntries < 1) {
      return value;
    }

    while (
      this.cache.size >= this.config.maxCacheEntries &&
      !this.cache.has(key)
    ) {
      const oldestKey = this.cache.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.cache.delete(oldestKey);
    }

    this.cache.delete(key);

    this.cache.set(key, {
      value,
      createdAt: Date.now(),
      expiresAt: Date.now() + this.config.cacheTTL
    });

    return value;
  }

  static invalidateCache(prefix = "") {
    if (!prefix) {
      const count = this.cache.size;

      this.cache.clear();

      this.emit("cache:invalidated", {
        count,
        prefix: null
      });

      return count;
    }

    let count = 0;

    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) {
        this.cache.delete(key);
        count++;
      }
    }

    this.emit("cache:invalidated", {
      count,
      prefix
    });

    return count;
  }

  static clearExpiredCache() {
    let removed = 0;
    const now = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (now >= entry.expiresAt) {
        this.cache.delete(key);
        removed++;
      }
    }

    return removed;
  }

  static getCacheStatus() {
    return {
      entries: this.cache.size,
      maxEntries: this.config.maxCacheEntries,
      ttl: this.config.cacheTTL
    };
  }

  /* =======================================================
     REQUEST HANDLING
  ======================================================= */

  static async request(
    method,
    path,
    data = null,
    options = {}
  ) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError("Request options must be an object");
    }

    const client = this.getClient();

    if (!client) {
      throw new BXChainAPIError(
        "BXAPI client is unavailable. Load api.js before chain.js.",
        {
          code: "CLIENT_UNAVAILABLE"
        }
      );
    }

    const endpoint = this.buildEndpoint(path);

    const verb = String(method || "GET").toUpperCase();

    const allowedMethods = [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "HEAD",
      "OPTIONS"
    ];

    if (!allowedMethods.includes(verb)) {
      throw new TypeError(
        `Unsupported HTTP method: ${verb}`
      );
    }

    const cacheable =
      verb === "GET" &&
      options.cache !== false &&
      !options.signal &&
      !options.headers;

    const key = this.cacheKey(
      verb,
      endpoint,
      options.query
    );

    if (cacheable && this.hasCached(key)) {
      const cached = this.getCached(key);

      this.emit("cache:hit", {
        endpoint,
        method: verb
      });

      return cached;
    }

    if (cacheable && this.inflight.has(key)) {
      this.emit("request:deduplicated", {
        endpoint,
        method: verb
      });

      return this.inflight.get(key);
    }

    const controller =
      typeof AbortController !== "undefined"
        ? new AbortController()
        : null;

    const requestId = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`;

    const externalSignal = options.signal;

    let abortHandler = null;

    if (
      externalSignal &&
      controller
    ) {
      if (externalSignal.aborted) {
        throw new BXChainAPIError(
          "Request was cancelled",
          {
            code: "REQUEST_ABORTED",
            endpoint
          }
        );
      }

      abortHandler = () => controller.abort();

      externalSignal.addEventListener(
        "abort",
        abortHandler,
        { once: true }
      );
    }

    if (controller) {
      this.controllers.set(requestId, controller);
    }

    const requestOptions = {
      timeout: options.timeout ?? this.config.timeout,
      query: options.query,
      headers: options.headers,
      signal: controller
        ? controller.signal
        : externalSignal,
      credentials: options.credentials,
      silent: false
    };

    this.emit("request:start", {
      requestId,
      method: verb,
      endpoint
    });

    const requestPromise = (async () => {
      const startedAt = Date.now();

      try {
        const result = await client.request(
          verb,
          endpoint,
          data,
          requestOptions
        );

        if (cacheable) {
          this.setCached(key, result);
        }

        this.emit("request:success", {
          requestId,
          method: verb,
          endpoint,
          duration: Date.now() - startedAt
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
          requestId,
          method: verb,
          endpoint,
          error: normalized
        });

        throw normalized;
      } finally {
        if (externalSignal && abortHandler) {
          externalSignal.removeEventListener(
            "abort",
            abortHandler
          );
        }

        this.controllers.delete(requestId);

        if (
          cacheable &&
          this.inflight.get(key) === requestPromise
        ) {
          this.inflight.delete(key);
        }

        this.emit("request:finish", {
          requestId,
          method: verb,
          endpoint,
          duration: Date.now() - startedAt
        });
      }
    })();

    if (cacheable) {
      this.inflight.set(key, requestPromise);
    }

    return requestPromise;
  }

  /* =======================================================
     HTTP METHODS
  ======================================================= */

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

  /* =======================================================
     BLOCKCHAIN
  ======================================================= */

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

  /* =======================================================
     BLOCKS
  ======================================================= */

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

  /* =======================================================
     TRANSACTIONS
  ======================================================= */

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

  /* =======================================================
     MEMPOOL
  ======================================================= */

  static getMempool(query = {}, options = {}) {
    return this.get("mempool", query, options);
  }

  static getMempoolStatistics(options = {}) {
    return this.get("mempool/statistics", null, options);
  }

  /* =======================================================
     VALIDATORS
  ======================================================= */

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

  /* =======================================================
     CONSENSUS
  ======================================================= */

  static getConsensus(options = {}) {
    return this.get("consensus", null, options);
  }

  /* =======================================================
     GENESIS
  ======================================================= */

  static getGenesis(options = {}) {
    return this.get("genesis", null, options);
  }

  /* =======================================================
     NETWORK AND PEERS
  ======================================================= */

  static getNetwork(options = {}) {
    return this.get("network", null, options);
  }

  static getPeers(query = {}, options = {}) {
    return this.get("peers", query, options);
  }

  /* =======================================================
     SYNCHRONIZATION
  ======================================================= */

  static getSynchronization(options = {}) {
    return this.get("synchronization", null, options);
  }

  /* =======================================================
     FORKS
  ======================================================= */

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

  /* =======================================================
     CHECKPOINTS
  ======================================================= */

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

  /* =======================================================
     STATISTICS AND ANALYTICS
  ======================================================= */

  static getStatistics(options = {}) {
    return this.get("statistics", null, options);
  }

  static getAnalytics(query = {}, options = {}) {
    return this.get("analytics", query, options);
  }

  /* =======================================================
     NOTIFICATIONS
  ======================================================= */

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

  /* =======================================================
     EVENTS
  ======================================================= */

  static on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError(
        "Event callback must be a function"
      );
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

    if (!listeners) {
      return false;
    }

    const removed = listeners.delete(callback);

    if (listeners.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const listeners = this.listeners.get(eventName);

    if (!listeners) {
      return;
    }

    for (const listener of [...listeners]) {
      try {
        listener(payload);
      } catch (error) {
        if (
          typeof console !== "undefined" &&
          typeof console.error === "function"
        ) {
          console.error(
            "[BXChainAPI] Listener error:",
            error
          );
        }
      }
    }
  }

  /* =======================================================
     REQUEST CONTROL
  ======================================================= */

  static abortAll() {
    let count = 0;

    for (const controller of this.controllers.values()) {
      if (!controller.signal.aborted) {
        controller.abort();
        count++;
      }
    }

    this.emit("requests:aborted", { count });

    return count;
  }

  static abortRequest(requestId) {
    const controller = this.controllers.get(requestId);

    if (!controller) {
      return false;
    }

    controller.abort();

    return true;
  }

  /* =======================================================
     STATUS
  ======================================================= */

  static getStatus() {
    return {
      name: "BXChainAPI",
      version: this.version,
      initialized: this.initialized,
      clientAvailable: Boolean(this.getClient()),
      prefix: this.config.prefix,
      cache: this.getCacheStatus(),
      inflightRequests: this.inflight.size,
      activeControllers: this.controllers.size
    };
  }

  /* =======================================================
     RESET
  ======================================================= */

  static reset(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError("Reset options must be an object");
    }

    const abortedRequests = this.abortAll();

    this.invalidateCache();
    this.inflight.clear();
    this.listeners.clear();

    if (options.client !== false) {
      this.client = null;
    }

    this.config = { ...this.defaults };
    this.initialized = false;

    return {
      reset: true,
      abortedRequests
    };
  }
}

/* =========================================================
   GLOBAL EXPORTS
========================================================= */

if (typeof window !== "undefined") {
  window.BXChainAPI = BXChainAPI;
  window.BXChainAPIError = BXChainAPIError;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = BXChainAPI;
  module.exports.BXChainAPI = BXChainAPI;
  module.exports.BXChainAPIError = BXChainAPIError;
  module.exports.version = "4.2.0";
}
