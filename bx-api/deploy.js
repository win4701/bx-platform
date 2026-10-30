
"use strict";

/**
 * BXS Network — Deployment API
 * Version 4.2.0
 *
 * Contract, token and project deployment client.
 * Uses the shared BXAPI client.
 *
 * IMPORTANT:
 * Deployment endpoints must be implemented by the server.
 * This module does not perform blockchain deployment by itself.
 */

class BXDeployError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXDeployError";
    this.code = options.code || "DEPLOY_ERROR";
    this.status = options.status ?? null;
    this.details = options.details ?? null;

    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

class BXDeploy {
  static version = "4.2.0";
  static client = null;
  static initialized = false;

  static deployments = new Map();
  static listeners = new Map();

  static config = {
    timeout: 60000,
    pollInterval: 3000,
    maxPollAttempts: 40,
    maxSourceSize: 1024 * 1024,
    maxTrackedDeployments: 1000
  };

  static terminalSuccessStatuses = new Set([
    "confirmed",
    "deployed",
    "success",
    "completed",
    "finalized"
  ]);

  static terminalFailureStatuses = new Set([
    "failed",
    "rejected",
    "error",
    "cancelled",
    "canceled"
  ]);

  /* ==========================================
     INITIALIZATION
  ========================================== */

  static initialize(options = {}) {
    this.requireObject(options, "Initialization options");

    const nextConfig = {
      ...this.config
    };

    const configurableKeys = [
      "timeout",
      "pollInterval",
      "maxPollAttempts",
      "maxSourceSize",
      "maxTrackedDeployments"
    ];

    for (const key of configurableKeys) {
      if (options[key] !== undefined) {
        nextConfig[key] = options[key];
      }
    }

    this.validateConfig(nextConfig);

    this.config = nextConfig;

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

  static validateConfig(config) {
    const positiveNumbers = [
      "timeout",
      "pollInterval",
      "maxSourceSize",
      "maxTrackedDeployments"
    ];

    for (const key of positiveNumbers) {
      if (
        !Number.isSafeInteger(config[key]) ||
        config[key] < 1
      ) {
        throw new BXDeployError(
          `Invalid configuration value: ${key}`,
          { code: "INVALID_CONFIG" }
        );
      }
    }

    if (
      !Number.isSafeInteger(config.maxPollAttempts) ||
      config.maxPollAttempts < 1
    ) {
      throw new BXDeployError(
        "maxPollAttempts must be a positive integer",
        { code: "INVALID_CONFIG" }
      );
    }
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

    throw new BXDeployError(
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

  /* ==========================================
     VALIDATION
  ========================================== */

  static requireObject(value, name) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new BXDeployError(
        `${name} must be an object`,
        { code: "INVALID_INPUT" }
      );
    }
  }

  static requireString(
    value,
    name,
    maxLength = 256
  ) {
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
    if (
      typeof source !== "string" ||
      !source.trim()
    ) {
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
    if (network === undefined || network === null) {
      return network;
    }

    if (
      typeof network !== "string" ||
      !network.trim() ||
      network.length > 100
    ) {
      throw new BXDeployError(
        "Invalid network identifier",
        { code: "INVALID_NETWORK" }
      );
    }

    return network.trim();
  }

  static validateSignal(signal) {
    if (signal === undefined || signal === null) {
      return;
    }

    if (
      typeof signal.aborted !== "boolean" ||
      typeof signal.addEventListener !== "function"
    ) {
      throw new BXDeployError(
        "Invalid AbortSignal",
        { code: "INVALID_SIGNAL" }
      );
    }
  }

  static assertNotAborted(signal) {
    if (signal?.aborted) {
      throw new BXDeployError(
        "Operation was cancelled",
        { code: "REQUEST_ABORTED" }
      );
    }
  }

  /* ==========================================
     REQUEST HELPERS
  ========================================== */

  static async request(
    method,
    endpoint,
    data = null,
    options = {}
  ) {
    this.requireString(method, "HTTP method", 16);
    this.requireString(endpoint, "Endpoint", 2048);
    this.requireObject(options, "Request options");

    this.validateSignal(options.signal);
    this.assertNotAborted(options.signal);

    const client = this.getClient();

    const timeout = options.timeout ?? this.config.timeout;

    if (
      !Number.isSafeInteger(timeout) ||
      timeout < 1
    ) {
      throw new BXDeployError(
        "Request timeout must be a positive integer",
        { code: "INVALID_TIMEOUT" }
      );
    }

    try {
      return await client.request(
        method.toUpperCase(),
        endpoint,
        data,
        {
          timeout,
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
    return this.request(
      "GET",
      endpoint,
      null,
      {
        ...options,
        query
      }
    );
  }

  static post(endpoint, data, options = {}) {
    return this.request(
      "POST",
      endpoint,
      data,
      options
    );
  }

  /* ==========================================
     DEPLOYMENT RESPONSE HELPERS
  ========================================== */

  static extractDeploymentId(result) {
    return (
      result?.id ??
      result?.deploymentId ??
      result?.deployment?.id ??
      result?.hash ??
      result?.transactionHash ??
      null
    );
  }

  static requireDeploymentId(result) {
    const id = this.extractDeploymentId(result);

    if (
      id === null ||
      id === undefined ||
      String(id).trim() === ""
    ) {
      throw new BXDeployError(
        "Deployment response does not contain a deployment identifier",
        {
          code: "MISSING_DEPLOYMENT_ID",
          details: result
        }
      );
    }

    return String(id);
  }

  static getResponseStatus(result) {
    return String(
      result?.status ??
      result?.deployment?.status ??
      result?.data?.status ??
      ""
    ).trim().toLowerCase();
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

    const id = this.requireDeploymentId(result);

    this.trackDeployment(result, {
      type: "contract",
      network: payload.network,
      id
    });

    this.emit("deployment:submitted", {
      type: "contract",
      id,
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

    return this.post(
      "/deploy/compile",
      payload,
      options
    );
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

    const name = this.requireString(
      data.name,
      "Token name"
    );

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

    const id = this.requireDeploymentId(result);

    this.trackDeployment(result, {
      type: "token",
      network: payload.network,
      id
    });

    this.emit("deployment:submitted", {
      type: "token",
      id,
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
      name: this.requireString(
        data.name,
        "Project name"
      )
    };

    this.validateNetwork(payload.network);

    const result = await this.post(
      "/deploy/project",
      payload,
      options
    );

    const id = this.requireDeploymentId(result);

    this.trackDeployment(result, {
      type: "project",
      network: payload.network,
      id
    });

    this.emit("deployment:submitted", {
      type: "project",
      id,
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

    return this.get(
      "/deployments",
      query,
      options
    );
  }

  /* ==========================================
     WAIT FOR DEPLOYMENT
  ========================================== */

  static async waitForDeployment(id, options = {}) {
    id = this.requireString(id, "Deployment ID");

    const interval =
      options.pollInterval ?? this.config.pollInterval;

    const maxAttempts =
      options.maxAttempts ?? this.config.maxPollAttempts;

    if (
      !Number.isSafeInteger(interval) ||
      interval < 250
    ) {
      throw new BXDeployError(
        "pollInterval must be at least 250ms",
        { code: "INVALID_POLL_INTERVAL" }
      );
    }

    if (
      !Number.isSafeInteger(maxAttempts) ||
      maxAttempts < 1
    ) {
      throw new BXDeployError(
        "maxAttempts must be a positive integer",
        { code: "INVALID_MAX_ATTEMPTS" }
      );
    }

    this.validateSignal(options.signal);

    const startedAt = Date.now();
    const timeout =
      options.timeout ?? this.config.timeout;

    if (
      !Number.isSafeInteger(timeout) ||
      timeout < 1
    ) {
      throw new BXDeployError(
        "Polling timeout must be a positive integer",
        { code: "INVALID_TIMEOUT" }
      );
    }

    const deadline = startedAt + timeout;

    for (
      let attempt = 1;
      attempt <= maxAttempts;
      attempt += 1
    ) {
      this.assertNotAborted(options.signal);

      const remaining = deadline - Date.now();

      if (remaining <= 0) {
        break;
      }

      const result = await this.getDeploymentStatus(
        id,
        {
          signal: options.signal,
          timeout: Math.min(
            remaining,
            options.requestTimeout ?? this.config.timeout
          )
        }
      );

      const status = this.getResponseStatus(result);

      this.emit("deployment:status", {
        id,
        status,
        attempt,
        result
      });

      if (this.terminalSuccessStatuses.has(status)) {
        this.updateDeployment(id, {
          status,
          result,
          completedAt: Date.now()
        });

        this.emit("deployment:completed", {
          id,
          status,
          result
        });

        return result;
      }

      if (this.terminalFailureStatuses.has(status)) {
        this.updateDeployment(id, {
          status,
          result,
          completedAt: Date.now()
        });

        this.emit("deployment:failed", {
          id,
          status,
          result
        });

        throw new BXDeployError(
          result?.message ||
            `Deployment ended with status: ${status}`,
          {
            code: "DEPLOYMENT_FAILED",
            details: result
          }
        );
      }

      if (attempt < maxAttempts) {
        const delay = Math.min(
          interval,
          Math.max(0, deadline - Date.now())
        );

        if (delay > 0) {
          await this.delay(delay, options.signal);
        }
      }
    }

    throw new BXDeployError(
      "Timed out while waiting for deployment confirmation",
      {
        code: "DEPLOYMENT_TIMEOUT",
        details: {
          id,
          maxAttempts,
          timeout
        }
      }
    );
  }

  static delay(ms, signal) {
    return new Promise((resolve, reject) => {
      try {
        this.assertNotAborted(signal);
      } catch (error) {
        reject(error);
        return;
      }

      let timer = null;
      let settled = false;

      const cleanup = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }

        signal?.removeEventListener(
          "abort",
          onAbort
        );
      };

      const finish = (callback, value) => {
        if (settled) return;

        settled = true;
        cleanup();
        callback(value);
      };

      const onAbort = () => {
        finish(
          reject,
          new BXDeployError(
            "Operation cancelled",
            { code: "REQUEST_ABORTED" }
          )
        );
      };

      timer = setTimeout(() => {
        finish(resolve);
      }, ms);

      signal?.addEventListener(
        "abort",
        onAbort,
        { once: true }
      );

      // Close the race between the initial check
      // and registering the abort listener.
      if (signal?.aborted) {
        onAbort();
      }
    });
  }

  /* ==========================================
     DEPLOYMENT HISTORY
  ========================================== */

  static trackDeployment(result, metadata = {}) {
    this.requireObject(metadata, "Deployment metadata");

    const id = metadata.id ||
      this.extractDeploymentId(result);

    if (!id) {
      return null;
    }

    const key = String(id);

    const existing = this.deployments.get(key);

    const record = {
      id: key,
      type: metadata.type || existing?.type || "unknown",
      network:
        metadata.network ??
        existing?.network ??
        null,

      status:
        this.getResponseStatus(result) ||
        existing?.status ||
        "submitted",

      transactionHash:
        result?.transactionHash ||
        result?.hash ||
        existing?.transactionHash ||
        null,

      contractAddress:
        result?.contractAddress ||
        result?.address ||
        existing?.contractAddress ||
        null,

      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
      result
    };

    this.deployments.set(key, record);
    this.enforceHistoryLimit();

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
      id: key,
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
    this.requireObject(filters, "Deployment filters");

    let results = Array.from(
      this.deployments.values()
    );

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

  static enforceHistoryLimit() {
    const limit = this.config.maxTrackedDeployments;

    if (this.deployments.size <= limit) {
      return;
    }

    const ordered = Array.from(
      this.deployments.entries()
    ).sort(
      (a, b) => a[1].createdAt - b[1].createdAt
    );

    const excess = ordered.length - limit;

    for (let i = 0; i < excess; i += 1) {
      this.deployments.delete(ordered[i][0]);
    }
  }

  static clearHistory() {
    this.deployments.clear();

    this.emit("history:cleared", {
      timestamp: Date.now()
    });
  }

  /* ==========================================
     EVENTS
  ========================================== */

  static on(eventName, callback) {
    this.requireString(eventName, "Event name");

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
            "[BXDeploy] Event listener error:",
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
      name: "BXDeploy",
      version: this.version,
      initialized: this.initialized,
      clientAvailable: Boolean(
        this.client ||
        this.getGlobal("BXAPI") ||
        this.getGlobal("$api")
      ),
      trackedDeployments: this.deployments.size,
      configuration: {
        timeout: this.config.timeout,
        pollInterval: this.config.pollInterval,
        maxPollAttempts: this.config.maxPollAttempts,
        maxSourceSize: this.config.maxSourceSize,
        maxTrackedDeployments:
          this.config.maxTrackedDeployments
      }
    };
  }

  static reset(options = {}) {
    this.requireObject(options, "Reset options");

    this.deployments.clear();
    this.listeners.clear();

    if (options.client !== false) {
      this.client = null;
    }

    this.initialized = false;

    return this;
  }
}

/* ==========================================
   GLOBAL EXPORTS
========================================== */

if (typeof window !== "undefined") {
  window.BXDeploy = BXDeploy;
  window.BXDeployError = BXDeployError;
}

if (
  typeof globalThis !== "undefined" &&
  typeof window === "undefined"
) {
  globalThis.BXDeploy = BXDeploy;
  globalThis.BXDeployError = BXDeployError;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = BXDeploy;
  module.exports.BXDeploy = BXDeploy;
  module.exports.BXDeployError = BXDeployError;
}
