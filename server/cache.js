import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

import { EventEmitter } from "events";

const DEFAULT_TTL_MS = 60 * 1000;
const DEFAULT_MAX_ENTRIES = 5000;
const CLEANUP_INTERVAL_MS = 30 * 1000;

class MemoryCache extends EventEmitter {
  constructor(options = {}) {
    super();

    this.defaultTtlMs = this.validateTtl(
      options.defaultTtlMs ?? DEFAULT_TTL_MS
    );

    this.maxEntries = this.validatePositiveInteger(
      options.maxEntries ?? DEFAULT_MAX_ENTRIES,
      "maxEntries"
    );

    this.store = new Map();

    const cleanupIntervalMs = options.cleanupIntervalMs ?? CLEANUP_INTERVAL_MS;
    if (!Number.isInteger(cleanupIntervalMs) || cleanupIntervalMs < 1000 || cleanupIntervalMs > 86400000) {
      throw new TypeError("cleanupIntervalMs must be an integer between 1000 and 86400000");
    }

    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      expirations: 0,
    };

    this.cleanupTimer = setInterval(() => {
      this.cleanupExpired();
    }, cleanupIntervalMs);

    this.cleanupTimer.unref?.();
  }

  validatePositiveInteger(value, name) {
    if (!Number.isInteger(value) || value < 1) {
      throw new TypeError(`${name} must be a positive integer`);
    }

    return value;
  }

  validateTtl(value) {
    if (value !== Infinity && (!Number.isFinite(value) || value < 0)) {
      throw new TypeError("TTL must be a non-negative number");
    }

    return value;
  }

  validateKey(key) {
    if (typeof key !== "string" || key.trim().length === 0) {
      throw new TypeError("Cache key must be a non-empty string");
    }

    return key;
  }

  isExpired(entry) {
    return entry.expiresAt !== null && entry.expiresAt <= Date.now();
  }

  removeExpiredEntry(key, entry) {
    if (!this.isExpired(entry)) {
      return false;
    }

    this.store.delete(key);
    this.stats.expirations++;

    this.emit("expired", { key });

    return true;
  }

  get(key) {
    this.validateKey(key);

    const entry = this.store.get(key);

    if (!entry) {
      this.stats.misses++;
      return undefined;
    }

    if (this.removeExpiredEntry(key, entry)) {
      this.stats.misses++;
      return undefined;
    }

    // Refresh insertion order to provide LRU-style eviction.
    this.store.delete(key);
    this.store.set(key, entry);

    this.stats.hits++;

    return entry.value;
  }

  has(key) {
    this.validateKey(key);

    const entry = this.store.get(key);

    if (!entry) {
      return false;
    }

    if (this.removeExpiredEntry(key, entry)) {
      return false;
    }

    return true;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    this.validateKey(key);
    this.validateTtl(ttlMs);

    if (ttlMs === 0) {
      this.delete(key);
      return this;
    }

    const expiresAt =
      ttlMs === Infinity ? null : Date.now() + ttlMs;

    if (this.store.has(key)) {
      this.store.delete(key);
    }

    this.store.set(key, {
      value,
      createdAt: Date.now(),
      expiresAt,
    });

    this.stats.sets++;

    this.evictOverflow();

    this.emit("set", { key, expiresAt });

    return this;
  }

  delete(key) {
    this.validateKey(key);

    const deleted = this.store.delete(key);

    if (deleted) {
      this.stats.deletes++;
      this.emit("delete", { key });
    }

    return deleted;
  }

  del(key) {
    return this.delete(key);
  }

  clear() {
    const previousSize = this.store.size;

    this.store.clear();

    this.emit("clear", { previousSize });

    return previousSize;
  }

  evictOverflow() {
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.store.delete(oldestKey);
      this.stats.evictions++;

      this.emit("evict", { key: oldestKey });
    }
  }

  cleanupExpired() {
    const now = Date.now();
    let removed = 0;

    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        this.store.delete(key);
        this.stats.expirations++;
        removed++;

        this.emit("expired", { key });
      }
    }

    return removed;
  }

  getOrSet(key, factory, ttlMs = this.defaultTtlMs) {
    this.validateKey(key);

    if (typeof factory !== "function") {
      throw new TypeError("factory must be a function");
    }

    const hasExisting = this.has(key);
    const existing = hasExisting ? this.get(key) : undefined;

    if (hasExisting) {
      return existing;
    }

    const value = factory();

    if (value && typeof value.then === "function") {
      return value.then((resolvedValue) => {
        this.set(key, resolvedValue, ttlMs);
        return resolvedValue;
      });
    }

    this.set(key, value, ttlMs);

    return value;
  }

  async getOrSetAsync(key, factory, ttlMs = this.defaultTtlMs) {
    this.validateKey(key);

    if (typeof factory !== "function") {
      throw new TypeError("factory must be a function");
    }

    const hasExisting = this.has(key);
    const existing = hasExisting ? this.get(key) : undefined;

    if (hasExisting) {
      return existing;
    }

    const value = await factory();

    this.set(key, value, ttlMs);

    return value;
  }

  keys() {
    this.cleanupExpired();
    return [...this.store.keys()];
  }

  size() {
    this.cleanupExpired();
    return this.store.size;
  }

  getStats() {
    const totalRequests = this.stats.hits + this.stats.misses;

    return {
      ...this.stats,
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hitRate:
        totalRequests === 0
          ? 0
          : Number((this.stats.hits / totalRequests).toFixed(4)),
    };
  }

  resetStats() {
    for (const key of Object.keys(this.stats)) {
      this.stats[key] = 0;
    }
  }

  close() {
    clearInterval(this.cleanupTimer);
    this.removeAllListeners();
  }
}

const cache = new MemoryCache();

module.exports = cache;
export const MemoryCache = MemoryCache;
export const createCache = (options) => new MemoryCache(options);

export default {
  MemoryCache: MemoryCache,
  createCache: (options) => new MemoryCache(options)
};
