"use strict";

/*
====================================================
BXS NETWORK
SDK CACHE
Version: 4.2.0
====================================================
*/

class Cache {
    constructor(options = {}) {
        this.storage = new Map();
        this.enabled = options.cache?.enabled !== false;
        this.defaultTTL = Number.isFinite(options.cache?.ttl)
            ? Math.max(0, options.cache.ttl) : 300;
    }

    set(key, value, ttl = this.defaultTTL) {
        if (typeof key !== "string" || !key) {
            throw new TypeError("Cache key must be a non-empty string.");
        }
        if (!this.enabled) return value;
        const duration = Number.isFinite(ttl) ? Math.max(0, ttl) : this.defaultTTL;
        this.storage.set(key, {
            value,
            expiresAt: duration > 0 ? Date.now() + duration * 1000 : null
        });
        return value;
    }

    get(key) {
        if (!this.enabled) return undefined;
        const entry = this.storage.get(key);
        if (!entry) return undefined;
        if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
            this.storage.delete(key);
            return undefined;
        }
        return entry.value;
    }

    has(key) {
        return this.get(key) !== undefined;
    }

    delete(key) { return this.storage.delete(key); }
    clear() { this.storage.clear(); return true; }

    keys() {
        for (const key of this.storage.keys()) this.get(key);
        return [...this.storage.keys()];
    }

    values() { return this.keys().map(key => this.get(key)); }
    size() { return this.keys().length; }

    health() {
        return {
            module: "cache",
            version: "4.2.0",
            enabled: this.enabled,
            entries: this.size(),
            defaultTTL: this.defaultTTL,
            healthy: true
        };
    }
}

module.exports = Cache;
