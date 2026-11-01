
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - VALIDATORS ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Validator lookup
- Validator listing
- Active and jailed validators
- Top validators
- Validator blocks
- Rewards and delegators
- Performance
- Search and statistics
- Summary, health and metrics

Compatibility:
- Preserves original indexer method names.
- Preserves original public method names.
- Does not assume a specific BXS address encoding.
- Cache contract: get(key), set(key, value).
====================================================
*/

const VERSION = "4.2.0";

const DEFAULTS = Object.freeze({
    MAX_LIMIT: 1000,
    DEFAULT_LIST_LIMIT: 100,
    DEFAULT_TOP_LIMIT: 50,
    DEFAULT_BLOCK_LIMIT: 50,
    DEFAULT_DELEGATOR_LIMIT: 100,
    MAX_ADDRESS_LENGTH: 256,
    MAX_SEARCH_LENGTH: 256
});

class ValidatorsExplorer {

    constructor(options = {}) {
        this.indexer = options.indexer || null;
        this.cache = options.cache || null;
        this.storage = options.storage || null;
        this.config = options.config || {};

        this.settings = {
            ...DEFAULTS,
            ...(this.config.VALIDATORS || {}),
            ...(options.settings || {})
        };

        this.started = false;
        this.destroyed = false;
        this.destroying = false;

        this.inflight = new Map();

        this.metrics = {
            lookups: 0,
            cacheHits: 0,
            cacheMisses: 0,
            cacheErrors: 0,
            indexerErrors: 0,
            listRequests: 0,
            searchRequests: 0,
            statisticsRequests: 0
        };

        this._validateSettings();
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _validateSettings() {
        for (const key of [
            "MAX_LIMIT",
            "DEFAULT_LIST_LIMIT",
            "DEFAULT_TOP_LIMIT",
            "DEFAULT_BLOCK_LIMIT",
            "DEFAULT_DELEGATOR_LIMIT",
            "MAX_ADDRESS_LENGTH",
            "MAX_SEARCH_LENGTH"
        ]) {
            const value = this.settings[key];

            if (
                !Number.isSafeInteger(value) ||
                value < 1
            ) {
                throw new TypeError(
                    `Invalid validator setting: ${key}`
                );
            }
        }

        if (
            this.settings.DEFAULT_LIST_LIMIT >
                this.settings.MAX_LIMIT ||
            this.settings.DEFAULT_TOP_LIMIT >
                this.settings.MAX_LIMIT ||
            this.settings.DEFAULT_BLOCK_LIMIT >
                this.settings.MAX_LIMIT ||
            this.settings.DEFAULT_DELEGATOR_LIMIT >
                this.settings.MAX_LIMIT
        ) {
            throw new RangeError(
                "Default validator limits cannot exceed MAX_LIMIT"
            );
        }
    }

    _assertAvailable() {
        if (this.destroyed || this.destroying) {
            throw new Error(
                "ValidatorsExplorer has been destroyed"
            );
        }
    }

    _requireIndexer(method) {
        this._assertAvailable();

        if (!this.indexer) {
            throw new Error(
                "Validator indexer is not configured"
            );
        }

        if (typeof this.indexer[method] !== "function") {
            throw new Error(
                `Indexer method "${method}" is not available`
            );
        }
    }

    _validateAddress(address) {
        if (
            typeof address !== "string" ||
            address.length === 0 ||
            address.length > this.settings.MAX_ADDRESS_LENGTH ||
            address.trim() !== address
        ) {
            throw new TypeError(
                "Invalid validator address"
            );
        }

        // Address encoding and checksum validation must
        // follow the actual BXS protocol specification.
        return address;
    }

    _validateKeyword(keyword) {
        if (
            typeof keyword !== "string" ||
            keyword.trim().length === 0 ||
            keyword.length > this.settings.MAX_SEARCH_LENGTH
        ) {
            throw new TypeError(
                "Invalid validator search keyword"
            );
        }

        return keyword.trim();
    }

    _validateLimit(limit, fallback) {
        const value = limit === undefined
            ? fallback
            : limit;

        if (
            !Number.isSafeInteger(value) ||
            value < 1 ||
            value > this.settings.MAX_LIMIT
        ) {
            throw new RangeError(
                `limit must be between 1 and ${this.settings.MAX_LIMIT}`
            );
        }

        return value;
    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    async start() {
        this._assertAvailable();

        if (this.started) {
            return true;
        }

        if (!this.indexer) {
            throw new Error(
                "Validator indexer is required"
            );
        }

        this.started = true;

        return true;
    }

    async stop() {
        if (this.destroyed) {
            return false;
        }

        this.started = false;

        return true;
    }

    version() {
        return VERSION;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async _cacheGet(key) {
        if (
            !this.cache ||
            typeof this.cache.get !== "function"
        ) {
            return null;
        }

        try {
            const value = await this.cache.get(key);

            if (value !== null && value !== undefined) {
                this.metrics.cacheHits++;
                return value;
            }

            this.metrics.cacheMisses++;

            return null;
        } catch (error) {
            this.metrics.cacheErrors++;

            return null;
        }
    }

    async _cacheSet(key, value) {
        if (
            !this.cache ||
            typeof this.cache.set !== "function"
        ) {
            return false;
        }

        try {
            await this.cache.set(key, value);
            return true;
        } catch (error) {
            this.metrics.cacheErrors++;
            return false;
        }
    }

    async _cacheDelete(key) {
        if (
            !this.cache ||
            typeof this.cache.delete !== "function"
        ) {
            return false;
        }

        try {
            await this.cache.delete(key);
            return true;
        } catch (error) {
            this.metrics.cacheErrors++;
            return false;
        }
    }

    /*
    ==========================================
    INDEXER EXECUTION
    ==========================================
    */

    async _call(method, ...args) {
        this._requireIndexer(method);

        try {
            return await this.indexer[method](...args);
        } catch (error) {
            this.metrics.indexerErrors++;

            throw error;
        }
    }

    async _list(method, limit, fallback) {
        const safeLimit = this._validateLimit(
            limit,
            fallback
        );

        this.metrics.listRequests++;

        const result = await this._call(
            method,
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async get(address, options = {}) {
        this._assertAvailable();

        this._validateAddress(address);

        this.metrics.lookups++;

        const cacheKey = `validator:${address}`;

        if (!options.skipCache) {
            const cached = await this._cacheGet(cacheKey);

            if (cached !== null) {
                return cached;
            }
        }

        if (this.inflight.has(cacheKey)) {
            return this.inflight.get(cacheKey);
        }

        const operation = (async () => {
            try {
                const validator = await this._call(
                    "validator",
                    address
                );

                if (
                    validator !== null &&
                    validator !== undefined &&
                    !options.skipCache
                ) {
                    await this._cacheSet(
                        cacheKey,
                        validator
                    );
                }

                return validator ?? null;
            } finally {
                this.inflight.delete(cacheKey);
            }
        })();

        this.inflight.set(cacheKey, operation);

        return operation;
    }

    async invalidate(address) {
        this._assertAvailable();

        this._validateAddress(address);

        return this._cacheDelete(
            `validator:${address}`
        );
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(address) {
        return (
            await this.get(address)
        ) !== null;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list(limit = 100) {
        return this._list(
            "validators",
            limit,
            this.settings.DEFAULT_LIST_LIMIT
        );
    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    async active(limit = 100) {
        return this._list(
            "activeValidators",
            limit,
            this.settings.DEFAULT_LIST_LIMIT
        );
    }

    /*
    ==========================================
    JAILED
    ==========================================
    */

    async jailed(limit = 100) {
        return this._list(
            "jailedValidators",
            limit,
            this.settings.DEFAULT_LIST_LIMIT
        );
    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    async top(limit = 50) {
        return this._list(
            "topValidators",
            limit,
            this.settings.DEFAULT_TOP_LIMIT
        );
    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    async blocks(address, limit = 50) {
        this._validateAddress(address);

        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_BLOCK_LIMIT
        );

        const result = await this._call(
            "validatorBlocks",
            address,
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async rewards(address) {
        this._validateAddress(address);

        const result = await this._call(
            "validatorRewards",
            address
        );

        return result ?? {};
    }

    /*
    ==========================================
    DELEGATORS
    ==========================================
    */

    async delegators(address, limit = 100) {
        this._validateAddress(address);

        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_DELEGATOR_LIMIT
        );

        const result = await this._call(
            "validatorDelegators",
            address,
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    async performance(address) {
        this._validateAddress(address);

        const result = await this._call(
            "validatorPerformance",
            address
        );

        return result ?? {};
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(keyword) {
        this._assertAvailable();

        const safeKeyword = this._validateKeyword(
            keyword
        );

        this.metrics.searchRequests++;

        const result = await this._call(
            "searchValidators",
            safeKeyword
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {
        this._assertAvailable();

        this.metrics.statisticsRequests++;

        const result = await this._call(
            "validatorStatistics"
        );

        return result ?? {
            validators: 0,
            active: 0,
            jailed: 0,
            totalStake: "0",
            votingPower: "0"
        };
    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary(address) {
        const validator = await this.get(address);

        if (!validator) {
            return null;
        }

        return {
            address: validator.address,
            name: validator.name,
            status: validator.status,
            stake: validator.stake,
            votingPower: validator.votingPower,
            rewards: validator.rewards,
            uptime: validator.uptime,
            producedBlocks: validator.producedBlocks,
            missedBlocks: validator.missedBlocks
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        this._assertAvailable();

        return {
            online: Boolean(this.indexer),
            healthy: Boolean(this.indexer),
            service: "validators-explorer",
            version: VERSION,
            started: this.started,
            inflight: this.inflight.size,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    metricsSnapshot() {
        return {
            ...this.metrics,
            inflight: this.inflight.size,
            started: this.started,
            destroyed: this.destroyed,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        if (this.destroying) {
            return false;
        }

        this.destroying = true;

        await this.stop();

        const active = Array.from(
            this.inflight.values()
        );

        if (active.length > 0) {
            await Promise.allSettled(active);
        }

        this.inflight.clear();

        this.destroyed = true;
        this.destroying = false;

        // Injected indexer, storage and cache are not
        // destroyed because they may be shared elsewhere.
        return true;
    }
}

ValidatorsExplorer.VERSION = VERSION;

module.exports = ValidatorsExplorer;
