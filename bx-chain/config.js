
"use strict";

class ChainConfig {
  static version = "3.0.0";

  static defaults = Object.freeze({
    environment: "production",
    module: "bx-chain",

    api: {
      baseURL: "/api/chain",
      timeout: 15000,
      retries: 2,
      retryDelay: 500,
      maxConcurrent: 10,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      }
    },

    network: {
      name: "mainnet",
      chainId: null,
      reconnect: true,
      reconnectDelay: 3000,
      maxReconnectAttempts: 10,
      heartbeatInterval: 30000
    },

    blockchain: {
      pageSize: 25,
      maxPageSize: 100,
      latestBlocksLimit: 10,
      latestTransactionsLimit: 20,
      pollingInterval: 15000
    },

    synchronization: {
      pollingInterval: 5000,
      progressPrecision: 2
    },

    cache: {
      enabled: true,
      ttl: 30000,
      maxEntries: 1000
    },

    storage: {
      enabled: true,
      prefix: "bx-chain:v3:",
      namespace: "default",
      persistState: false
    },

    notifications: {
      enabled: true,
      maxItems: 500,
      pollInterval: 15000
    },

    logging: {
      enabled: true,
      level: "warn"
    },

    security: {
      allowInsecureHttp: false,
      maxRequestBodySize: 2 * 1024 * 1024
    }
  });

  static values = this.clone(this.defaults);
  static listeners = new Set();
  static initialized = false;
  static lastError = null;

  static clone(value) {
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch {
        // Fall through to JSON cloning.
      }
    }

    return JSON.parse(JSON.stringify(value));
  }

  static isPlainObject(value) {
    if (!value || typeof value !== "object") return false;

    const prototype = Object.getPrototypeOf(value);

    return prototype === Object.prototype || prototype === null;
  }

  static merge(target, source) {
    if (!this.isPlainObject(source)) {
      return target;
    }

    for (const [key, value] of Object.entries(source)) {
      if (this.isPlainObject(value)) {
        const existing = this.isPlainObject(target[key])
          ? target[key]
          : {};

        target[key] = this.merge({ ...existing }, value);
      } else {
        target[key] = value;
      }
    }

    return target;
  }

  static initialize(options = {}) {
    this.values = this.merge(
      this.clone(this.defaults),
      options
    );

    this.validate();

    this.initialized = true;
    this.lastError = null;
    this.emit("initialized", this.getAll());

    return this.getAll();
  }

  static validate() {
    const config = this.values;

    if (
      typeof config.api?.baseURL !== "string" ||
      !config.api.baseURL.trim()
    ) {
      throw new TypeError("api.baseURL must be a non-empty string");
    }

    if (
      !Number.isFinite(config.api.timeout) ||
      config.api.timeout <= 0
    ) {
      throw new TypeError("api.timeout must be greater than zero");
    }

    if (
      !Number.isInteger(config.api.maxConcurrent) ||
      config.api.maxConcurrent < 1
    ) {
      throw new TypeError("api.maxConcurrent must be a positive integer");
    }

    if (
      !Number.isInteger(config.blockchain.pageSize) ||
      config.blockchain.pageSize < 1 ||
      config.blockchain.pageSize > config.blockchain.maxPageSize
    ) {
      throw new TypeError("blockchain.pageSize is outside the allowed range");
    }

    if (
      !Number.isInteger(config.cache.maxEntries) ||
      config.cache.maxEntries < 1
    ) {
      throw new TypeError("cache.maxEntries must be a positive integer");
    }

    if (
      !Number.isFinite(config.cache.ttl) ||
      config.cache.ttl < 0
    ) {
      throw new TypeError("cache.ttl cannot be negative");
    }

    if (
      !Number.isFinite(config.security.maxRequestBodySize) ||
      config.security.maxRequestBodySize < 1
    ) {
      throw new TypeError(
        "security.maxRequestBodySize must be positive"
      );
    }

    if (
      typeof config.api.baseURL === "string" &&
      /^http:\/\//i.test(config.api.baseURL) &&
      !config.security.allowInsecureHttp &&
      typeof location !== "undefined" &&
      location.protocol === "https:"
    ) {
      throw new Error(
        "Insecure HTTP API URLs are not allowed on HTTPS pages"
      );
    }

    return true;
  }

  static get(path, fallback = undefined) {
    if (!path) return this.getAll();

    const parts = Array.isArray(path)
      ? path
      : String(path).split(".").filter(Boolean);

    let current = this.values;

    for (const part of parts) {
      if (
        current === null ||
        current === undefined ||
        !Object.prototype.hasOwnProperty.call(Object(current), part)
      ) {
        return fallback;
      }

      current = current[part];
    }

    return current === undefined ? fallback : current;
  }

  static has(path) {
    const marker = Symbol("missing");

    return this.get(path, marker) !== marker;
  }

  static set(path, value) {
    const parts = Array.isArray(path)
      ? path.map(String)
      : String(path).split(".").filter(Boolean);

    if (parts.length === 0) {
      throw new TypeError("Configuration path cannot be empty");
    }

    const previousValues = this.clone(this.values);
    let current = this.values;

    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index];

      if (!this.isPlainObject(current[part])) {
        current[part] = {};
      }

      current = current[part];
    }

    const key = parts[parts.length - 1];
    const previous = current[key];

    current[key] = value;

    try {
      this.validate();
    } catch (error) {
      this.values = previousValues;
      this.lastError = error;
      throw error;
    }

    this.lastError = null;

    const event = {
      path: parts.join("."),
      previous,
      value,
      timestamp: Date.now()
    };

    this.notify(event);
    this.emit("change", event);
    this.emit(`change:${event.path}`, event);

    return value;
  }

  static update(options = {}) {
    const previousValues = this.clone(this.values);

    this.values = this.merge(
      this.clone(this.values),
      options
    );

    try {
      this.validate();
    } catch (error) {
      this.values = previousValues;
      this.lastError = error;
      throw error;
    }

    this.lastError = null;

    this.notify({
      path: "*",
      previous: previousValues,
      value: this.getAll(),
      timestamp: Date.now()
    });

    this.emit("change", {
      path: "*",
      previous: previousValues,
      value: this.getAll(),
      timestamp: Date.now()
    });

    return this.getAll();
  }

  static reset() {
    const previous = this.getAll();

    this.values = this.clone(this.defaults);
    this.lastError = null;

    this.notify({
      path: "*",
      previous,
      value: this.getAll(),
      timestamp: Date.now()
    });

    this.emit("reset", this.getAll());

    return this.getAll();
  }

  static getAll() {
    return this.clone(this.values);
  }

  static getDefaults() {
    return this.clone(this.defaults);
  }

  static getAPIConfig() {
    return this.get("api");
  }

  static getNetworkConfig() {
    return this.get("network");
  }

  static getStorageConfig() {
    return this.get("storage");
  }

  static getCacheConfig() {
    return this.get("cache");
  }

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  static notify(event) {
    for (const listener of this.listeners) {
      try {
        listener(event, this.getAll());
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static on(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    if (!this.events.has(eventName)) {
      this.events.set(eventName, new Set());
    }

    this.events.get(eventName).add(listener);

    return () => this.off(eventName, listener);
  }

  static events = new Map();

  static off(eventName, listener) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) return false;

    const removed = callbacks.delete(listener);

    if (callbacks.size === 0) {
      this.events.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) return;

    for (const callback of callbacks) {
      try {
        callback(payload);
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static getStatus() {
    return {
      version: this.version,
      initialized: this.initialized,
      listeners: this.listeners.size,
      lastError: this.lastError
        ? String(this.lastError.message || this.lastError)
        : null
    };
  }
}

if (typeof window !== "undefined") {
  window.ChainConfig = ChainConfig;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainConfig;
}
