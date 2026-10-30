
/* =========================================================
 * BXS Network — bx-api/monitoring.js
 * Version: 4.2.0
 * Monitoring API Client
 * Browser + CommonJS compatible
 * ========================================================= */

(function (root) {
  "use strict";

  class BXMonitoringError extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "BXMonitoringError";
      this.code = options.code || "MONITORING_ERROR";
      this.status = options.status ?? null;
      this.details = options.details ?? null;

      if (options.cause !== undefined) {
        this.cause = options.cause;
      }
    }
  }

  const DEFAULT_CONFIG = Object.freeze({
    prefix: "/monitoring",
    timeout: 15000,
    cacheTTL: 2000,
    maxCacheEntries: 200,
    defaultLimit: 20,
    maxLimit: 100,
  });

  const REQUEST_OPTION_KEYS = new Set([
    "client",
    "timeout",
    "signal",
    "headers",
    "credentials",
    "cache",
    "query",
    "filters",
    "page",
    "limit",
    "sort",
    "order",
    "from",
    "to",
    "silent",
  ]);

  const BXMonitoring = {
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
    // Initialization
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

      this.emit("configured", {
        ...this.config,
      });

      return this;
    },

    validateConfig() {
      const config = this.config;

      if (
        typeof config.prefix !== "string" ||
        !config.prefix.trim()
      ) {
        throw new BXMonitoringError("Invalid API prefix.", {
          code: "INVALID_CONFIG",
        });
      }

      const positiveValues = [
        "timeout",
        "maxCacheEntries",
        "defaultLimit",
        "maxLimit",
      ];

      for (const key of positiveValues) {
        if (
          !Number.isFinite(config[key]) ||
          config[key] <= 0
        ) {
          throw new BXMonitoringError(
            `Invalid configuration value: ${key}.`,
            { code: "INVALID_CONFIG" }
          );
        }
      }

      if (
        !Number.isFinite(config.cacheTTL) ||
        config.cacheTTL < 0
      ) {
        throw new BXMonitoringError(
          "cacheTTL must be zero or a positive number.",
          { code: "INVALID_CONFIG" }
        );
      }

      config.maxCacheEntries = Math.floor(config.maxCacheEntries);
      config.defaultLimit = Math.floor(config.defaultLimit);
      config.maxLimit = Math.floor(config.maxLimit);

      if (config.defaultLimit > config.maxLimit) {
        config.defaultLimit = config.maxLimit;
      }
    },

    setClient(client) {
      if (!client || typeof client.request !== "function") {
        throw new BXMonitoringError(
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
        throw new BXMonitoringError(
          "BXAPI client is unavailable. Load api.js before monitoring.js.",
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
        throw new BXMonitoringError("Invalid endpoint path.", {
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
        throw new BXMonitoringError(`${name} is required.`, {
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
        throw new BXMonitoringError(
          `${label} must be an object.`,
          { code: "INVALID_ARGUMENT" }
        );
      }

      return value;
    },

    // =======================================================
    // Query and pagination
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
    // Cache
    // =======================================================

    cacheKey(method, endpoint, query) {
      let serialized;

      try {
        serialized = JSON.stringify(query || {});
      } catch (error) {
        throw new BXMonitoringError(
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
        return {
          hit: false,
          value: undefined,
        };
      }

      if (Date.now() >= entry.expiresAt) {
        this.cache.delete(key);

        return {
          hit: false,
          value: undefined,
        };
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
    // Request management
    // =======================================================

    async request(method, path, data = null, options = {}) {
      this.requireObject(options, "Request options");

      const client = this.getClient();
      const verb = String(method || "GET").toUpperCase();
      const endpoint = this.endpoint(path);

      const query = options.query;

      const useCache =
        verb === "GET" &&
        options.cache !== false &&
        !options.signal;

      const key = this.cacheKey(
        verb,
        endpoint,
        query
      );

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
            error instanceof BXMonitoringError
              ? error
              : new BXMonitoringError(
                  error?.message ||
                    "Monitoring request failed.",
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

      // Start on the next microtask so the inflight entry
      // is registered before execute() reaches its finally.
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

    abortAll(reason = "Monitoring requests cancelled") {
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
    // System health and status
    // =======================================================

    getHealth(options = {}) {
      return this.request("GET", "health", null, {
        ...options,
        cache: false,
      });
    },

    getSystemStatus(options = {}) {
      return this.request("GET", "status", null, {
        ...options,
        cache: false,
      });
    },

    getReadiness(options = {}) {
      return this.request("GET", "ready", null, {
        ...options,
        cache: false,
      });
    },

    getLiveness(options = {}) {
      return this.request("GET", "live", null, {
        ...options,
        cache: false,
      });
    },

    getMetrics(options = {}) {
      return this.request("GET", "metrics", null, {
        ...options,
        cache: false,
      });
    },

    // =======================================================
    // Nodes and network
    // =======================================================

    getNodes(options = {}) {
      return this.request("GET", "nodes", null, {
        ...options,
        query: this.buildQuery(options),
      });
    },

    getNode(nodeId, options = {}) {
      return this.request(
        "GET",
        `nodes/${this.encode(nodeId, "nodeId")}`,
        null,
        options
      );
    },

    getNodeHealth(nodeId, options = {}) {
      return this.request(
        "GET",
        `nodes/${this.encode(nodeId, "nodeId")}/health`,
        null,
        {
          ...options,
          cache: false,
        }
      );
    },

    getNetworkMetrics(options = {}) {
      return this.request("GET", "network", null, options);
    },

    getPeers(options = {}) {
      return this.request("GET", "peers", null, {
        ...options,
        query: this.buildQuery(options),
      });
    },

    // =======================================================
    // Blockchain metrics
    // =======================================================

    getChainMetrics(options = {}) {
      return this.request("GET", "chain", null, options);
    },

    getBlockMetrics(options = {}) {
      return this.request("GET", "blocks", null, options);
    },

    getTransactionMetrics(options = {}) {
      return this.request("GET", "transactions", null, options);
    },

    getMempoolMetrics(options = {}) {
      return this.request("GET", "mempool", null, options);
    },

    getConsensusMetrics(options = {}) {
      return this.request("GET", "consensus", null, options);
    },

    getValidatorMetrics(options = {}) {
      return this.request("GET", "validators", null, options);
    },

    // =======================================================
    // Resource usage
    // =======================================================

    getResourceUsage(options = {}) {
      return this.request("GET", "resources", null, options);
    },

    getCpuMetrics(options = {}) {
      return this.request("GET", "resources/cpu", null, options);
    },

    getMemoryMetrics(options = {}) {
      return this.request("GET", "resources/memory", null, options);
    },

    getDiskMetrics(options = {}) {
      return this.request("GET", "resources/disk", null, options);
    },

    getProcessMetrics(options = {}) {
      return this.request("GET", "resources/process", null, options);
    },

    // =======================================================
    // Logs
    // =======================================================

    getLogs(options = {}) {
      return this.request("GET", "logs", null, {
        ...options,
        query: this.buildQuery(options),
        cache: options.cache ?? false,
      });
    },

    getLog(logId, options = {}) {
      return this.request(
        "GET",
        `logs/${this.encode(logId, "logId")}`,
        null,
        options
      );
    },

    searchLogs(filters, options = {}) {
      this.requireObject(filters, "Log search filters");

      return this.request("GET", "logs/search", null, {
        ...options,
        query: {
          ...this.buildQuery(options),
          ...filters,
        },
        cache: false,
      });
    },

    // =======================================================
    // Alerts
    // =======================================================

    getAlerts(options = {}) {
      return this.request("GET", "alerts", null, {
        ...options,
        query: this.buildQuery(options),
      });
    },

    getAlert(alertId, options = {}) {
      return this.request(
        "GET",
        `alerts/${this.encode(alertId, "alertId")}`,
        null,
        options
      );
    },

    createAlert(payload, options = {}) {
      this.requireObject(payload, "Alert payload");

      return this.request(
        "POST",
        "alerts",
        payload,
        options
      );
    },

    updateAlert(alertId, payload, options = {}) {
      this.requireObject(payload, "Alert payload");

      return this.request(
        "PATCH",
        `alerts/${this.encode(alertId, "alertId")}`,
        payload,
        options
      );
    },

    acknowledgeAlert(alertId, payload = {}, options = {}) {
      this.requireObject(payload, "Acknowledgement payload");

      return this.request(
        "POST",
        `alerts/${this.encode(alertId, "alertId")}/acknowledge`,
        payload,
        options
      );
    },

    resolveAlert(alertId, payload = {}, options = {}) {
      this.requireObject(payload, "Resolution payload");

      return this.request(
        "POST",
        `alerts/${this.encode(alertId, "alertId")}/resolve`,
        payload,
        options
      );
    },

    deleteAlert(alertId, options = {}) {
      return this.request(
        "DELETE",
        `alerts/${this.encode(alertId, "alertId")}`,
        null,
        options
      );
    },

    // =======================================================
    // Incidents
    // =======================================================

    getIncidents(options = {}) {
      return this.request("GET", "incidents", null, {
        ...options,
        query: this.buildQuery(options),
      });
    },

    getIncident(incidentId, options = {}) {
      return this.request(
        "GET",
        `incidents/${this.encode(incidentId, "incidentId")}`,
        null,
        options
      );
    },

    createIncident(payload, options = {}) {
      this.requireObject(payload, "Incident payload");

      return this.request(
        "POST",
        "incidents",
        payload,
        options
      );
    },

    updateIncident(incidentId, payload, options = {}) {
      this.requireObject(payload, "Incident payload");

      return this.request(
        "PATCH",
        `incidents/${this.encode(incidentId, "incidentId")}`,
        payload,
        options
      );
    },

    closeIncident(incidentId, payload = {}, options = {}) {
      this.requireObject(payload, "Incident payload");

      return this.request(
        "POST",
        `incidents/${this.encode(incidentId, "incidentId")}/close`,
        payload,
        options
      );
    },

    // =======================================================
    // History and reports
    // =======================================================

    getHistory(metric, options = {}) {
      return this.request(
        "GET",
        `history/${this.encode(metric, "metric")}`,
        null,
        {
          ...options,
          query: this.buildQuery(options),
        }
      );
    },

    getReports(options = {}) {
      return this.request("GET", "reports", null, {
        ...options,
        query: this.buildQuery(options),
      });
    },

    getReport(reportId, options = {}) {
      return this.request(
        "GET",
        `reports/${this.encode(reportId, "reportId")}`,
        null,
        options
      );
    },

    generateReport(payload, options = {}) {
      this.requireObject(payload, "Report payload");

      return this.request(
        "POST",
        "reports",
        payload,
        options
      );
    },

    // =======================================================
    // Events
    // =======================================================

    on(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXMonitoringError(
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
        throw new BXMonitoringError(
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
              `[BXMonitoring] Event "${eventName}" listener failed:`,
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
        this.abortAll("Monitoring client reset");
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
      this.abortAll("Monitoring client destroyed");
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

  root.BXMonitoring = BXMonitoring;
  root.BXMonitoringError = BXMonitoringError;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BXMonitoring;
    module.exports.BXMonitoring = BXMonitoring;
    module.exports.BXMonitoringError = BXMonitoringError;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
