
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - SEARCH ENGINE
Version: 4.2.0
====================================================

Features:
- Multi-type indexed search
- Block / Transaction / Wallet lookup
- Validator / Token / Proposal lookup
- Parallel search execution
- Partial failure reporting
- Cache integration
- Input validation
- Search suggestions
- Search classification
- Metrics and health monitoring
- Backward-compatible result structure

====================================================
*/

const EventEmitter = require("events");

class SearchEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.indexer = options.indexer || null;

        this.cache = options.cache || null;

        this.config = options.config || {};

        this.versionNumber = "4.2.0";

        this.started = false;

        this.destroyed = false;

        this.cacheEnabled =
            this.config.SEARCH?.CACHE_RESULTS !== false &&
            this.config.CACHE?.ENABLED !== false;

        this.cacheTTL = Number.isSafeInteger(
            this.config.SEARCH?.CACHE_TTL
        )
            ? this.config.SEARCH.CACHE_TTL
            : 300000;

        this.maxResults =
            this.config.SEARCH?.MAX_RESULTS || 100;

        this.minQueryLength =
            this.config.SEARCH?.MIN_QUERY_LENGTH || 1;

        this.maxQueryLength =
            this.config.SEARCH?.MAX_QUERY_LENGTH ||
            this.config.SECURITY?.MAX_QUERY_LENGTH ||
            512;

        this.cachePrefix =
            this.config.CACHE?.KEY_PREFIX ||
            "bxs:explorer:";

        this.cacheNamespace =
            `${this.cachePrefix}search:`;

        this.inflight = new Map();

        this.metrics = {

            searches: 0,

            successfulSearches: 0,

            failedSearches: 0,

            partialSearches: 0,

            cacheHits: 0,

            cacheMisses: 0,

            suggestions: 0,

            indexerCalls: 0

        };

        this.searchTypes = [

            "block",

            "transaction",

            "wallet",

            "validator",

            "token",

            "proposal"

        ];

    }

    /*
    ====================================================
    LIFECYCLE
    ====================================================
    */

    _assertActive() {

        if (this.destroyed) {

            throw new Error(
                "Search Engine has been destroyed"
            );
        }
    }

    async start() {

        this._assertActive();

        if (this.started) {

            return true;
        }

        if (!this.indexer) {

            throw new Error(
                "Search Engine requires an indexer"
            );
        }

        this.started = true;

        this.emit("search.started", {

            version: this.versionNumber,

            timestamp: Date.now()

        });

        return true;
    }

    async stop() {

        this._assertActive();

        this.started = false;

        this.emit("search.stopped", {

            timestamp: Date.now()

        });

        return true;
    }

    /*
    ====================================================
    QUERY VALIDATION
    ====================================================
    */

    _validateQuery(query) {

        if (
            typeof query !== "string" &&
            typeof query !== "number"
        ) {

            throw new TypeError(
                "Search query must be a string or number"
            );
        }

        const keyword = String(query).trim();

        if (
            keyword.length < this.minQueryLength ||
            keyword.length > this.maxQueryLength
        ) {

            throw new RangeError(
                "Search query length is outside the allowed range"
            );
        }

        if (/[\u0000-\u001F\u007F]/.test(keyword)) {

            throw new TypeError(
                "Search query contains invalid control characters"
            );
        }

        return keyword;
    }

    /*
    ====================================================
    INDEXER METHOD RESOLUTION
    ====================================================
    */

    _getIndexerMethod(methodName) {

        this._assertActive();

        if (!this.indexer) {

            throw new Error(
                "Search indexer is unavailable"
            );
        }

        const method = this.indexer[methodName];

        if (typeof method !== "function") {

            throw new Error(
                `Indexer method is unavailable: ${methodName}`
            );
        }

        return method.bind(this.indexer);
    }

    /*
    ====================================================
    CACHE
    ====================================================
    */

    _cacheKey(query) {

        return this.cacheNamespace +
            encodeURIComponent(query);
    }

    async _cacheGet(key) {

        if (
            !this.cacheEnabled ||
            !this.cache ||
            typeof this.cache.get !== "function"
        ) {

            return {
                hit: false,
                value: null
            };
        }

        try {

            const value = await this.cache.get(key);

            if (
                value === null ||
                value === undefined
            ) {

                this.metrics.cacheMisses++;

                return {
                    hit: false,
                    value: null
                };
            }

            this.metrics.cacheHits++;

            return {
                hit: true,
                value
            };

        } catch (error) {

            this.emit("cache:error", {

                operation: "get",

                message: error.message,

                timestamp: Date.now()

            });

            return {
                hit: false,
                value: null
            };
        }
    }

    async _cacheSet(key, value) {

        if (
            !this.cacheEnabled ||
            !this.cache ||
            typeof this.cache.set !== "function"
        ) {

            return false;
        }

        try {

            await this.cache.set(
                key,
                value,
                this.cacheTTL
            );

            return true;

        } catch (error) {

            this.emit("cache:error", {

                operation: "set",

                message: error.message,

                timestamp: Date.now()

            });

            return false;
        }
    }

    /*
    ====================================================
    SINGLE INDEXER SEARCH
    ====================================================
    */

    async _searchType(type, query) {

        this._assertActive();

        const methodNames = {

            block: "searchBlock",

            transaction: "searchTransaction",

            wallet: "searchWallet",

            validator: "searchValidator",

            token: "searchToken",

            proposal: "searchProposal"

        };

        const methodName = methodNames[type];

        if (!methodName) {

            throw new Error(
                `Unsupported search type: ${type}`
            );
        }

        const method = this._getIndexerMethod(
            methodName
        );

        this.metrics.indexerCalls++;

        return await method(query);
    }

    /*
    ====================================================
    MULTI-TYPE SEARCH
    ====================================================
    */

    async search(query) {

        this._assertActive();

        const keyword = this._validateQuery(query);

        this.metrics.searches++;

        const key = this._cacheKey(keyword);

        /*
         * Cache lookup
         */

        const cached = await this._cacheGet(key);

        if (cached.hit) {

            return cached.value;
        }

        /*
         * Prevent duplicate concurrent searches
         */

        if (this.inflight.has(key)) {

            return this.inflight.get(key);
        }

        const task = this._executeSearch(keyword, key);

        this.inflight.set(key, task);

        try {

            return await task;

        } finally {

            this.inflight.delete(key);
        }
    }

    async _executeSearch(keyword, cacheKey) {

        const results = await Promise.allSettled([

            this.block(keyword),

            this.transaction(keyword),

            this.wallet(keyword),

            this.validator(keyword),

            this.token(keyword),

            this.proposal(keyword)

        ]);

        const names = this.searchTypes;

        const output = {

            block: null,

            transaction: null,

            wallet: null,

            validator: null,

            token: null,

            proposal: null

        };

        const errors = [];

        results.forEach((result, index) => {

            const name = names[index];

            if (result.status === "fulfilled") {

                output[name] = result.value;

            } else {

                errors.push({

                    type: name,

                    message:
                        result.reason?.message ||
                        "Unknown search error"

                });
            }

        });

        const successfulTypes =
            names.length - errors.length;

        const result = {

            ...output,

            partial: errors.length > 0,

            errors,

            query: keyword,

            generatedAt: Date.now()

        };

        if (errors.length === names.length) {

            this.metrics.failedSearches++;

            this.emit("search:failed", {

                query: keyword,

                errors,

                timestamp: Date.now()

            });

            const error = new Error(
                "All search operations failed"
            );

            error.code = "SEARCH_ALL_FAILED";

            error.details = errors;

            throw error;
        }

        if (errors.length > 0) {

            this.metrics.partialSearches++;

        } else {

            this.metrics.successfulSearches++;
        }

        await this._cacheSet(
            cacheKey,
            result
        );

        this.emit("search:completed", {

            query: keyword,

            partial: errors.length > 0,

            successfulTypes,

            failedTypes: errors.length,

            timestamp: Date.now()

        });

        return result;
    }

    /*
    ====================================================
    BLOCK
    ====================================================
    */

    async block(query) {

        return await this._searchType(
            "block",
            query
        );
    }

    /*
    ====================================================
    TRANSACTION
    ====================================================
    */

    async transaction(query) {

        return await this._searchType(
            "transaction",
            query
        );
    }

    /*
    ====================================================
    WALLET
    ====================================================
    */

    async wallet(query) {

        return await this._searchType(
            "wallet",
            query
        );
    }

    /*
    ====================================================
    VALIDATOR
    ====================================================
    */

    async validator(query) {

        return await this._searchType(
            "validator",
            query
        );
    }

    /*
    ====================================================
    TOKEN
    ====================================================
    */

    async token(query) {

        return await this._searchType(
            "token",
            query
        );
    }

    /*
    ====================================================
    GOVERNANCE
    ====================================================
    */

    async proposal(query) {

        return await this._searchType(
            "proposal",
            query
        );
    }

    /*
    ====================================================
    EXISTS
    ====================================================
    */

    async exists(query) {

        const result = await this.search(query);

        return this.searchTypes.some(
            type =>
                result[type] !== null &&
                result[type] !== undefined
        );
    }

    /*
    ====================================================
    TYPE
    ====================================================
    */

    async type(query) {

        const result = await this.search(query);

        for (const type of this.searchTypes) {

            if (
                result[type] !== null &&
                result[type] !== undefined
            ) {

                return type.toUpperCase();
            }
        }

        return "UNKNOWN";
    }

    /*
    ====================================================
    SUGGESTIONS
    ====================================================
    */

    async suggestions(query) {

        this._assertActive();

        const keyword = this._validateQuery(query);

        if (
            this.config.SEARCH?.ENABLE_SUGGESTIONS === false
        ) {

            return [];
        }

        const method = this._getIndexerMethod(
            "searchSuggestions"
        );

        this.metrics.suggestions++;

        try {

            const result = await method(keyword);

            if (!Array.isArray(result)) {

                return [];
            }

            return result.slice(
                0,
                this.maxResults
            );

        } catch (error) {

            this.emit("suggestions:error", {

                query: keyword,

                message: error.message,

                timestamp: Date.now()

            });

            throw error;
        }
    }

    /*
    ====================================================
    CACHE INVALIDATION
    ====================================================
    */

    async invalidate(query) {

        this._assertActive();

        const keyword = this._validateQuery(query);

        const key = this._cacheKey(keyword);

        if (
            !this.cache ||
            typeof this.cache.delete !== "function"
        ) {

            return false;
        }

        await this.cache.delete(key);

        return true;
    }

    async clearCache() {

        this._assertActive();

        if (
            !this.cache ||
            typeof this.cache.clear !== "function"
        ) {

            return false;
        }

        /*
         * The cache may be shared by other modules.
         * Do not clear the entire shared cache.
         */

        throw new Error(
            "Global cache clearing is disabled for shared cache safety"
        );
    }

    /*
    ====================================================
    STATISTICS
    ====================================================
    */

    async statistics() {

        this._assertActive();

        return {

            version: this.versionNumber,

            searchable: [

                "Blocks",

                "Transactions",

                "Wallets",

                "Validators",

                "Tokens",

                "Governance"

            ],

            cache: {

                available: Boolean(this.cache),

                enabled: this.cacheEnabled,

                ttl: this.cacheTTL

            },

            indexerAvailable: Boolean(this.indexer),

            metrics: {

                ...this.metrics

            },

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    HEALTH
    ====================================================
    */

    health() {

        this._assertActive();

        const indexerAvailable =
            Boolean(this.indexer);

        return {

            online:
                this.started &&
                indexerAvailable,

            healthy:
                this.started &&
                indexerAvailable,

            service: "search-engine",

            version: this.versionNumber,

            indexerAvailable,

            cacheAvailable: Boolean(this.cache),

            cacheEnabled: this.cacheEnabled,

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    VERSION
    ====================================================
    */

    version() {

        return {

            name: "BXS Explorer Search Engine",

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

        /*
         * Do not destroy injected indexer/cache.
         * They may be shared by other services.
         */

        this.inflight.clear();

        this.destroyed = true;

        this.removeAllListeners();

        this.indexer = null;

        this.cache = null;

        this.config = null;

        return true;
    }

}

module.exports = SearchEngine;
