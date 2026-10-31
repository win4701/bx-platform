
"use strict";

/**
 * BX-CHAIN Configuration Manager
 * Version: 4.2.0
 *
 * Features:
 * - Safe nested configuration management.
 * - Deep immutable defaults.
 * - Transactional initialization and updates.
 * - Configuration validation.
 * - Change subscriptions and events.
 * - CommonJS and browser support.
 *
 * Security:
 * - Rejects prototype pollution paths.
 * - Prevents direct mutation through get().
 * - Validates configuration before committing changes.
 */

class ChainConfig {
  static version = "4.2.0";

  static defaults = null;

  static values = null;

  static listeners = new Set();

  static events = new Map();

  static initialized = false;

  static lastError = null;

  static revision = 0;

  static MAX_DEPTH = 20;

  static BLOCKED_KEYS = new Set([
    "__proto__",
    "prototype",
    "constructor"
  ]);

  // --------------------------------------------------
  // DEFAULT CONFIGURATION
  // --------------------------------------------------

  static _createDefaults() {
    return {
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
        prefix: "bx-chain:v4:",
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
    };
  }

  // --------------------------------------------------
  // OBJECT UTILITIES
  // --------------------------------------------------

  static isPlainObject(value) {
    if (
      value === null ||
      typeof value !== "object"
    ) {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
      prototype === Object.prototype ||
      prototype === null
    );
  }

  static clone(value, depth = 0) {
    if (depth > this.MAX_DEPTH) {
      throw new RangeError(
        "Configuration nesting is too deep"
      );
    }

    if (
      value === null ||
      typeof value !== "object"
    ) {
      return value;
    }

    if (Array.isArray(value)) {
      return value.map(item =>
        this.clone(item, depth + 1)
      );
    }

    if (!this.isPlainObject(value)) {
      throw new TypeError(
        "Only plain objects are supported in configuration"
      );
    }

    const result = Object.create(null);

    for (const key of Object.keys(value)) {
      this._assertSafeKey(key);

      result[key] = this.clone(
        value[key],
        depth + 1
      );
    }

    return result;
  }

  static deepFreeze(value, seen = new WeakSet()) {
    if (
      value === null ||
      typeof value !== "object" ||
      seen.has(value)
    ) {
      return value;
    }

    seen.add(value);

    for (const key of Object.keys(value)) {
      this.deepFreeze(value[key], seen);
    }

    return Object.freeze(value);
  }

  static _assertSafeKey(key) {
    if (
      typeof key !== "string" ||
      this.BLOCKED_KEYS.has(key)
    ) {
      throw new TypeError(
        `Unsafe configuration key: ${String(key)}`
      );
    }
  }

  static _assertDepth(value, depth = 0) {
    if (depth > this.MAX_DEPTH) {
      throw new RangeError(
        "Configuration nesting is too deep"
      );
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        this._assertDepth(item, depth + 1);
      }

      return;
    }

    if (this.isPlainObject(value)) {
      for (const [key, item] of Object.entries(value)) {
        this._assertSafeKey(key);
        this._assertDepth(item, depth + 1);
      }

      return;
    }

    if (
      value !== null &&
      typeof value === "object"
    ) {
      throw new TypeError(
        "Unsupported configuration value"
      );
    }

    if (typeof value === "function" ||
        typeof value === "symbol") {
      throw new TypeError(
        "Functions and symbols are not allowed in configuration"
      );
    }
  }

  static merge(target, source, depth = 0) {
    if (depth > this.MAX_DEPTH) {
      throw new RangeError(
        "Configuration nesting is too deep"
      );
    }

    if (!this.isPlainObject(source)) {
      throw new TypeError(
        "Configuration source must be a plain object"
      );
    }

    for (const [key, value] of Object.entries(source)) {
      this._assertSafeKey(key);

      if (this.isPlainObject(value)) {
        const existing = this.isPlainObject(target[key])
          ? target[key]
          : Object.create(null);

        target[key] = this.merge(
          this.clone(existing),
          value,
          depth + 1
        );
      } else {
        target[key] = this.clone(value);
      }
    }

    return target;
  }

  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  static _ensureDefaults() {
    if (this.defaults === null) {
      this.defaults = this.deepFreeze(
        this._createDefaults()
      );

      this.values = this.clone(this.defaults);
    }
  }

  static initialize(options = {}) {
    this._ensureDefaults();

    if (!this.isPlainObject(options)) {
      throw new TypeError(
        "Initialization options must be a plain object"
      );
    }

    const candidate = this.merge(
      this.clone(this.defaults),
      options
    );

    this._assertDepth(candidate);
    this._validate(candidate);

    const previous = this.clone(this.values);

    this.values = candidate;
    this.initialized = true;
    this.lastError = null;
    this.revision++;

    this.notify({
      type: "initialize",
      path: "*",
      previous,
      value: this.getAll(),
      revision: this.revision,
      timestamp: Date.now()
    });

    this.emit("initialized", this.getAll());

    return this.getAll();
  }

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  static _validate(config) {
    if (!this.isPlainObject(config)) {
      throw new TypeError(
        "Configuration must be a plain object"
      );
    }

    // General configuration.
    if (
      typeof config.environment !== "string" ||
      !config.environment.trim()
    ) {
      throw new TypeError(
        "environment must be a non-empty string"
      );
    }

    if (
      typeof config.module !== "string" ||
      !config.module.trim()
    ) {
      throw new TypeError(
        "module must be a non-empty string"
      );
    }

    // API.
    const api = config.api;

    if (!this.isPlainObject(api)) {
      throw new TypeError(
        "api configuration is required"
      );
    }

    if (
      typeof api.baseURL !== "string" ||
      !api.baseURL.trim() ||
      api.baseURL.length > 2048
    ) {
      throw new TypeError(
        "api.baseURL must be a valid non-empty string"
      );
    }

    if (
      !Number.isSafeInteger(api.timeout) ||
      api.timeout < 1
    ) {
      throw new RangeError(
        "api.timeout must be a positive safe integer"
      );
    }

    this._validateInteger(
      api.retries,
      "api.retries",
      0,
      20
    );

    this._validateInteger(
      api.retryDelay,
      "api.retryDelay",
      0,
      300000
    );

    this._validateInteger(
      api.maxConcurrent,
      "api.maxConcurrent",
      1,
      1000
    );

    if (
      ![
        "omit",
        "same-origin",
        "include"
      ].includes(api.credentials)
    ) {
      throw new TypeError(
        "Invalid api.credentials value"
      );
    }

    if (!this.isPlainObject(api.headers)) {
      throw new TypeError(
        "api.headers must be a plain object"
      );
    }

    for (const [key, value] of Object.entries(api.headers)) {
      if (
        !key.trim() ||
        /[\r\n]/.test(key) ||
        typeof value !== "string" ||
        /[\r\n]/.test(value)
      ) {
        throw new TypeError(
          `Invalid API header: ${key}`
        );
      }
    }

    // URL validation.
    const baseURL = api.baseURL.trim();

    if (
      /^(javascript|data|file):/i.test(baseURL)
    ) {
      throw new Error(
        "Unsupported API URL protocol"
      );
    }

    if (/^http:\/\//i.test(baseURL)) {
      if (
        config.security.allowInsecureHttp !== true
      ) {
        throw new Error(
          "HTTP API URLs require allowInsecureHttp=true"
        );
      }

      if (
        typeof location !== "undefined" &&
        location.protocol === "https:"
      ) {
        throw new Error(
          "HTTP API URLs are not allowed on HTTPS pages"
        );
      }
    }

    // Network.
    const network = config.network;

    if (!this.isPlainObject(network)) {
      throw new TypeError(
        "network configuration is required"
      );
    }

    if (
      typeof network.name !== "string" ||
      !network.name.trim()
    ) {
      throw new TypeError(
        "network.name must be a non-empty string"
      );
    }

    for (const key of [
      "reconnect",
      "chainId"
    ]) {
      if (
        key === "reconnect" &&
        typeof network[key] !== "boolean"
      ) {
        throw new TypeError(
          "network.reconnect must be boolean"
        );
      }
    }

    this._validateInteger(
      network.reconnectDelay,
      "network.reconnectDelay",
      0,
      300000
    );

    this._validateInteger(
      network.maxReconnectAttempts,
      "network.maxReconnectAttempts",
      0,
      100000
    );

    this._validateInteger(
      network.heartbeatInterval,
      "network.heartbeatInterval",
      0,
      3600000
    );

    // Blockchain.
    const blockchain = config.blockchain;

    if (!this.isPlainObject(blockchain)) {
      throw new TypeError(
        "blockchain configuration is required"
      );
    }

    this._validateInteger(
      blockchain.maxPageSize,
      "blockchain.maxPageSize",
      1,
      100000
    );

    this._validateInteger(
      blockchain.pageSize,
      "blockchain.pageSize",
      1,
      blockchain.maxPageSize
    );

    this._validateInteger(
      blockchain.latestBlocksLimit,
      "blockchain.latestBlocksLimit",
      1,
      blockchain.maxPageSize
    );

    this._validateInteger(
      blockchain.latestTransactionsLimit,
      "blockchain.latestTransactionsLimit",
      1,
      100000
    );

    this._validateInteger(
      blockchain.pollingInterval,
      "blockchain.pollingInterval",
      1000,
      3600000
    );

    // Synchronization.
    this._validateInteger(
      config.synchronization.pollingInterval,
      "synchronization.pollingInterval",
      1000,
      3600000
    );

    this._validateInteger(
      config.synchronization.progressPrecision,
      "synchronization.progressPrecision",
      0,
      8
    );

    // Cache.
    if (typeof config.cache.enabled !== "boolean") {
      throw new TypeError(
        "cache.enabled must be boolean"
      );
    }

    this._validateInteger(
      config.cache.maxEntries,
      "cache.maxEntries",
      1,
      1000000
    );

    this._validateInteger(
      config.cache.ttl,
      "cache.ttl",
      0,
      31536000000
    );

    // Storage.
    if (typeof config.storage.enabled !== "boolean") {
      throw new TypeError(
        "storage.enabled must be boolean"
      );
    }

    if (typeof config.storage.persistState !== "boolean") {
      throw new TypeError(
        "storage.persistState must be boolean"
      );
    }

    for (const key of ["prefix", "namespace"]) {
      if (
        typeof config.storage[key] !== "string" ||
        !config.storage[key].trim() ||
        config.storage[key].length > 256
      ) {
        throw new TypeError(
          `storage.${key} must be a valid string`
        );
      }
    }

    // Notifications.
    if (
      typeof config.notifications.enabled !== "boolean"
    ) {
      throw new TypeError(
        "notifications.enabled must be boolean"
      );
    }

    this._validateInteger(
      config.notifications.maxItems,
      "notifications.maxItems",
      1,
      100000
    );

    this._validateInteger(
      config.notifications.pollInterval,
      "notifications.pollInterval",
      1000,
      3600000
    );

    // Logging.
    if (typeof config.logging.enabled !== "boolean") {
      throw new TypeError(
        "logging.enabled must be boolean"
      );
    }

    if (
      !["debug", "info", "warn", "error", "silent"]
        .includes(config.logging.level)
    ) {
      throw new TypeError(
        "Invalid logging.level"
      );
    }

    // Security.
    if (
      typeof config.security.allowInsecureHttp !== "boolean"
    ) {
      throw new TypeError(
        "security.allowInsecureHttp must be boolean"
      );
    }

    this._validateInteger(
      config.security.maxRequestBodySize,
      "security.maxRequestBodySize",
      1,
      100 * 1024 * 1024
    );

    return true;
  }

  static _validateInteger(value, name, min, max) {
    if (
      !Number.isSafeInteger(value) ||
      value < min ||
      value > max
    ) {
      throw new RangeError(
        `${name} must be an integer between ${min} and ${max}`
      );
    }

    return true;
  }

  static validate() {
    this._ensureDefaults();
    return this._validate(this.values);
  }

  // --------------------------------------------------
  // PATH UTILITIES
  // --------------------------------------------------

  static _parsePath(path) {
    const parts = Array.isArray(path)
      ? path.map(String)
      : String(path || "")
          .split(".")
          .filter(Boolean);

    if (parts.length === 0) {
      throw new TypeError(
        "Configuration path cannot be empty"
      );
    }

    if (parts.length > this.MAX_DEPTH) {
      throw new RangeError(
        "Configuration path is too deep"
      );
    }

    for (const part of parts) {
      this._assertSafeKey(part);
    }

    return parts;
  }

  static _getFrom(source, parts, fallback) {
    let current = source;

    for (const part of parts) {
      if (
        current === null ||
        current === undefined ||
        !Object.prototype.hasOwnProperty.call(
          current,
          part
        )
      ) {
        return fallback;
      }

      current = current[part];
    }

    return current === undefined
      ? fallback
      : current;
  }

  // --------------------------------------------------
  // GET
  // --------------------------------------------------

  static get(path, fallback = undefined) {
    this._ensureDefaults();

    if (
      path === undefined ||
      path === null ||
      path === ""
    ) {
      return this.getAll();
    }

    const parts = this._parsePath(path);

    const value = this._getFrom(
      this.values,
      parts,
      fallback
    );

    if (value === fallback) {
      return fallback;
    }

    return this.clone(value);
  }

  static has(path) {
    this._ensureDefaults();

    const parts = this._parsePath(path);
    const marker = Symbol("missing");

    return (
      this._getFrom(
        this.values,
        parts,
        marker
      ) !== marker
    );
  }

  // --------------------------------------------------
  // SET
  // --------------------------------------------------

  static set(path, value) {
    this._ensureDefaults();

    const parts = this._parsePath(path);

    const candidate = this.clone(this.values);

    let current = candidate;

    for (
      let index = 0;
      index < parts.length - 1;
      index++
    ) {
      const part = parts[index];

      if (!this.isPlainObject(current[part])) {
        current[part] = Object.create(null);
      }

      current = current[part];
    }

    const key = parts[parts.length - 1];

    const previous = this._getFrom(
      this.values,
      parts,
      undefined
    );

    current[key] = this.clone(value);

    this._assertDepth(candidate);
    this._validate(candidate);

    this.values = candidate;
    this.lastError = null;
    this.revision++;

    const event = {
      type: "change",
      path: parts.join("."),
      previous: this.clone(previous),
      value: this.clone(value),
      revision: this.revision,
      timestamp: Date.now()
    };

    this.notify(event);
    this.emit("change", event);
    this.emit(`change:${event.path}`, event);

    return this.clone(value);
  }

  // --------------------------------------------------
  // UPDATE
  // --------------------------------------------------

  static update(options = {}) {
    this._ensureDefaults();

    if (!this.isPlainObject(options)) {
      throw new TypeError(
        "Update options must be a plain object"
      );
    }

    const previous = this.clone(this.values);

    const candidate = this.merge(
      this.clone(this.values),
      options
    );

    this._assertDepth(candidate);
    this._validate(candidate);

    this.values = candidate;
    this.lastError = null;
    this.revision++;

    const event = {
      type: "change",
      path: "*",
      previous,
      value: this.getAll(),
      revision: this.revision,
      timestamp: Date.now()
    };

    this.notify(event);
    this.emit("change", event);

    return this.getAll();
  }

  // --------------------------------------------------
  // RESET
  // --------------------------------------------------

  static reset() {
    this._ensureDefaults();

    const previous = this.clone(this.values);

    this.values = this.clone(this.defaults);

    this.lastError = null;
    this.initialized = false;
    this.revision++;

    const event = {
      type: "reset",
      path: "*",
      previous,
      value: this.getAll(),
      revision: this.revision,
      timestamp: Date.now()
    };

    this.notify(event);
    this.emit("reset", event);

    return this.getAll();
  }

  // --------------------------------------------------
  // GETTERS
  // --------------------------------------------------

  static getAll() {
    this._ensureDefaults();
    return this.clone(this.values);
  }

  static getDefaults() {
    this._ensureDefaults();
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

  // --------------------------------------------------
  // LOCAL SUBSCRIPTIONS
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError(
        "Listener must be a function"
      );
    }

    this.listeners.add(listener);

    return () => {
      return this.listeners.delete(listener);
    };
  }

  static notify(event) {
    for (const listener of this.listeners) {
      try {
        listener(
          this.clone(event),
          this.getAll()
        );
      } catch (error) {
        this.lastError = error;

        if (typeof console !== "undefined") {
          console.error(
            "[ChainConfig] Listener error:",
            error
          );
        }
      }
    }
  }

  // --------------------------------------------------
  // EVENT BUS
  // --------------------------------------------------

  static on(eventName, listener) {
    if (
      typeof eventName !== "string" ||
      !eventName.trim() ||
      typeof listener !== "function"
    ) {
      throw new TypeError(
        "Invalid event subscription"
      );
    }

    if (!this.events.has(eventName)) {
      this.events.set(
        eventName,
        new Set()
      );
    }

    this.events.get(eventName).add(listener);

    return () => {
      return this.off(eventName, listener);
    };
  }

  static off(eventName, listener) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) {
      return false;
    }

    const removed = callbacks.delete(listener);

    if (callbacks.size === 0) {
      this.events.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) {
      return;
    }

    for (const callback of callbacks) {
      try {
        callback(payload);
      } catch (error) {
        this.lastError = error;

        if (typeof console !== "undefined") {
          console.error(
            "[ChainConfig] Event listener error:",
            error
          );
        }
      }
    }
  }

  // --------------------------------------------------
  // STATUS
  // --------------------------------------------------

  static getStatus() {
    this._ensureDefaults();

    return {
      version: this.version,
      initialized: this.initialized,
      revision: this.revision,
      listeners: this.listeners.size,
      eventTypes: this.events.size,
      lastError: this.lastError
        ? String(
            this.lastError.message ||
            this.lastError
          )
        : null
    };
  }
}

// --------------------------------------------------
// INITIAL DEFAULTS
// --------------------------------------------------

ChainConfig._ensureDefaults();

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainConfig = ChainConfig;
}

if (
  typeof globalThis !== "undefined" &&
  typeof window === "undefined"
) {
  globalThis.ChainConfig = ChainConfig;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainConfig;
}
