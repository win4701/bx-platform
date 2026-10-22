/* =========================================================
 * BXS Network — bx-api/monitoring.js
 * Version 3
 * Monitoring API client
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
    }
  }

  const BXMonitoring = {
    config: {
      prefix: "/monitoring",
      timeout: 15000,
      cacheTTL: 2000,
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
        throw new BXMonitoringError(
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
        throw new BXMonitoringError(
          "BXAPI client is unavailable. Load api.js before monitoring.js.",
          { code: "CLIENT_UNAVAILABLE" }
        );
      }

      return this.client;
    },

    endpoint(path = "") {
      const prefix = `/${String(this.config.prefix || "/monitoring")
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
        throw new BXMonitoringError(`${name} is required.`, {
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
            error instanceof BXMonitoringError
              ? error
              : new BXMonitoringError(
                  error?.message || "Monitoring request failed.",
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
    // System health and status
    // -------------------------------------------------------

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

    // -------------------------------------------------------
    // Nodes and network
    // -------------------------------------------------------

    getNodes(options = {}) {
      return this.request("GET", "nodes", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getNode(nodeId, options = {}) {
      const id = this.encode(nodeId, "nodeId");
      return this.request("GET", `nodes/${id}`, null, options);
    },

    getNodeHealth(nodeId, options = {}) {
      const id = this.encode(nodeId, "nodeId");

      return this.request("GET", `nodes/${id}/health`, null, {
        ...options,
        cache: false,
      });
    },

    getNetworkMetrics(options = {}) {
      return this.request("GET", "network", null, options);
    },

    getPeers(options = {}) {
      return this.request("GET", "peers", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    // -------------------------------------------------------
    // Blockchain metrics
    // -------------------------------------------------------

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

    // -------------------------------------------------------
    // Resource usage
    // -------------------------------------------------------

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

    // -------------------------------------------------------
    // Logs
    // -------------------------------------------------------

    getLogs(options = {}) {
      return this.request("GET", "logs", null, {
        ...options,
        query: this.pagination(options),
        cache: options.cache ?? false,
      });
    },

    getLog(logId, options = {}) {
      const id = this.encode(logId, "logId");
      return this.request("GET", `logs/${id}`, null, options);
    },

    searchLogs(query, options = {}) {
      if (!query || typeof query !== "object") {
        throw new BXMonitoringError("Log search filters are required.", {
          code: "INVALID_ARGUMENT",
        });
      }

      return this.request("GET", "logs/search", null, {
        ...options,
        query: { ...this.pagination(options), ...query },
        cache: false,
      });
    },

    // -------------------------------------------------------
    // Alerts
    // -------------------------------------------------------

    getAlerts(options = {}) {
      return this.request("GET", "alerts", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getAlert(alertId, options = {}) {
      const id = this.encode(alertId, "alertId");
      return this.request("GET", `alerts/${id}`, null, options);
    },

    createAlert(payload, options = {}) {
      this.requireObject(payload, "Alert payload");
      return this.request("POST", "alerts", payload, options);
    },

    updateAlert(alertId, payload, options = {}) {
      const id = this.encode(alertId, "alertId");
      this.requireObject(payload, "Alert payload");

      return this.request("PATCH", `alerts/${id}`, payload, options);
    },

    acknowledgeAlert(alertId, payload = {}, options = {}) {
      const id = this.encode(alertId, "alertId");

      return this.request(
        "POST",
        `alerts/${id}/acknowledge`,
        payload,
        options
      );
    },

    resolveAlert(alertId, payload = {}, options = {}) {
      const id = this.encode(alertId, "alertId");

      return this.request(
        "POST",
        `alerts/${id}/resolve`,
        payload,
        options
      );
    },

    deleteAlert(alertId, options = {}) {
      const id = this.encode(alertId, "alertId");
      return this.request("DELETE", `alerts/${id}`, null, options);
    },

    // -------------------------------------------------------
    // Incidents
    // -------------------------------------------------------

    getIncidents(options = {}) {
      return this.request("GET", "incidents", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getIncident(incidentId, options = {}) {
      const id = this.encode(incidentId, "incidentId");
      return this.request("GET", `incidents/${id}`, null, options);
    },

    createIncident(payload, options = {}) {
      this.requireObject(payload, "Incident payload");
      return this.request("POST", "incidents", payload, options);
    },

    updateIncident(incidentId, payload, options = {}) {
      const id = this.encode(incidentId, "incidentId");
      this.requireObject(payload, "Incident payload");

      return this.request("PATCH", `incidents/${id}`, payload, options);
    },

    closeIncident(incidentId, payload = {}, options = {}) {
      const id = this.encode(incidentId, "incidentId");

      return this.request(
        "POST",
        `incidents/${id}/close`,
        payload,
        options
      );
    },

    // -------------------------------------------------------
    // Historical data and reporting
    // -------------------------------------------------------

    getHistory(metric, options = {}) {
      const name = this.encode(metric, "metric");

      return this.request("GET", `history/${name}`, null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getReports(options = {}) {
      return this.request("GET", "reports", null, {
        ...options,
        query: this.pagination(options),
      });
    },

    getReport(reportId, options = {}) {
      const id = this.encode(reportId, "reportId");
      return this.request("GET", `reports/${id}`, null, options);
    },

    generateReport(payload, options = {}) {
      this.requireObject(payload, "Report payload");
      return this.request("POST", "reports", payload, options);
    },

    // -------------------------------------------------------
    // Validation and events
    // -------------------------------------------------------

    requireObject(value, label) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new BXMonitoringError(`${label} must be an object.`, {
          code: "INVALID_ARGUMENT",
        });
      }
    },

    on(eventName, callback) {
      if (typeof callback !== "function") {
        throw new BXMonitoringError("Callback must be a function.", {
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
              `[BXMonitoring] Event "${eventName}" listener failed:`,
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

  root.BXMonitoring = BXMonitoring;
  root.BXMonitoringError = BXMonitoringError;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BXMonitoring;
    module.exports.BXMonitoring = BXMonitoring;
    module.exports.BXMonitoringError = BXMonitoringError;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
