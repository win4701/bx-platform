"use strict";

/*
====================================================
BXS NETWORK
CACHE ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class CacheEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.config =
            options.config || {};

        this.storage =
            options.storage || null;

        this.namespace =
            options.namespace || "bxs";

        this.maxEntries =
            options.maxEntries || 100000;

        this.defaultTTL =
            options.defaultTTL || 300000;

        this.cleanupInterval =
            options.cleanupInterval || 60000;

        this.cache =
            new Map();

        this.metrics = {

            hits: 0,

            misses: 0,

            writes: 0,

            deletes: 0,

            evictions: 0,

            expirations: 0,

            startedAt: Date.now()

        };

        this.cleaner = null;

    }

    /*
    ==========================================
    START
    ==========================================
    */

    start() {

        if (this.cleaner) {

            return true;

        }

        this.cleaner = setInterval(() => {

            this.cleanup();

        }, this.cleanupInterval);

        this.emit(
            "cache.started"
        );

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    stop() {

        if (this.cleaner) {

            clearInterval(
                this.cleaner
            );

            this.cleaner = null;

        }

        this.emit(
            "cache.stopped"
        );

        return true;

    }

    /*
    ==========================================
    KEY
    ==========================================
    */

    key(key) {

        return `${this.namespace}:${key}`;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    async set(

        key,

        value,

        ttl = this.defaultTTL

    ) {

        if (

            this.cache.size >=
            this.maxEntries

        ) {

            this.evict();

        }

        const record = {

            key:
                this.key(key),

            value,

            ttl,

            createdAt:
                Date.now(),

            expiresAt:

                ttl > 0

                    ? Date.now() + ttl

                    : 0,

            hits: 0,

            checksum:

                this.hash(
                    value
                )

        };

        this.cache.set(

            record.key,

            record

        );

        this.metrics.writes++;

        if (this.storage) {

            await this.storage.set(

                record.key,

                record

            );

        }

        this.emit(
            "cache.set",
            record.key
        );

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(
        key
    ) {

        const id =
            this.key(key);

        let record =
            this.cache.get(id);

        if (

            !record &&
            this.storage

        ) {

            record =

                await this.storage.get(
                    id
                );

            if (record) {

                this.cache.set(
                    id,
                    record
                );

            }

        }

        if (!record) {

            this.metrics.misses++;

            return null;

        }

        if (

            record.expiresAt &&
            Date.now() >
            record.expiresAt

        ) {

            this.cache.delete(id);

            this.metrics.expirations++;

            return null;

        }

        record.hits++;

        this.metrics.hits++;

        return record.value;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        key
    ) {

        return this.cache.has(
            this.key(key)
        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(
        key
    ) {

        const id =
            this.key(key);

        this.metrics.deletes++;

        this.cache.delete(id);

        if (this.storage) {

            await this.storage.delete(
                id
            );

        }

        return true;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        this.cache.clear();

        this.emit(
            "cache.cleared"
        );

        return true;

    }

    /*
    ==========================================
    TOUCH
    ==========================================
    */

    touch(

        key,

        ttl = this.defaultTTL

    ) {

        const record =

            this.cache.get(
                this.key(key)
            );

        if (!record) {

            return false;

        }

        record.expiresAt =
            Date.now() + ttl;

        return true;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(
        value
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                JSON.stringify(
                    value
                )

            )

            .digest(
                "hex"
            );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(
        key
    ) {

        const record =

            this.cache.get(
                this.key(key)
            );

        if (!record) {

            return false;

        }

        return (

            record.checksum ===

            this.hash(
                record.value
            )

        );

    }

    /*
    ==========================================
    EVICT
    ==========================================
    */

    evict() {

        let oldest = null;

        for (

            const item

            of

            this.cache.values()

        ) {

            if (

                !oldest ||

                item.createdAt <
                oldest.createdAt

            ) {

                oldest = item;

            }

        }

        if (oldest) {

            this.cache.delete(
                oldest.key
            );

            this.metrics.evictions++;

        }

    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    cleanup() {

        const now =
            Date.now();

        for (

            const [

                key,

                value

            ]

            of

            this.cache.entries()

        ) {

            if (

                value.expiresAt &&
                now >
                value.expiresAt

            ) {

                this.cache.delete(
                    key
                );

                this.metrics.expirations++;

            }

        }

    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        return Array.from(

            this.cache.keys()

        );

    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    size() {

        return this.cache.size;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memoryUsage() {

        return Buffer.byteLength(

            JSON.stringify(

                Array.from(

                    this.cache.values()

                )

            )

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        const requests =

            this.metrics.hits +
            this.metrics.misses;

        return {

            entries:
                this.cache.size,

            maxEntries:
                this.maxEntries,

            hits:
                this.metrics.hits,

            misses:
                this.metrics.misses,

            hitRate:

                requests === 0

                    ? 0

                    : Number(

                        (

                            this.metrics.hits *

                            100 /

                            requests

                        ).toFixed(2)

                    ),

            writes:
                this.metrics.writes,

            deletes:
                this.metrics.deletes,

            evictions:
                this.metrics.evictions,

            expirations:
                this.metrics.expirations,

            memory:
                this.memoryUsage()

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            namespace:
                this.namespace,

            entries:
                this.cache.size,

            memory:
                this.memoryUsage(),

            hits:
                this.metrics.hits,

            misses:
                this.metrics.misses,

            timestamp:
                Date.now()

        };

    }

}

module.exports = CacheEngine;
