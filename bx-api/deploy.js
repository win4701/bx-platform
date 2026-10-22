
"use strict";

/**
 * BXS Network — Deployment API
 * Version 3.0.0
 *
 * Handles deployment requests for contracts, tokens and projects.
 * Uses the shared BXAPI client.
 *
 * Note: Endpoint paths must match the server implementation.
 */

class BXDeployError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXDeployError";
    this.code = options.code || "DEPLOY_ERROR";
    this.status = options.status ?? null;
    this.details = options.details ?? null;
    this.cause = options.cause;
  }
}

class BXDeploy {
  static version = "3.0.0";
  static client = null;
  static initialized = false;
  static deployments = new Map();
  static listeners = new Map();

  static config = {
    timeout: 60000,
    pollInterval: 3000,
    maxPollAttempts: 40,
    maxSourceSize: 1024 * 1024
  };

  /* ==========================================
     INITIALIZATION
  ========================================== */

  static initialize(options = {}) {
    this.config = {
      ...this.config,
      ...options
    };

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

    const client =
      this.getGlobal("BXAPI") ||
      this.getGlobal("$api");

    if (client && typeof client.request === "function") {
      this.client = client;
      return client;
    }

    throw new BXDeployError(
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

  /* ==========================================
     VALIDATION
  ========================================== */

  static requireObject(value, name) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new BXDeployError(`${name} must be an object`, {
        code: "INVALID_INPUT"
      });
    }
  }

  static requireString(value, name, maxLength = 256) {
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.length > maxLength
    ) {
      throw new BXDeployError(
        `${name} must be a non-empty string of at most ${maxLength} characters`,
        { code: "INVALID_INPUT" }
      );
    }

    return value.trim();
  }

  static validateSource(source) {
    if (typeof source !== "string" || !source.trim()) {
      throw new BXDeployError(
        "Contract source is required",
        { code: "INVALID_SOURCE" }
      );
    }

    if (source.length > this.config.maxSourceSize) {
      throw new BXDeployError(
        "Contract source exceeds the configured size limit",
        { code: "SOURCE_TOO_LARGE" }
      );
    }

    return source;
  }

  static validateNetwork(network) {
    if (
      network !== undefined &&
      (
        typeof network !== "string" ||
        !network.trim() ||
        network.length > 100
      )
    ) {
      throw new BXDeployError(
        "Invalid network identifier",
        { code: "INVALID_NETWORK" }
      );
    }

    return network;
  }

  /* ==========================================
     REQUEST HELPERS
  ========================================== */

  static async request(method, endpoint, data = null, options = {}) {
    const client = this.getClient();

    try {
      return await client.request(
        method,
        endpoint,
        data,
        {
          timeout: options.timeout ?? this.config.timeout,
          signal: options.signal,
          headers: options.headers,
          query: options.query
        }
      );
    } catch (error) {
      if (error instanceof BXDeployError) {
        throw error;
      }

      throw new BXDeployError(
        error?.message || "Deployment API request failed",
        {
          code: error?.code || "REQUEST_FAILED",
          status: error?.status ?? null,
          details: error?.details ?? null,
          cause: error
        }
      );
    }
  }

  static get(endpoint, query = null, options = {}) {
    return this.request("GET", endpoint, null, {
      ...options,
      query
    });
  }

  static post(endpoint, data, options = {}) {
    return this.request("POST", endpoint, data, options);
  }

  /* ==========================================
     CONTRACT DEPLOYMENT
  ========================================== */

  static async deployContract(data, options = {}) {
    this.requireObject(data, "Deployment data");

    const payload = {
      ...data,
      source: this.validateSource(data.source)
    };

    this.validateNetwork(payload.network);

    if (payload.name !== undefined) {
      payload.name = this.requireString(
        payload.name,
        "Contract name"
      );
    }

    if (payload.compiler !== undefined) {
      payload.compiler = this.requireString(
        payload.compiler,
        "Compiler"
      );
    }

    const result = await this.post(
      "/deploy/contract",
      payload,
      options
    );

    this.trackDeployment(result, {
      type: "contract",
      network: payload.network
    });

    this.emit("deployment:submitted", {
      type: "contract",
      result
    });

    return result;
  }

  static compileContract(data, options = {}) {
    this.requireObject(data, "Compilation data");

    const payload = {
      ...data,
      source: this.validateSource(data.source)
    };

    return this.post("/deploy/compile", payload, options);
  }

  static estimateDeployment(data, options = {}) {
    this.requireObject(data, "Deployment data");

    const payload = {
      ...data,
      source: this.validateSource(data.source)
    };

    return this.post(
      "/deploy/estimate",
      payload,
      options
    );
  }

  /* ==========================================
     TOKEN DEPLOYMENT
  ========================================== */

  static async deployToken(data, options = {}) {
    this.requireObject(data, "Token data");

    const name = this.requireString(data.name, "Token name");
    const symbol = this.requireString(
      data.symbol,
      "Token symbol",
      32
    );

    const decimals = data.decimals ?? 18;

    if (
      !Number.isInteger(decimals) ||
      decimals < 0 ||
      decimals > 36
    ) {
      throw new BXDeployError(
        "Token decimals must be an integer between 0 and 36",
        { code: "INVALID_DECIMALS" }
      );
    }

    const payload = {
      ...data,
      name,
      symbol,
      decimals
    };

    this.validateNetwork(payload.network);

    const result = await this.post(
      "/deploy/token",
      payload,
      options
    );

    this.trackDeployment(result, {
      type: "token",
      network: payload.network
    });

    this.emit("deployment:submitted", {
      type: "token",
      result
    });

    return result;
  }

  /* ==========================================
     PROJECT DEPLOYMENT
  ========================================== */

  static async deployProject(data, options = {}) {
    this.requireObject(data, "Project data");

    const payload = {
      ...data,
      name: this.requireString(data.name, "Project name")
    };

    this.validateNetwork(payload.network);

    const result = await this.post(
      "/deploy/project",
      payload,
      options
    );

    this.trackDeployment(result, {
      type: "project",
      network: payload.network
    });

    this.emit("deployment:submitted", {
      type: "project",
      result
    });

    return result;
  }

  /* ==========================================
     DEPLOYMENT STATUS
  ========================================== */

  static getDeployment(id, options = {}) {
    id = this.requireString(id, "Deployment ID");

    return this.get(
      `/deploy/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  static getDeploymentStatus(id, options = {}) {
    id = this.requireString(id, "Deployment ID");

    return this.get(
      `/deploy/${encodeURIComponent(id)}/status`,
      null,
      options
    );
  }

  static listDeployments(query = {}, options = {}) {
    this.requireObject(query, "Deployment query");

    return this.get("/deployments", query, options);
  }

  static async waitForDeployment(id, options = {}) {
    id = this.requireString(id, "Deployment ID");

    const interval = options.pollInterval ??
      this.config.pollInterval;

    const maxAttempts = options.maxAttempts ??
      this.config.maxPollAttempts;

    if (!Number.isFinite(interval) || interval < 250) {
      throw new BXDeployError(
        "pollInterval must be at least 250ms",
        { code: "INVALID_POLL_INTERVAL" }
      );
    }

    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new BXDeployError(
        "maxAttempts must be a positive integer",
        { code: "INVALID_MAX_ATTEMPTS" }
      );
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (options.signal?.aborted) {
        throw new BXDeployError(
          "Deployment polling was cancelled",
          { code: "REQUEST_ABORTED" }
        );
      }

      const result = await this.getDeploymentStatus(id, {
        signal: options.signal
      });

      const status = String(
        result?.status ??
        result?.deployment?.status ??
        ""
      ).toLowerCase();

      this.emit("deployment:status", {
        id,
        status,
        attempt,
        result
      });

      if (
        ["confirmed", "deployed", "success", "completed", "finalized"]
          .includes(status)
      ) {
        this.updateDeployment(id, {
          status,
          result
        });

        return result;
      }

      if (
        ["failed", "rejected", "error", "cancelled", "canceled"]
          .includes(status)
      ) {
        this.updateDeployment(id, {
          status,
          result
        });

        throw new BXDeployError(
          result?.message || `Deployment ended with status: ${status}`,
          {
            code: "DEPLOYMENT_FAILED",
            details: result
          }
        );
      }

      if (attempt < maxAttempts) {
        await this.delay(interval, options.signal);
      }
    }

    throw new BXDeployError(
      "Timed out while waiting for deployment confirmation",
      { code: "DEPLOYMENT_TIMEOUT" }
    );
  }

  static delay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new BXDeployError(
          "Operation cancelled",
          { code: "REQUEST_ABORTED" }
        ));
        return;
      }

      let timer;

      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      };

      const onAbort = () => {
        cleanup();

        reject(new BXDeployError(
          "Operation cancelled",
          { code: "REQUEST_ABORTED" }
        ));
      };

      timer = setTimeout(() => {
        cleanup();
        resolve();
      }, ms);

      signal?.addEventListener("abort", onAbort, {
        once: true
      });
    });
  }

  /* ==========================================
     DEPLOYMENT HISTORY
  ========================================== */

  static trackDeployment(result, metadata = {}) {
    const id =
      result?.id ??
      result?.deploymentId ??
      result?.deployment?.id ??
      result?.hash ??
      result?.transactionHash;

    if (!id) {
      return null;
    }

    const record = {
      id: String(id),
      type: metadata.type || "unknown",
      network: metadata.network ?? null,
      status: result?.status || "submitted",
      transactionHash:
        result?.transactionHash ||
        result?.hash ||
        null,
      contractAddress:
        result?.contractAddress ||
        result?.address ||
        null,
      createdAt: Date.now(),
      result
    };

    this.deployments.set(record.id, record);

    return record;
  }

  static updateDeployment(id, updates = {}) {
    const key = String(id);
    const existing = this.deployments.get(key);

    if (!existing) {
      return null;
    }

    const updated = {
      ...existing,
      ...updates,
      updatedAt: Date.now()
    };

    this.deployments.set(key, updated);

    this.emit("deployment:updated", updated);

    return updated;
  }

  static getTrackedDeployment(id) {
    return this.deployments.get(String(id)) || null;
  }

  static getTrackedDeployments(filters = {}) {
    let results = Array.from(this.deployments.values());

    if (filters.type) {
      results = results.filter(
        item => item.type === filters.type
      );
    }

    if (filters.status) {
      results = results.filter(
        item => item.status === filters.status
      );
    }

    if (filters.network) {
      results = results.filter(
        item => item.network === filters.network
      );
    }

    return results.sort(
      (a, b) => b.createdAt - a.createdAt
    );
  }

  static clearHistory() {
    this.deployments.clear();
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
          console.error("[BXDeploy] Event listener error:", error);
        }
      }
    }
  }

  /* ==========================================
     STATUS AND RESET
  ========================================== */

  static getStatus() {
    return {
      name: "BXDeploy",
      version: this.version,
      initialized: this.initialized,
      clientAvailable: Boolean(
        this.client ||
        this.getGlobal("BXAPI") ||
        this.getGlobal("$api")
      ),
      trackedDeployments: this.deployments.size
    };
  }

  static reset(options = {}) {
    this.deployments.clear();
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
  window.BXDeploy = BXDeploy;
  window.BXDeployError = BXDeployError;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXDeploy;
  module.exports.BXDeploy = BXDeploy;
  module.exports.BXDeployError = BXDeployError;
}
