"use strict";

/*
====================================================
BXS NETWORK
EXPLORER CACHE ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class ExplorerCache extends EventEmitter {

    constructor(options = {}) {

        super();

        this.cache = new Map();

        this.ttl =
            options.ttl ||

            300000;

        this.maxEntries =
            options.maxEntries ||

            100000;

        this.started =
            Date.now();

    }

    /*
    ==========================================
    INTERNAL
    ==========================================
    */

    createRecord(
        value,
        ttl
    ) {

        return {

            value,

            expiresAt:

                Date.now() +

                (ttl || this.ttl),

            createdAt:
                Date.now()

        };

    }

    expired(
        record
    ) {

        return (

            Date.now() >

            record.expiresAt

        );

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    async set(
        key,
        value,
        ttl = null
    ) {

        if (

            this.cache.size >=
            this.maxEntries

        ) {

            this.evictOldest();
        }

        this.cache.set(

            key,

            this.createRecord(
                value,
                ttl
            )

        );

        this.emit(
            "cache.set",
            key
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

        const record =

            this.cache.get(
                key
            );

        if (!record) {

            return null;
        }

        if (

            this.expired(
                record
            )

        ) {

            this.cache.delete(
                key
            );

            return null;
        }

        return record.value;
    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    async has(
        key
    ) {

        const value =

            await this.get(
                key
            );

        return value !== null;
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(
        key
    ) {

        return this.cache.delete(
            key
        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        this.cache.clear();

        return true;
    }

    /*
    ==========================================
    BLOCK CACHE
    ==========================================
    */

    async setBlock(
        height,
        block
    ) {

        return this.set(

            `block:${height}`,

            block

        );

    }

    async getBlock(
        height
    ) {

        return this.get(
            `block:${height}`
        );

    }

    /*
    ==========================================
    TRANSACTION CACHE
    ==========================================
    */

    async setTransaction(
        hash,
        tx
    ) {

        return this.set(

            `tx:${hash}`,

            tx

        );

    }

    async getTransaction(
        hash
    ) {

        return this.get(
            `tx:${hash}`
        );

    }

    /*
    ==========================================
    WALLET CACHE
    ==========================================
    */

    async setWallet(
        address,
        wallet
    ) {

        return this.set(

            `wallet:${address}`,

            wallet

        );

    }

    async getWallet(
        address
    ) {

        return this.get(

            `wallet:${address}`

        );

    }

    /*
    ==========================================
    VALIDATOR CACHE
    ==========================================
    */

    async setValidator(
        address,
        validator
    ) {

        return this.set(

            `validator:${address}`,

            validator

        );

    }

    async getValidator(
        address
    ) {

        return this.get(

            `validator:${address}`

        );

    }

    /*
    ==========================================
    SEARCH CACHE
    ==========================================
    */

    async setSearch(
        query,
        result
    ) {

        return this.set(

            `search:${query}`,

            result,

            60000

        );

    }

    async getSearch(
        query
    ) {

        return this.get(

            `search:${query}`

        );

    }

    /*
    ==========================================
    STATS CACHE
    ==========================================
    */

    async setStats(
        stats
    ) {

        return this.set(

            "stats",

            stats,

            10000

        );

    }

    async getStats() {

        return this.get(
            "stats"
        );

    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    cleanup() {

        let removed = 0;

        for (

            const [key, record]

            of this.cache

        ) {

            if (

                this.expired(
                    record
                )

            ) {

                this.cache.delete(
                    key
                );

                removed++;
            }
        }

        return removed;
    }

    /*
    ==========================================
    EVICTION
    ==========================================
    */

    evictOldest() {

        const firstKey =

            this.cache.keys()
                .next().value;

        if (firstKey) {

            this.cache.delete(
                firstKey
            );
        }
    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memoryUsage() {

        return {

            entries:
                this.cache.size,

            uptime:

                Date.now() -
                this.started

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            entries:
                this.cache.size,

            ttl:
                this.ttl,

            maxEntries:
                this.maxEntries,

            uptime:

                Date.now() -
                this.started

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

            entries:
                this.cache.size,

            uptime:

                Date.now() -
                this.started,

            timestamp:
                Date.now()

        };

    }

}

module.exports = ExplorerCache;
