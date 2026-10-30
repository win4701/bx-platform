
"use strict";

/**
 * BXS Network — Governance API
 * Version 4.2.0
 *
 * Governance API client.
 * Browser + CommonJS compatible.
 *
 * Depends on BXAPI from api.js.
 */

(function (root) {
  "use strict";

  class BXGovernanceError extends Error {
    constructor(message, options = {}) {
      super(message);

      this.name = "BXGovernanceError";
      this.code = options.code || "GOVERNANCE_ERROR";
      this.status = options.status ?? null;
      this.endpoint = options.endpoint ?? null;
      this.details = options.details ?? null;

      if (options.cause !== undefined) {
        this.cause = options.cause;
      }
    }
  }

  const BXGovernance = {
    version: "4.2.0",

    defaults: {
      prefix: "/governance",
      timeout: 15000,
      cacheTTL: 3000,
      maxCacheEntries: 200,
      defaultLimit: 20,
      maxLimit: 100
    },

    config: null,

    client: null,
    initialized: false,

    cache: new Map(),
    inflight: new Map(),
    events: new Map(),

    /* ==========================================
       INITIALIZATION
    ========================================== */

    initialize(options = {}) {
      this.requireObject(options, "Initialization options");

      const nextConfig = {
        ...this.defaults,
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
          root.BXAPI ||
          root.$api ||
          null;
      }

      this.initialized = true;

      this.emit("initialized", this.getStatus());

      return this;
    },

    configure(options = {}) {
      this.requireObject(options, "Configuration options");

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
      }

      this.emit("configured", this.getStatus());

      return this;
    },

    validateConfig(config) {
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
          throw new BXGovernanceError(
            `${key} must be a positive integer.`,
            { code: "INVALID_CONFIG" }
          );
        }
      }

      if (
        !Number.isFinite(config.cacheTTL) ||
        config.cacheTTL < 0
      ) {
        throw new BXGovernanceError(
          "cacheTTL must be a non-negative number.",
          { code: "INVALID_CONFIG" }
        );
      }

      if (config.defaultLimit > config.maxLimit) {
        throw new BXGovernanceError(
          "defaultLimit cannot exceed maxLimit.",
          { code: "INVALID_CONFIG" }
        );
      }

      if (
        typeof config.prefix !== "string" ||
        !config.prefix.trim()
      ) {
        throw new BXGovernanceError(
          "prefix must be a non-empty string.",
          { code: "INVALID_CONFIG" }
        );
      }
    },

    normalizePrefix() {
      const prefix = String(this.config.prefix)
        .trim()
        .replace(/^\/+|\/+$/g, "");

      if (!prefix) {
        throw new BXGovernanceError(
          "Governance prefix cannot be empty.",
          { code: "INVALID_CONFIG" }
        );
      }

      this.config.prefix = `/${prefix}`;
    },

    /* ==========================================
       CLIENT
    ========================================== */

    setClient(client) {
      if (
        !client ||
        typeof client.request !== "function"
      ) {
        throw new BXGovernanceError(
          "Client must provide request(method, endpoint, data, options).",
          { code: "INVALID_CLIENT" }
        );
      }

      this.client = client;
      this.initialized = true;

      this.clearCache();

      this.emit("client:changed", {
        available: true
      });

      return this;
    },

    getClient() {
      if (
        this.client &&
        typeof this.client.request === "function"
      ) {
        return this.client;
      }

      this.client =
        root.BXAPI ||
        root.$api ||
        null;

      if (
        !this.client ||
        typeof this.client.request !== "function"
      ) {
        throw new BXGovernanceError(
          "BXAPI client is unavailable. Load api.js before governance.js.",
          { code: "CLIENT_UNAVAILABLE" }
        );
      }

      return this.client;
    },

    /* ==========================================
       VALIDATION
    ========================================== */

    requireObject(value, name = "Value") {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        throw new BXGovernanceError(
          `${name} must be an object.`,
          { code: "INVALID_ARGUMENT" }
        );
      }
    },

    requirePayload(payload, label = "Payload") {
      this.requireObject(payload, label);
    },

    identifier(value, name = "id") {
      if (
        (typeof value !== "string" &&
          typeof value !== "number") ||
        !Number.isFinite(
          typeof value === "number" ? value : 0
        ) ||
        String(value).trim() === ""
      ) {
        throw new BXGovernanceError(
          `${name} is required and must be a valid identifier.`,
          { code: "INVALID_ARGUMENT" }
        );
      }

      return encodeURIComponent(
        String(value).trim()
      );
    },

    validateSignal(signal) {
      if (signal === undefined || signal === null) {
        return;
      }

      if (
        typeof signal.aborted !== "boolean" ||
        typeof signal.addEventListener !== "function"
      ) {
        throw new BXGovernanceError(
          "Invalid AbortSignal.",
          { code: "INVALID_SIGNAL" }
        );
      }

      if (signal.aborted) {
        throw new BXGovernanceError(
          "Request was cancelled.",
          { code: "REQUEST_ABORTED" }
        );
      }
    },

    validateOptions(options) {
      this.requireObject(options, "Request options");

      this.validateSignal(options.signal);

      if (options.timeout !== undefined) {
        if (
          !Number.isSafeInteger(options.timeout) ||
          options.timeout < 1
        ) {
          throw new BXGovernanceError(
            "timeout must be a positive integer.",
            { code: "INVALID_TIMEOUT" }
          );
        }
      }
    },

    /* ==========================================
       ENDPOINTS
    ========================================== */

    endpoint(path = "") {
      const prefix = this.config.prefix;

      const suffix = String(path)
        .replace(/^\/+/g, "");

      if (
        suffix.includes("..") ||
        suffix.includes("?") ||
        suffix.includes("#")
      ) {
        throw new BXGovernanceError(
          "Invalid governance endpoint.",
          { code: "INVALID_ENDPOINT" }
        );
      }

      return suffix
        ? `${prefix}/${suffix}`
        : prefix;
    },

    /* ==========================================
       PAGINATION
    ========================================== */

    pagination(options = {}) {
      this.requireObject(options, "Pagination options");

      const rawLimit =
        options.limit ?? this.config.defaultLimit;

      const rawPage = options.page ?? 1;

      const limit = Number(rawLimit);
      const page = Number(rawPage);

      if (
        !Number.isSafeInteger(limit) ||
        limit < 1
      ) {
        throw new BXGovernanceError(
          "limit must be a positive integer.",
          { code: "INVALID_PAGINATION" }
        );
      }

      if (
        !Number.isSafeInteger(page) ||
        page < 1
      ) {
        throw new BXGovernanceError(
          "page must be a positive integer.",
          { code: "INVALID_PAGINATION" }
        );
      }

      return {
        ...options,
        page,
        limit: Math.min(
          limit,
          this.config.maxLimit
        )
      };
    },

    /* ==========================================
       CACHE KEY SERIALIZATION
    ========================================== */

    stableSerialize(value) {
      if (value === null) {
        return "null";
      }

      if (value === undefined) {
        return "undefined";
      }

      if (typeof value === "bigint") {
        return JSON.stringify(`${value.toString()}n`);
      }

      if (
        typeof value !== "object"
      ) {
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
    },

    cacheKey(method, endpoint, options = {}) {
      return [
        String(method).toUpperCase(),
        endpoint,
        this.stableSerialize(options.query ?? null)
      ].join(":");
    },

    /* ==========================================
       CACHE
    ========================================== */

    getCached(key) {
      const entry = this.cache.get(key);

      if (!entry) {
        return undefined;
      }

      if (Date.now() >= entry.expiresAt) {
        this.cache.delete(key);
        return undefined;
      }

      // Refresh LRU order.
      this.cache.delete(key);
      this.cache.set(key, entry);

      return entry.value;
    },

    setCached(key, value) {
      if (
        this.config.cacheTTL <= 0 ||
        this.config.maxCacheEntries <= 0
      ) {
        return value;
      }

      this.cache.delete(key);

      while (
        this.cache.size >= this.config.maxCacheEntries
      ) {
        const oldestKey =
          this.cache.keys().next().value;

        if (oldestKey === undefined) {
          break;
        }

        this.cache.delete(oldestKey);
      }

      this.cache.set(key, {
        value,
        expiresAt:
          Date.now() + this.config.cacheTTL
      });

      this.emit("cache:set", { key });

      return value;
    },

    clearCache(pattern) {
      if (!pattern) {
        const count = this.cache.size;

        this.cache.clear();

        this.emit("cache:cleared", { count });

        return count;
      }

      let count = 0;

      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) {
          this.cache.delete(key);
          count += 1;
        }
      }

      this.emit("cache:cleared", {
        pattern,
        count
      });

      return count;
    },

    clearExpiredCache() {
      const now = Date.now();
      let count = 0;

      for (const [key, entry] of this.cache.entries()) {
        if (now >= entry.expiresAt) {
          this.cache.delete(key);
          count += 1;
        }
      }

      return count;
    },

    getCacheStatus() {
      return {
        entries: this.cache.size,
        maxEntries: this.config.maxCacheEntries,
        ttl: this.config.cacheTTL,
        pendingRequests: this.inflight.size
      };
    },

    /* ==========================================
       CORE REQUEST
    ========================================== */

    async request(
      method,
      path,
      data = null,
      options = {}
    ) {
      this.validateOptions(options);

      const client = this.getClient();

      const verb = String(
        method || "GET"
      ).toUpperCase();

      if (!/^[A-Z]+$/.test(verb)) {
        throw new BXGovernanceError(
          "Invalid HTTP method.",
          { code: "INVALID_METHOD" }
        );
      }

      const endpoint = this.endpoint(path);
      const isGet = verb === "GET";

      const useCache =
        isGet &&
        options.cache !== false &&
        options.signal === undefined;

      const key = this.cacheKey(
        verb,
        endpoint,
        options
      );

      if (useCache) {
        const cached = this.getCached(key);

        if (cached !== undefined) {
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

      const requestOptions = {
        timeout:
          options.timeout ?? this.config.timeout,
        query: options.query,
        headers: options.headers,
        signal: options.signal,
        credentials: options.credentials,
        silent: false
      };

      /*
       * Promise is scheduled in a microtask so its
       * registration happens before its cleanup handler.
       */
      const promise = Promise.resolve()
        .then(() => {
          this.validateSignal(options.signal);

          return client.request(
            verb,
            endpoint,
            data,
            requestOptions
          );
        })
        .then(result => {
          if (useCache) {
            this.setCached(key, result);
          }

          if (!isGet) {
            this.clearCache();
          }

          this.emit("response", {
            method: verb,
            endpoint,
            result
          });

          return result;
        })
        .catch(error => {
          const normalized =
            error instanceof BXGovernanceError
              ? error
              : new BXGovernanceError(
                  error?.message ||
                    "Governance request failed.",
                  {
                    code:
                      error?.code ||
                      "REQUEST_FAILED",
                    status:
                      error?.status ??
                      error?.statusCode ??
                      null,
                    endpoint,
                    details:
                      error?.details ?? null,
                    cause: error
                  }
                );

          this.emit("error", {
            method: verb,
            endpoint,
            error: normalized
          });

          throw normalized;
        })
        .finally(() => {
          if (
            useCache &&
            this.inflight.get(key) === promise
          ) {
            this.inflight.delete(key);
          }
        });

      if (useCache) {
        this.inflight.set(key, promise);
      }

      return promise;
    },

    /* ==========================================
       PROPOSALS
    ========================================== */

    getProposals(options = {}) {
      return this.request(
        "GET",
        "proposals",
        null,
        {
          ...options,
          query: this.pagination(options)
        }
      );
    },

    getProposal(proposalId, options = {}) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      return this.request(
        "GET",
        `proposals/${id}`,
        null,
        options
      );
    },

    createProposal(payload, options = {}) {
      this.requirePayload(
        payload,
        "Proposal payload"
      );

      return this.request(
        "POST",
        "proposals",
        payload,
        options
      );
    },

    updateProposal(
      proposalId,
      payload,
      options = {}
    ) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      this.requirePayload(
        payload,
        "Proposal payload"
      );

      return this.request(
        "PATCH",
        `proposals/${id}`,
        payload,
        options
      );
    },

    submitProposal(
      proposalId,
      payload = {},
      options = {}
    ) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      this.requirePayload(
        payload,
        "Submission payload"
      );

      return this.request(
        "POST",
        `proposals/${id}/submit`,
        payload,
        options
      );
    },

    cancelProposal(
      proposalId,
      payload = {},
      options = {}
    ) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      this.requirePayload(
        payload,
        "Cancellation payload"
      );

      return this.request(
        "POST",
        `proposals/${id}/cancel`,
        payload,
        options
      );
    },

    executeProposal(
      proposalId,
      payload = {},
      options = {}
    ) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      this.requirePayload(
        payload,
        "Execution payload"
      );

      return this.request(
        "POST",
        `proposals/${id}/execute`,
        payload,
        options
      );
    },

    /* ==========================================
       VOTING
    ========================================== */

    getProposalVotes(proposalId, options = {}) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      return this.request(
        "GET",
        `proposals/${id}/votes`,
        null,
        {
          ...options,
          query: this.pagination(options)
        }
      );
    },

    castVote(proposalId, vote, options = {}) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      this.requirePayload(vote, "Vote payload");

      return this.request(
        "POST",
        `proposals/${id}/votes`,
        vote,
        options
      );
    },

    getVote(
      proposalId,
      voterAddress,
      options = {}
    ) {
      const id = this.identifier(
        proposalId,
        "proposalId"
      );

      const voter = this.identifier(
        voterAddress,
        "voterAddress"
      );

      return this.request(
        "GET",
        `proposals/${id}/votes/${voter}`,
        null,
        options
      );
    },

    getVotingPower(address, options = {}) {
      const voter = this.identifier(
        address,
        "address"
      );

      return this.request(
        "GET",
        `voting-power/${voter}`,
        null,
        options
      );
    },

    /* ==========================================
       DELEGATION
    ========================================== */

    delegateVotes(
      delegateAddress,
      payload = {},
      options = {}
    ) {
      const address = this.identifier(
        delegateAddress,
        "delegateAddress"
      );

      this.requirePayload(
        payload,
        "Delegation payload"
      );

      return this.request(
        "POST",
        `delegations/${address}`,
        payload,
        options
      );
    },

    revokeDelegation(
      delegateAddress,
      payload = {},
      options = {}
    ) {
      const address = this.identifier(
        delegateAddress,
        "delegateAddress"
      );

      this.requirePayload(
        payload,
        "Revocation payload"
      );

      return this.request(
        "DELETE",
        `delegations/${address}`,
        payload,
        options
      );
    },

    getDelegation(address, options = {}) {
      const voter = this.identifier(
        address,
        "address"
      );

      return this.request(
        "GET",
        `delegations/${voter}`,
        null,
        options
      );
    },

    getDelegates(options = {}) {
      return this.request(
        "GET",
        "delegates",
        null,
        {
          ...options,
          query: this.pagination(options)
        }
      );
    },

    /* ==========================================
       SETTINGS AND STATISTICS
    ========================================== */

    getSettings(options = {}) {
      return this.request(
        "GET",
        "settings",
        null,
        options
      );
    },

    updateSettings(payload, options = {}) {
      this.requirePayload(
        payload,
        "Settings payload"
      );

      return this.request(
        "PATCH",
        "settings",
        payload,
        options
      );
    },

    getStatistics(options = {}) {
      return this.request(
        "GET",
        "statistics",
        null,
        options
      );
    },

    getHistory(options = {}) {
      return this.request(
        "GET",
        "history",
        null,
        {
          ...options,
          query: this.pagination(options)
        }
      );
    },

    getMembers(options = {}) {
      return this.request(
        "GET",
        "members",
        null,
        {
          ...options,
          query: this.pagination(options)
        }
      );
    },

    getMember(address, options = {}) {
      const voter = this.identifier(
        address,
        "address"
      );

      return this.request(
        "GET",
        `members/${voter}`,
        null,
        options
      );
    },

    getTreasury(options = {}) {
      return this.request(
        "GET",
        "treasury",
        null,
        options
      );
    },

    getHealth(options = {}) {
      return this.request(
        "GET",
        "health",
        null,
        {
          ...options,
          cache: false
        }
      );
    },

    /* ==========================================
       EVENTS
    ========================================== */

    on(eventName, callback) {
      if (
        typeof eventName !== "string" ||
        !eventName.trim()
      ) {
        throw new BXGovernanceError(
          "Event name must be a non-empty string.",
          { code: "INVALID_EVENT" }
        );
      }

      if (typeof callback !== "function") {
        throw new BXGovernanceError(
          "Callback must be a function.",
          { code: "INVALID_CALLBACK" }
        );
      }

      if (!this.events.has(eventName)) {
        this.events.set(
          eventName,
          new Set()
        );
      }

      this.events.get(eventName).add(callback);

      return () => this.off(eventName, callback);
    },

    once(eventName, callback) {
      let unsubscribe;

      unsubscribe = this.on(
        eventName,
        payload => {
          unsubscribe();
          callback(payload);
        }
      );

      return unsubscribe;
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

      for (const callback of Array.from(listeners)) {
        try {
          callback(payload);
        } catch (error) {
          if (root.console?.error) {
            root.console.error(
              `[BXGovernance] Listener "${eventName}" failed:`,
              error
            );
          }
        }
      }
    },

    /* ==========================================
       STATUS AND RESET
    ========================================== */

    getStatus() {
      return {
        name: "BXGovernance",
        version: this.version,
        initialized: this.initialized,
        clientAvailable: Boolean(
          this.client &&
          typeof this.client.request === "function"
        ),
        prefix: this.config.prefix,
        cacheEntries: this.cache.size,
        inflightRequests: this.inflight.size,
        cache: this.getCacheStatus()
      };
    },

    reset(options = {}) {
      this.requireObject(options, "Reset options");

      this.clearCache();

      /*
       * Active requests are not forcibly cancelled.
       * Their completion handlers remain responsible
       * for their own inflight cleanup.
       */
      this.inflight.clear();
      this.events.clear();

      if (options.client !== false) {
        this.client = null;
      }

      if (options.keepConfig !== true) {
        this.config = { ...this.defaults };
      }

      this.initialized = false;

      return this;
    }
  };

  // Initialize default configuration.
  BXGovernance.config = {
    ...BXGovernance.defaults
  };

  /* ==========================================
     GLOBAL EXPORTS
  ========================================== */

  root.BXGovernance = BXGovernance;
  root.BXGovernanceError = BXGovernanceError;

  if (
    typeof module !== "undefined" &&
    module.exports
  ) {
    module.exports = BXGovernance;
    module.exports.BXGovernance = BXGovernance;
    module.exports.BXGovernanceError = BXGovernanceError;
  }

})(typeof globalThis !== "undefined" ? globalThis : this);
