/* =========================================================
 * BXS Network — bx-api/governance.js
 * Version 3
 * Governance API client
 * Browser + CommonJS compatible
 * ========================================================= */

(function (root) {
  "use strict";

  class BXGovernanceError extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "BXGovernanceError";
      this.code = options.code || "GOVERNANCE_ERROR";
      this.status = options.status ?? null;
      this.details = options.details ?? null;
    }
  }

  const BXGovernance = {
    config: {
      prefix: "/governance",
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
        this.client = options.client;
      }

      this.emit("configured", { ...this.config });
      return this;
    },

    setClient(client) {
      if (!client || typeof client.request !== "function") {
        throw new BXGovernanceError(
          "Client must provide a request(method, endpoint, data, options) method.",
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
        throw new BXGovernanceError(
          "BXAPI client is unavailable. Initialize BXGovernance after loading api.js.",
          { code: "CLIENT_UNAVAILABLE" }
        );
      }

      return this.client;
    },

    endpoint(path = "") {
      const prefix = `/${String(this.config.prefix || "/governance")
        .replace(/^\/+|\/+$/g, "")}`;

      const suffix = String(path).replace(/^\/+/g, "");
      return suffix ? `${prefix}/${suffix}` : prefix;
    },

    identifier(value, name = "id") {
      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        throw new BXGovernanceError(`${name} is required.`, {
          code: "INVALID_ARGUMENT",
        });
      }

      return encodeURIComponent(String(value).trim());
    },

    pagination(options = {}) {
      const limit = Math.min(
        this.config.maxLimit,
        Math.max(1, Number(options.limit) || this.config.defaultLimit)
      );

      const page = Math.max(1, Number(options.page) || 1);

      return {
        ...options,
        page,
        limit,
      };
    },

    cacheKey(method, endpoint, options = {}) {
      let query = "";

      try {
        query = JSON.stringify(options.query || {});
      } catch {
        query = "";
      }

      return `${method}:${endpoint}:${query}`;
    },

    getCached(key) {
      const entry = this.cache.get(key);

      if (!entry) return undefined;

      if (Date.now() >= entry.expiresAt) {
        this.cache.delete(key);
        return undefined;
      }

      // Refresh insertion order for simple LRU behavior.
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
        const oldestKey = this.cache.keys().next().value;
        this.cache.delete(oldestKey);
      }
    },

    clearCache(pattern) {
      if (!pattern) {
        this.cache.clear();
        return;
      }

      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) {
          this.cache.delete(key);
        }
      }
    },

    async request(method, path, data, options = {}) {
      const client = this.getClient();
      const verb = String(method || "GET").toUpperCase();
      const endpoint = this.endpoint(path);
      const isGet = verb === "GET";
      const useCache = isGet && options.cache !== false;
      const key = this.cacheKey(verb, endpoint, options);

      if (useCache) {
        const cached = this.getCached(key);

        if (cached !== undefined) {
          return cached;
        }

        if (!options.signal && this.inflight.has(key)) {
          return this.inflight.get(key);
        }
      }

      const requestOptions = {
        timeout: options.timeout ?? this.config.timeout,
        query: options.query,
        headers: options.headers,
        signal: options.signal,
        credentials: options.credentials,
        silent: false,
      };

      const execute = async () => {
        try {
          const result = await client.request(
            verb,
            endpoint,
            data,
            requestOptions
          );

          if (useCache) {
            this.setCached(key, result);
          } else if (!isGet) {
            this.clearCache();
          }

          this.emit("response", {
            method: verb,
            endpoint,
            result,
          });

          return result;
        } catch (error) {
          const normalized =
            error instanceof BXGovernanceError
              ? error
              : new BXGovernanceError(
                  error?.message || "Governance request failed.",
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
    // Proposals
    // -------------------------------------------------------

    getProposals(options = {}) {
      return this.request("GET", "proposals", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getProposal(proposalId, options = {}) {
      const id = this.identifier(proposalId, "proposalId");
      return this.request("GET", `proposals/${id}`, null, options);
    },

    createProposal(payload, options = {}) {
      this.requirePayload(payload, "Proposal payload");

      return this.request("POST", "proposals", payload, options);
    },

    updateProposal(proposalId, payload, options = {}) {
      const id = this.identifier(proposalId, "proposalId");
      this.requirePayload(payload, "Proposal payload");

      return this.request("PATCH", `proposals/${id}`, payload, options);
    },

    submitProposal(proposalId, payload = {}, options = {}) {
      const id = this.identifier(proposalId, "proposalId");

      return this.request(
        "POST",
        `proposals/${id}/submit`,
        payload,
        options
      );
    },

    cancelProposal(proposalId, payload = {}, options = {}) {
      const id = this.identifier(proposalId, "proposalId");

      return this.request(
        "POST",
        `proposals/${id}/cancel`,
        payload,
        options
      );
    },

    executeProposal(proposalId, payload = {}, options = {}) {
      const id = this.identifier(proposalId, "proposalId");

      return this.request(
        "POST",
        `proposals/${id}/execute`,
        payload,
        options
      );
    },

    // -------------------------------------------------------
    // Voting
    // -------------------------------------------------------

    getProposalVotes(proposalId, options = {}) {
      const id = this.identifier(proposalId, "proposalId");

      return this.request(
        "GET",
        `proposals/${id}/votes`,
        null,
        {
          ...options,
          query: this.pagination(options),
        }
      );
    },

    castVote(proposalId, vote, options = {}) {
      const id = this.identifier(proposalId, "proposalId");

      if (!vote || typeof vote !== "object") {
        throw new BXGovernanceError("Vote payload is required.", {
          code: "INVALID_ARGUMENT",
        });
      }

      return this.request(
        "POST",
        `proposals/${id}/votes`,
        vote,
        options
      );
    },

    getVote(proposalId, voterAddress, options = {}) {
      const id = this.identifier(proposalId, "proposalId");
      const voter = this.identifier(voterAddress, "voterAddress");

      return this.request(
        "GET",
        `proposals/${id}/votes/${voter}`,
        null,
        options
      );
    },

    getVotingPower(address, options = {}) {
      const voter = this.identifier(address, "address");

      return this.request(
        "GET",
        `voting-power/${voter}`,
        null,
        options
      );
    },

    // -------------------------------------------------------
    // Delegation
    // -------------------------------------------------------

    delegateVotes(delegateAddress, payload = {}, options = {}) {
      const address = this.identifier(delegateAddress, "delegateAddress");

      return this.request(
        "POST",
        `delegations/${address}`,
        payload,
        options
      );
    },

    revokeDelegation(delegateAddress, payload = {}, options = {}) {
      const address = this.identifier(delegateAddress, "delegateAddress");

      return this.request(
        "DELETE",
        `delegations/${address}`,
        payload,
        options
      );
    },

    getDelegation(address, options = {}) {
      const voter = this.identifier(address, "address");

      return this.request(
        "GET",
        `delegations/${voter}`,
        null,
        options
      );
    },

    getDelegates(options = {}) {
      return this.request("GET", "delegates", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    // -------------------------------------------------------
    // Governance settings and statistics
    // -------------------------------------------------------

    getSettings(options = {}) {
      return this.request("GET", "settings", null, options);
    },

    updateSettings(payload, options = {}) {
      this.requirePayload(payload, "Settings payload");

      return this.request("PATCH", "settings", payload, options);
    },

    getStatistics(options = {}) {
      return this.request("GET", "statistics", null, options);
    },

    getHistory(options = {}) {
      return this.request("GET", "history", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getMembers(options = {}) {
      return this.request("GET", "members", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getMember(address, options = {}) {
      const voter = this.identifier(address, "address");

      return this.request("GET", `members/${voter}`, null, options);
    },

    getTreasury(options = {}) {
      return this.request("GET", "treasury", null, options);
    },

    getHealth(options = {}) {
      return this.request("GET", "health", null, {
        ...options,
        cache: false,
      });
    },

    // -------------------------------------------------------
    // Helpers
    // -------------------------------------------------------

    requirePayload(payload, label) {
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new BXGovernanceError(`${label} must be an object.`, {
          code: "INVALID_ARGUMENT",
        });
      }
    },

    on(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXGovernanceError("Callback must be a function.", {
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
      const unsubscribe = this.on(eventName, (payload) => {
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
              `[BXGovernance] Listener "${eventName}" failed:`,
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

  root.BXGovernance = BXGovernance;
  root.BXGovernanceError = BXGovernanceError;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BXGovernance;
    module.exports.BXGovernance = BXGovernance;
    module.exports.BXGovernanceError = BXGovernanceError;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
