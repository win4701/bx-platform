
"use strict";

/*
====================================================
BXS NETWORK
CACHE ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class CacheEngineError extends Error {
    constructor(message, code = "CACHE_ERROR") {
        super(message);
        this.name = "CacheEngineError";
        this.code = code;
    }
}

class CacheEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.config = options.config || {};
        this.storage = options.storage || null;

        this.namespace = options.namespace || "bxs";

        this.maxEntries = Number(
            options.maxEntries ?? 100000
        );

        this.defaultTTL = Number(
            options.defaultTTL ?? 300000
        );

        this.cleanupInterval = Number(
            options.cleanupInterval ?? 60000
        );

        if (
            !Number.isSafeInteger(this.maxEntries) ||
            this.maxEntries < 1
        ) {
            throw new CacheEngineError(
                "maxEntries must be a positive safe integer",
                "INVALID_MAX_ENTRIES"
            );
        }

        this.validateTTL(this.defaultTTL);

        if (
            !Number.isFinite(this.cleanupInterval) ||
            this.cleanupInterval < 0
        ) {
            throw new CacheEngineError(
                "Invalid cleanupInterval",
                "INVALID_CLEANUP_INTERVAL"
            );
        }

        if (
            typeof this.namespace !== "string" ||
            !this.namespace.trim()
        ) {
            throw new CacheEngineError(
                "Invalid cache namespace",
                "INVALID_NAMESPACE"
            );
        }

        this.cache = new Map();

        this.metrics = {
            hits: 0,
            misses: 0,
            writes: 0,
            deletes: 0,
            evictions: 0,
            expirations: 0,
            errors: 0,
            startedAt: Date.now()
        };

        this.cleaner = null;
        this.destroyed = false;
    }

    /*
    ==========================================
    GUARDS
    ==========================================
    */

    assertActive() {
        if (this.destroyed) {
            throw new CacheEngineError(
                "CacheEngine has been destroyed",
                "CACHE_DESTROYED"
            );
        }
    }

    validateTTL(ttl) {
        const value = Number(ttl);

        if (
            !Number.isFinite(value) ||
            value < 0
        ) {
            throw new CacheEngineError(
                "TTL must be a non-negative number",
                "INVALID_TTL"
            );
        }

        return value;
    }

    clone(value) {
        if (value === undefined) {
            return undefined;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        try {
            return JSON.parse(JSON.stringify(value));
        } catch {
            throw new CacheEngineError(
                "Value cannot be cloned",
                "UNCLONEABLE_VALUE"
            );
        }
    }

    /*
    ==========================================
    START
    ==========================================
    */

    start() {
        this.assertActive();

        if (this.cleaner) {
            return true;
        }

        if (this.cleanupInterval === 0) {
            return false;
        }

        this.cleaner = setInterval(() => {
            try {
                this.cleanup();
            } catch (error) {
                this.metrics.errors++;

                this.emit(
                    "cache.error",
                    error
                );
            }
        }, this.cleanupInterval);

        if (typeof this.cleaner.unref === "function") {
            this.cleaner.unref();
        }

        this.emit("cache.started");

        return true;
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    stop() {
        if (this.cleaner) {
            clearInterval(this.cleaner);
            this.cleaner = null;
        }

        if (!this.destroyed) {
            this.emit("cache.stopped");
        }

        return true;
    }

    /*
    ==========================================
    KEY
    ==========================================
    */

    key(key) {
        this.assertActive();

        if (
            typeof key !== "string" ||
            !key.trim()
        ) {
            throw new CacheEngineError(
                "Cache key must be a non-empty string",
                "INVALID_KEY"
            );
        }

        return `${this.namespace}:${key}`;
    }

    /*
    ==========================================
    RECORD
    ==========================================
    */

    createRecord(id, value, ttl) {
        const now = Date.now();

        return {
            key: id,
            value: this.clone(value),
            ttl,
            createdAt: now,
            expiresAt: ttl > 0 ? now + ttl : 0,
            hits: 0,
            checksum: this.hash(value)
        };
    }

    isExpired(record, now = Date.now()) {
        return Boolean(
            record &&
            record.expiresAt > 0 &&
            now >= record.expiresAt
        );
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(record) {
        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.set !== "function") {
            throw new CacheEngineError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            record.key,
            this.clone(record)
        );

        return true;
    }

    async removeStored(id) {
        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.delete !== "function") {
            throw new CacheEngineError(
                "Storage adapter must implement delete()",
                "STORAGE_DELETE_UNSUPPORTED"
            );
        }

        await this.storage.delete(id);

        return true;
    }

    /*
    ==========================================
    SET
    ==========================================
    */

    async set(key, value, ttl = this.defaultTTL) {
        this.assertActive();

        const id = this.key(key);
        const expiration = this.validateTTL(ttl);

        if (value === undefined) {
            throw new CacheEngineError(
                "Undefined values cannot be cached",
                "INVALID_CACHE_VALUE"
            );
        }

        const record = this.createRecord(
            id,
            value,
            expiration
        );

        try {
            /*
             * Persist first. Do not commit to memory
             * when storage fails.
             */
            await this.persist(record);

            this.assertActive();

            const isNew = !this.cache.has(id);

            if (
                isNew &&
                this.cache.size >= this.maxEntries
            ) {
                this.evict();
            }

            this.cache.delete(id);
            this.cache.set(id, record);

            this.metrics.writes++;

            this.emit("cache.set", id);

            return true;

        } catch (error) {
            this.metrics.errors++;
            throw error;
        }
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(key) {
        this.assertActive();

        const id = this.key(key);

        try {
            let record = this.cache.get(id);

            if (!record && this.storage) {
                if (typeof this.storage.get !== "function") {
                    throw new CacheEngineError(
                        "Storage adapter must implement get()",
                        "INVALID_STORAGE_ADAPTER"
                    );
                }

                record = await this.storage.get(id);

                this.assertActive();

                if (record) {
                    if (
                        typeof record !== "object" ||
                        record.key !== id
                    ) {
                        throw new CacheEngineError(
                            "Invalid stored cache record",
                            "INVALID_STORED_RECORD"
                        );
                    }

                    record = this.clone(record);
                }
            }

            if (!record) {
                this.metrics.misses++;
                return null;
            }

            if (this.isExpired(record)) {
                this.cache.delete(id);

                this.metrics.expirations++;

                if (this.storage) {
                    await this.removeStored(id);
                }

                this.metrics.misses++;

                this.emit("cache.expired", id);

                return null;
            }

            if (!this.cache.has(id)) {
                this.cache.set(id, record);
            } else {
                /*
                 * Refresh LRU position.
                 */
                this.cache.delete(id);
                this.cache.set(id, record);
            }

            record.hits++;

            this.metrics.hits++;

            return this.clone(record.value);

        } catch (error) {
            this.metrics.errors++;
            throw error;
        }
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(key) {
        this.assertActive();

        const id = this.key(key);
        const record = this.cache.get(id);

        if (!record) {
            return false;
        }

        if (this.isExpired(record)) {
            this.cache.delete(id);
            this.metrics.expirations++;

            this.emit("cache.expired", id);

            return false;
        }

        return true;
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(key) {
        this.assertActive();

        const id = this.key(key);

        try {
            await this.removeStored(id);

            this.assertActive();

            this.cache.delete(id);

            this.metrics.deletes++;

            this.emit("cache.delete", id);

            return true;

        } catch (error) {
            this.metrics.errors++;
            throw error;
        }
    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {
        this.assertActive();

        /*
         * The original storage interface does not
         * establish a clear() contract.
         * This clears the in-memory cache only.
         */
        this.cache.clear();

        this.emit("cache.cleared");

        return true;
    }

    /*
    ==========================================
    TOUCH
    ==========================================
    */

    touch(key, ttl = this.defaultTTL) {
        this.assertActive();

        const id = this.key(key);
        const expiration = this.validateTTL(ttl);

        const record = this.cache.get(id);

        if (!record || this.isExpired(record)) {
            if (record) {
                this.cache.delete(id);
                this.metrics.expirations++;
            }

            return false;
        }

        record.ttl = expiration;

        record.expiresAt = expiration > 0
            ? Date.now() + expiration
            : 0;

        return true;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(value) {
        return crypto
            .createHash("sha256")
            .update(JSON.stringify(value))
            .digest("hex");
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(key) {
        this.assertActive();

        const id = this.key(key);
        const record = this.cache.get(id);

        if (!record || this.isExpired(record)) {
            return false;
        }

        return (
            typeof record.checksum === "string" &&
            record.checksum === this.hash(record.value)
        );
    }

    /*
    ==========================================
    EVICT
    ==========================================
    */

    evict() {
        this.assertActive();

        if (this.cache.size === 0) {
            return false;
        }

        let oldestKey = null;

        /*
         * Map insertion order is used as LRU order.
         */
        for (const key of this.cache.keys()) {
            oldestKey = key;
            break;
        }

        if (oldestKey === null) {
            return false;
        }

        this.cache.delete(oldestKey);

        this.metrics.evictions++;

        this.emit(
            "cache.evicted",
            oldestKey
        );

        return true;
    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    cleanup() {
        this.assertActive();

        const now = Date.now();
        let removed = 0;

        for (const [id, record] of this.cache.entries()) {
            if (this.isExpired(record, now)) {
                this.cache.delete(id);

                this.metrics.expirations++;

                removed++;
            }
        }

        if (removed > 0) {
            this.emit(
                "cache.cleanup",
                removed
            );
        }

        return removed;
    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {
        this.assertActive();

        this.cleanup();

        return Array.from(this.cache.keys());
    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    size() {
        this.assertActive();

        this.cleanup();

        return this.cache.size;
    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memoryUsage() {
        this.assertActive();

        try {
            return Buffer.byteLength(
                JSON.stringify(
                    Array.from(this.cache.values())
                )
            );
        } catch {
            return 0;
        }
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this.assertActive();

        this.cleanup();

        const requests =
            this.metrics.hits +
            this.metrics.misses;

        return {
            entries: this.cache.size,
            maxEntries: this.maxEntries,
            hits: this.metrics.hits,
            misses: this.metrics.misses,

            hitRate: requests === 0
                ? 0
                : Number(
                    (
                        this.metrics.hits *
                        100 /
                        requests
                    ).toFixed(2)
                ),

            writes: this.metrics.writes,
            deletes: this.metrics.deletes,
            evictions: this.metrics.evictions,
            expirations: this.metrics.expirations,
            errors: this.metrics.errors,
            memory: this.memoryUsage(),
            uptime: Date.now() - this.metrics.startedAt
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: !this.destroyed,
            running: Boolean(this.cleaner),
            namespace: this.namespace,
            entries: this.cache.size,
            maxEntries: this.maxEntries,
            memory: this.memoryUsage(),
            hits: this.metrics.hits,
            misses: this.metrics.misses,
            errors: this.metrics.errors,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.destroyed) {
            return true;
        }

        this.stop();

        this.cache.clear();

        this.destroyed = true;

        this.emit("cache.destroyed");

        this.removeAllListeners();

        return true;
    }
}

module.exports = CacheEngine;
module.exports.CacheEngineError = CacheEngineError;
