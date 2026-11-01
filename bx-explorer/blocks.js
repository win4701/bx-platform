
"use strict";

/*
====================================================
BXS NETWORK
BLOCK EXPLORER ENGINE
Version: 4.2.0
====================================================

Features:
- Block lookup by height and hash
- Cache integration
- Latest blocks pagination
- Block transactions
- Confirmations
- Block range queries
- TPS analytics
- Statistics and health
- Backward-compatible API methods

====================================================
*/

const EventEmitter = require("events");

class BlocksExplorer extends EventEmitter {

    constructor(options = {}) {

        super();

        this.blockchain = options.blockchain || null;
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.versionNumber = "4.2.0";

        this.started = false;
        this.destroyed = false;

        this.cachePrefix =
            this.config.CACHE_PREFIX || "explorer:block:";

        this.cacheEnabled =
            this.config.CACHE_ENABLED !== false;

        this.cacheTTL =
            this._positiveInteger(
                this.config.CACHE_TTL,
                300000
            );

        this.defaultLimit =
            this._positiveInteger(
                this.config.DEFAULT_LIMIT ||
                this.config.PAGINATION?.DEFAULT_LIMIT,
                20
            );

        this.maxLimit =
            this._positiveInteger(
                this.config.MAX_LIMIT ||
                this.config.PAGINATION?.MAX_LIMIT,
                100
            );

        this.maxRange =
            this._positiveInteger(
                this.config.MAX_RANGE,
                500
            );

        this.maxOffset =
            this._positiveInteger(
                this.config.MAX_OFFSET ||
                this.config.PAGINATION?.MAX_OFFSET,
                100000
            );

        if (this.defaultLimit > this.maxLimit) {
            this.defaultLimit = this.maxLimit;
        }

        this.metrics = {
            requests: 0,
            cacheHits: 0,
            cacheMisses: 0,
            storageReads: 0,
            errors: 0,
            rangeQueries: 0
        };

        this.inflight = new Map();
    }

    /*
    ====================================================
    INTERNAL VALIDATION
    ====================================================
    */

    _assertActive() {

        if (this.destroyed) {
            throw new Error(
                "Blocks Explorer has been destroyed"
            );
        }
    }

    _positiveInteger(value, fallback) {

        const number = Number(value);

        if (
            !Number.isSafeInteger(number) ||
            number <= 0
        ) {
            return fallback;
        }

        return number;
    }

    _height(value) {

        const height = Number(value);

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new RangeError(
                "Invalid block height"
            );
        }

        return height;
    }

    _hash(value) {

        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.length > 256 ||
            /[\u0000-\u001F\u007F]/.test(value)
        ) {
            throw new TypeError(
                "Invalid block hash"
            );
        }

        return value.trim();
    }

    _pagination(limit, offset = 0) {

        const parsedLimit =
            limit === undefined
                ? this.defaultLimit
                : Number(limit);

        const parsedOffset =
            offset === undefined
                ? 0
                : Number(offset);

        if (
            !Number.isSafeInteger(parsedLimit) ||
            parsedLimit <= 0
        ) {
            throw new RangeError(
                "Invalid block limit"
            );
        }

        if (
            !Number.isSafeInteger(parsedOffset) ||
            parsedOffset < 0
        ) {
            throw new RangeError(
                "Invalid block offset"
            );
        }

        return {
            limit: Math.min(
                parsedLimit,
                this.maxLimit
            ),

            offset: Math.min(
                parsedOffset,
                this.maxOffset
            )
        };
    }

    _requireStorageMethod(names) {

        this._assertActive();

        if (!this.storage) {
            throw new Error(
                "Block storage is unavailable"
            );
        }

        for (const name of names) {

            if (typeof this.storage[name] === "function") {
                return this.storage[name].bind(this.storage);
            }
        }

        throw new Error(
            `Storage method unavailable: ${names.join(" or ")}`
        );
    }

    _recordError(error, operation) {

        this.metrics.errors++;

        this.emit("error:operation", {
            operation,
            message: error?.message || "Unknown error",
            timestamp: Date.now()
        });
    }

    /*
    ====================================================
    CACHE
    ====================================================
    */

    _cacheKey(type, value) {

        return `${this.cachePrefix}${type}:${value}`;
    }

    async _cacheGet(key) {

        if (
            !this.cacheEnabled ||
            !this.cache
        ) {
            return null;
        }

        if (typeof this.cache.get !== "function") {
            return null;
        }

        const value = await this.cache.get(key);

        if (
            value === null ||
            value === undefined
        ) {
            this.metrics.cacheMisses++;
            return null;
        }

        this.metrics.cacheHits++;

        return value;
    }

    async _cacheSet(key, value) {

        if (
            !this.cacheEnabled ||
            !this.cache ||
            typeof this.cache.set !== "function" ||
            value === null ||
            value === undefined
        ) {
            return false;
        }

        await this.cache.set(
            key,
            value,
            this.cacheTTL
        );

        return true;
    }

    async _cached(key, loader) {

        const cached = await this._cacheGet(key);

        if (cached !== null) {
            return cached;
        }

        if (this.inflight.has(key)) {
            return this.inflight.get(key);
        }

        const task = (async () => {

            try {

                const result = await loader();

                if (
                    result !== null &&
                    result !== undefined
                ) {
                    await this._cacheSet(
                        key,
                        result
                    );
                }

                return result;

            } finally {

                this.inflight.delete(key);
            }

        })();

        this.inflight.set(key, task);

        return task;
    }

    /*
    ====================================================
    LIFECYCLE
    ====================================================
    */

    async start() {

        this._assertActive();

        if (this.started) {
            return true;
        }

        if (!this.storage) {
            throw new Error(
                "Cannot start Blocks Explorer without storage"
            );
        }

        this.started = true;

        this.emit("started", {
            version: this.versionNumber,
            timestamp: Date.now()
        });

        return true;
    }

    async stop() {

        this._assertActive();

        this.started = false;

        this.emit("stopped", {
            timestamp: Date.now()
        });

        return true;
    }

    /*
    ====================================================
    BLOCK BY HEIGHT
    ====================================================
    */

    async getBlock(height) {

        this._assertActive();

        height = this._height(height);

        this.metrics.requests++;

        const key = this._cacheKey(
            "height",
            height
        );

        try {

            return await this._cached(
                key,
                async () => {

                    const getBlock =
                        this._requireStorageMethod([
                            "getBlock"
                        ]);

                    this.metrics.storageReads++;

                    const block = await getBlock(height);

                    if (
                        block &&
                        Number(block.height) !== height
                    ) {
                        throw new Error(
                            "Storage returned a block with an unexpected height"
                        );
                    }

                    return block || null;
                }
            );

        } catch (error) {

            this._recordError(
                error,
                "getBlock"
            );

            throw error;
        }
    }

    /*
    ====================================================
    COMPATIBILITY ALIAS
    ====================================================
    */

    async get(height) {

        return this.getBlock(height);
    }

    /*
    ====================================================
    BLOCK BY HASH
    ====================================================
    */

    async getBlockByHash(hash) {

        this._assertActive();

        hash = this._hash(hash);

        this.metrics.requests++;

        const key = this._cacheKey(
            "hash",
            hash
        );

        try {

            return await this._cached(
                key,
                async () => {

                    const getBlock =
                        this._requireStorageMethod([
                            "getBlockByHash"
                        ]);

                    this.metrics.storageReads++;

                    const block = await getBlock(hash);

                    if (
                        block &&
                        block.hash !== hash
                    ) {
                        throw new Error(
                            "Storage returned a block with an unexpected hash"
                        );
                    }

                    return block || null;
                }
            );

        } catch (error) {

            this._recordError(
                error,
                "getBlockByHash"
            );

            throw error;
        }
    }

    /*
    ====================================================
    LATEST BLOCKS
    ====================================================
    */

    async latestBlocks(limit = this.defaultLimit, offset = 0) {

        this._assertActive();

        const page = this._pagination(
            limit,
            offset
        );

        this.metrics.requests++;

        try {

            const latest =
                this._requireStorageMethod([
                    "latestBlocks"
                ]);

            this.metrics.storageReads++;

            const result = await latest(
                page.limit,
                page.offset
            );

            if (!Array.isArray(result)) {
                throw new TypeError(
                    "Storage latestBlocks must return an array"
                );
            }

            return result;

        } catch (error) {

            this._recordError(
                error,
                "latestBlocks"
            );

            throw error;
        }
    }

    /*
    ====================================================
    COMPATIBILITY ALIAS
    ====================================================
    */

    async latest(limit = this.defaultLimit, offset = 0) {

        return this.latestBlocks(
            limit,
            offset
        );
    }

    /*
    ====================================================
    BLOCK TRANSACTIONS
    ====================================================
    */

    async transactions(height) {

        this._assertActive();

        height = this._height(height);

        const block = await this.getBlock(height);

        if (!block) {
            return [];
        }

        if (!Array.isArray(block.transactions)) {
            return [];
        }

        return block.transactions;
    }

    /*
    ====================================================
    BLOCK EXISTS
    ====================================================
    */

    async exists(height) {

        const block = await this.getBlock(height);

        return block !== null &&
            block !== undefined;
    }

    /*
    ====================================================
    LATEST HEIGHT
    ====================================================
    */

    async latestHeight() {

        this._assertActive();

        try {

            const latest =
                this._requireStorageMethod([
                    "latestHeight"
                ]);

            this.metrics.storageReads++;

            const height = await latest();

            return this._height(height);

        } catch (error) {

            this._recordError(
                error,
                "latestHeight"
            );

            throw error;
        }
    }

    /*
    ====================================================
    BLOCK CONFIRMATIONS
    ====================================================
    */

    async confirmations(height) {

        this._assertActive();

        height = this._height(height);

        const latest = await this.latestHeight();

        return Math.max(
            0,
            latest - height
        );
    }

    /*
    ====================================================
    BLOCK SUMMARY
    ====================================================
    */

    async summary(height) {

        height = this._height(height);

        const block = await this.getBlock(height);

        if (!block) {
            return null;
        }

        return {

            height: block.height,

            hash: block.hash ?? null,

            validator: block.validator ?? null,

            transactions: Array.isArray(block.transactions)
                ? block.transactions.length
                : 0,

            timestamp: block.timestamp ?? null

        };
    }

    /*
    ====================================================
    BLOCK RANGE
    ====================================================
    */

    async range(from, to) {

        this._assertActive();

        from = this._height(from);
        to = this._height(to);

        if (to < from) {
            throw new RangeError(
                "Range end must be greater than or equal to start"
            );
        }

        const size = to - from + 1;

        if (size > this.maxRange) {
            throw new RangeError(
                `Block range exceeds maximum of ${this.maxRange}`
            );
        }

        this.metrics.rangeQueries++;

        const blocks = [];

        for (let height = from; height <= to; height++) {

            const block = await this.getBlock(height);

            if (block) {
                blocks.push(block);
            }
        }

        return blocks;
    }

    /*
    ====================================================
    SEARCH
    ====================================================
    */

    async search(query) {

        this._assertActive();

        if (
            typeof query !== "string" &&
            typeof query !== "number"
        ) {
            throw new TypeError(
                "Invalid block search query"
            );
        }

        const value = String(query).trim();

        if (!value || value.length > 256) {
            throw new RangeError(
                "Invalid block search query"
            );
        }

        if (/^\d+$/.test(value)) {

            const height = Number(value);

            if (!Number.isSafeInteger(height)) {
                throw new RangeError(
                    "Block height exceeds safe integer range"
                );
            }

            return this.getBlock(height);
        }

        return this.getBlockByHash(value);
    }

    /*
    ====================================================
    TPS
    ====================================================
    */

    async averageTPS(limit = 100) {

        this._assertActive();

        const page = this._pagination(limit);

        const latest = await this.latestBlocks(
            page.limit,
            0
        );

        if (latest.length < 2) {
            return 0;
        }

        let totalTransactions = 0;

        for (const block of latest) {

            if (
                Array.isArray(block.transactions)
            ) {
                totalTransactions += block.transactions.length;
            }
        }

        const first = latest[0];

        const last = latest[latest.length - 1];

        const firstTimestamp = Number(first.timestamp);

        const lastTimestamp = Number(last.timestamp);

        if (
            !Number.isFinite(firstTimestamp) ||
            !Number.isFinite(lastTimestamp)
        ) {
            return 0;
        }

        /*
         * Preserves the timestamp unit assumption
         * used by the original V3 implementation: milliseconds.
         *
         * Confirm the actual storage timestamp format before
         * changing this calculation.
         */

        const elapsedSeconds =
            (firstTimestamp - lastTimestamp) / 1000;

        if (
            !Number.isFinite(elapsedSeconds) ||
            elapsedSeconds <= 0
        ) {
            return 0;
        }

        return Number(
            (
                totalTransactions /
                elapsedSeconds
            ).toFixed(2)
        );
    }

    /*
    ====================================================
    BLOCK STATISTICS
    ====================================================
    */

    async statistics() {

        this._assertActive();

        const latestHeight = await this.latestHeight();

        const tps = await this.averageTPS();

        return {

            latestHeight,

            tps,

            requests: this.metrics.requests,

            storageReads: this.metrics.storageReads,

            cacheHits: this.metrics.cacheHits,

            cacheMisses: this.metrics.cacheMisses,

            errors: this.metrics.errors,

            rangeQueries: this.metrics.rangeQueries,

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    CACHE INVALIDATION
    ====================================================
    */

    async invalidateHeight(height) {

        this._assertActive();

        height = this._height(height);

        if (
            !this.cache ||
            typeof this.cache.delete !== "function"
        ) {
            return false;
        }

        await this.cache.delete(
            this._cacheKey("height", height)
        );

        return true;
    }

    async invalidateHash(hash) {

        this._assertActive();

        hash = this._hash(hash);

        if (
            !this.cache ||
            typeof this.cache.delete !== "function"
        ) {
            return false;
        }

        await this.cache.delete(
            this._cacheKey("hash", hash)
        );

        return true;
    }

    /*
    ====================================================
    HEALTH
    ====================================================
    */

    async health() {

        this._assertActive();

        try {

            const latestHeight = await this.latestHeight();

            return {

                online: true,

                healthy: true,

                service: "blocks-explorer",

                version: this.versionNumber,

                started: this.started,

                latestHeight,

                storageAvailable: Boolean(this.storage),

                cacheAvailable: Boolean(
                    this.cacheEnabled &&
                    this.cache
                ),

                timestamp: Date.now()

            };

        } catch (error) {

            return {

                online: false,

                healthy: false,

                service: "blocks-explorer",

                version: this.versionNumber,

                started: this.started,

                error: error.message,

                timestamp: Date.now()

            };
        }
    }

    /*
    ====================================================
    VERSION
    ====================================================
    */

    version() {

        return {

            name: "BXS Block Explorer",

            version: this.versionNumber

        };
    }

    /*
    ====================================================
    DESTROY
    ====================================================
    */

    async destroy() {

        if (this.destroyed) {
            return true;
        }

        this.started = false;
        this.destroyed = true;

        /*
         * Do not destroy shared storage or cache instances.
         * They may be used by other Explorer modules.
         */

        this.removeAllListeners();

        this.blockchain = null;
        this.storage = null;
        this.cache = null;
        this.config = null;

        return true;
    }

}

module.exports = BlocksExplorer;
