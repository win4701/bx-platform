"use strict";

class ChainStorage {
  static prefix = "bx-chain:v3:";
  static version = 3;
  static memory = new Map();
  static listeners = new Set();
  static namespace = "default";
  static backend = null;
  static initialized = false;
  static lastError = null;
  static serialize = true;

  static get storageKey() {
    return `${this.prefix}${this.namespace}:`;
  }

  static getPersistentStorage() {
    try {
      if (typeof globalThis === "undefined") return null;

      const storage = globalThis.localStorage;
      if (!storage) return null;

      const testKey = `${this.prefix}__test__`;

      storage.setItem(testKey, "1");
      storage.removeItem(testKey);

      return storage;
    } catch {
      return null;
    }
  }

  static initialize(options = {}) {
    if (options.namespace !== undefined) {
      this.setNamespace(options.namespace);
    }

    if (options.prefix !== undefined) {
      this.setPrefix(options.prefix);
    }

    if (options.backend !== undefined) {
      this.setBackend(options.backend);
    }

    if (options.serialize !== undefined) {
      this.serialize = Boolean(options.serialize);
    }

    this.initialized = true;
    this.lastError = null;

    this.emit("initialized", {
      namespace: this.namespace,
      persistent: Boolean(this.getBackend()),
      version: this.version
    });

    return this;
  }

  static setNamespace(namespace) {
    if (typeof namespace !== "string" || !namespace.trim()) {
      throw new TypeError("Storage namespace must be a non-empty string");
    }

    this.namespace = namespace.trim();
    return this;
  }

  static setPrefix(prefix) {
    if (typeof prefix !== "string" || !prefix.trim()) {
      throw new TypeError("Storage prefix must be a non-empty string");
    }

    this.prefix = prefix;
    return this;
  }

  static setBackend(backend) {
    if (
      backend !== null &&
      (typeof backend.getItem !== "function" ||
        typeof backend.setItem !== "function" ||
        typeof backend.removeItem !== "function")
    ) {
      throw new TypeError(
        "Backend must implement getItem, setItem, and removeItem"
      );
    }

    this.backend = backend;
    return this;
  }

  static getBackend() {
    return this.backend || this.getPersistentStorage();
  }

  static key(key) {
    if (typeof key !== "string" || !key.trim()) {
      throw new TypeError("Storage key must be a non-empty string");
    }

    return `${this.storageKey}${key.trim()}`;
  }

  static encode(value) {
    if (!this.serialize) return value;

    return JSON.stringify({
      version: this.version,
      value
    });
  }

  static decode(raw) {
    if (raw === null || raw === undefined) return null;

    if (!this.serialize) return raw;

    let parsed;

    try {
      parsed = JSON.parse(raw);
    } catch {
      // Support values written by older versions.
      return raw;
    }

    if (
      parsed &&
      typeof parsed === "object" &&
      Object.prototype.hasOwnProperty.call(parsed, "value") &&
      Object.prototype.hasOwnProperty.call(parsed, "version")
    ) {
      return parsed.value;
    }

    return parsed;
  }

  static notifyChange(type, key, value) {
    const event = {
      type,
      key,
      value,
      namespace: this.namespace,
      timestamp: Date.now()
    };

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        this.lastError = error;
      }
    }

    this.emit(type, event);
  }

  static events = new Map();

  static on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Event callback must be a function");
    }

    if (!this.events.has(eventName)) {
      this.events.set(eventName, new Set());
    }

    this.events.get(eventName).add(callback);

    return () => this.off(eventName, callback);
  }

  static off(eventName, callback) {
    const callbacks = this.events.get(eventName);
    if (!callbacks) return false;

    const removed = callbacks.delete(callback);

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

  static subscribe(callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Subscriber must be a function");
    }

    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  static async get(key, fallback = null) {
    const fullKey = this.key(key);

    try {
      const backend = this.getBackend();
      let raw;

      if (backend) {
        raw = backend.getItem(fullKey);
      } else {
        raw = this.memory.has(fullKey)
          ? this.memory.get(fullKey)
          : null;
      }

      if (raw === null || raw === undefined) {
        return fallback;
      }

      const value = this.decode(raw);
      return value === null ? fallback : value;
    } catch (error) {
      this.lastError = error;
      this.emit("error", { operation: "get", key, error });
      return fallback;
    }
  }

  static async set(key, value) {
    const fullKey = this.key(key);

    try {
      const encoded = this.encode(value);
      const backend = this.getBackend();

      if (backend) {
        backend.setItem(fullKey, encoded);
      } else {
        this.memory.set(fullKey, encoded);
      }

      this.lastError = null;
      this.notifyChange("set", key, value);

      return true;
    } catch (error) {
      this.lastError = error;
      this.emit("error", { operation: "set", key, error });
      return false;
    }
  }

  static async remove(key) {
    const fullKey = this.key(key);

    try {
      const backend = this.getBackend();

      if (backend) {
        backend.removeItem(fullKey);
      }

      this.memory.delete(fullKey);

      this.lastError = null;
      this.notifyChange("remove", key, null);

      return true;
    } catch (error) {
      this.lastError = error;
      this.emit("error", { operation: "remove", key, error });
      return false;
    }
  }

  static async has(key) {
    const fullKey = this.key(key);

    try {
      const backend = this.getBackend();

      if (backend) {
        return backend.getItem(fullKey) !== null;
      }

      return this.memory.has(fullKey);
    } catch (error) {
      this.lastError = error;
      return false;
    }
  }

  static async getMany(keys, fallback = null) {
    if (!Array.isArray(keys)) {
      throw new TypeError("Keys must be an array");
    }

    const entries = await Promise.all(
      keys.map(async key => [key, await this.get(key, fallback)])
    );

    return Object.fromEntries(entries);
  }

  static async setMany(entries) {
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
      throw new TypeError("Entries must be an object");
    }

    const results = {};

    for (const [key, value] of Object.entries(entries)) {
      results[key] = await this.set(key, value);
    }

    return results;
  }

  static async update(key, updater, fallback = null) {
    if (typeof updater !== "function") {
      throw new TypeError("Updater must be a function");
    }

    const current = await this.get(key, fallback);
    const next = await updater(current);
    const saved = await this.set(key, next);

    return saved ? next : current;
  }

  static async increment(key, amount = 1, initialValue = 0) {
    if (!Number.isFinite(amount)) {
      throw new TypeError("Increment amount must be finite");
    }

    return this.update(
      key,
      current => {
        const value = Number(current ?? initialValue);

        if (!Number.isFinite(value)) {
          throw new TypeError(`Stored value for "${key}" is not numeric`);
        }

        return value + amount;
      },
      initialValue
    );
  }

  static async keys() {
    const prefix = this.storageKey;
    const results = new Set();

    try {
      const backend = this.getBackend();

      if (backend) {
        for (let index = 0; index < backend.length; index += 1) {
          const fullKey = backend.key(index);

          if (typeof fullKey === "string" && fullKey.startsWith(prefix)) {
            results.add(fullKey.slice(prefix.length));
          }
        }
      }

      for (const fullKey of this.memory.keys()) {
        if (fullKey.startsWith(prefix)) {
          results.add(fullKey.slice(prefix.length));
        }
      }

      return [...results];
    } catch (error) {
      this.lastError = error;
      this.emit("error", { operation: "keys", error });
      return [...results];
    }
  }

  static async entries() {
    const keys = await this.keys();
    const result = [];

    for (const key of keys) {
      result.push([key, await this.get(key)]);
    }

    return result;
  }

  static async clear(options = {}) {
    const { persistent = true, memory = true } = options;
    const prefix = this.storageKey;

    try {
      if (persistent) {
        const backend = this.getBackend();

        if (backend) {
          const keysToRemove = [];

          for (let index = 0; index < backend.length; index += 1) {
            const fullKey = backend.key(index);

            if (typeof fullKey === "string" && fullKey.startsWith(prefix)) {
              keysToRemove.push(fullKey);
            }
          }

          for (const fullKey of keysToRemove) {
            backend.removeItem(fullKey);
          }
        }
      }

      if (memory) {
        for (const fullKey of this.memory.keys()) {
          if (fullKey.startsWith(prefix)) {
            this.memory.delete(fullKey);
          }
        }
      }

      this.lastError = null;
      this.notifyChange("clear", "*", null);

      return true;
    } catch (error) {
      this.lastError = error;
      this.emit("error", { operation: "clear", error });
      return false;
    }
  }

  static async getJSON(key, fallback = null) {
    return this.get(key, fallback);
  }

  static async setJSON(key, value) {
    return this.set(key, value);
  }

  static async getOrSet(key, factory, options = {}) {
    if (typeof factory !== "function") {
      throw new TypeError("Factory must be a function");
    }

    const {
      fallback = null,
      ttl = 0
    } = options;

    const existing = await this.get(key, fallback);

    if (existing !== fallback) {
      if (
        existing &&
        typeof existing === "object" &&
        Number.isFinite(existing.__expiresAt)
      ) {
        if (existing.__expiresAt > Date.now()) {
          return existing.value;
        }

        await this.remove(key);
      } else {
        return existing;
      }
    }

    const value = await factory();

    if (ttl > 0) {
      await this.set(key, {
        value,
        __expiresAt: Date.now() + ttl
      });
    } else {
      await this.set(key, value);
    }

    return value;
  }

  static async pruneExpired() {
    const keys = await this.keys();
    let removed = 0;

    for (const key of keys) {
      const value = await this.get(key);

      if (
        value &&
        typeof value === "object" &&
        Number.isFinite(value.__expiresAt) &&
        value.__expiresAt <= Date.now()
      ) {
        if (await this.remove(key)) {
          removed += 1;
        }
      }
    }

    return removed;
  }

  static getLastError() {
    return this.lastError;
  }

  static getInfo() {
    return {
      namespace: this.namespace,
      prefix: this.prefix,
      version: this.version,
      initialized: this.initialized,
      persistent: Boolean(this.getBackend()),
      memoryEntries: this.memory.size,
      lastError: this.lastError
        ? String(this.lastError.message || this.lastError)
        : null
    };
  }

  static reset(options = {}) {
    const { clearMemory = true, clearListeners = false } = options;

    if (clearMemory) {
      this.memory.clear();
    }

    this.lastError = null;
    this.initialized = false;

    if (clearListeners) {
      this.listeners.clear();
      this.events.clear();
    }

    return this;
  }
}

if (typeof window !== "undefined") {
  window.ChainStorage = ChainStorage;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainStorage;
        }
