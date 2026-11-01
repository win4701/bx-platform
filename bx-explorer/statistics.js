
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER STATISTICS ENGINE
Version: 4.2.0
====================================================

Features:
- Blockchain statistics
- Transaction statistics
- Wallet statistics
- Validator statistics
- Token statistics
- Governance statistics
- Treasury statistics
- Bridge statistics
- Network statistics
- Parallel aggregation
- Partial failure handling
- Cache integration
- Summary generation
- JSON export
- Lifecycle management
- Health monitoring
- Metrics

====================================================
*/

const EventEmitter = require("events");

class StatisticsExplorer extends EventEmitter {

    constructor(options = {}) {

        super();

        this.indexer = options.indexer || null;

        this.cache = options.cache || null;

        this.config = options.config || {};

        this.versionNumber = "4.2.0";

        this.started = false;

        this.destroyed = false;

        this.refreshPromise = null;

        this.overviewPromise = null;

        this.metrics = {

            overviewRequests: 0,

            successfulSections: 0,

            failedSections: 0,

            refreshes: 0,

            refreshFailures: 0,

            cacheWrites: 0,

            cacheErrors: 0,

            lastRefreshAt: null,

            lastErrorAt: null

        };

        /*
        ====================================================
        STATISTICS SECTIONS
        ====================================================
        */

        this.sections = {

            blockchain: "blockchainStatistics",

            transactions: "transactionStatistics",

            wallets: "walletStatistics",

            validators: "validatorStatistics",

            tokens: "tokenStatistics",

            governance: "governanceStatistics",

            treasury: "treasuryStatistics",

            bridge: "bridgeStatistics",

            network: "networkStatistics"

        };

        this.cacheKey =
            this.config.STATISTICS?.CACHE_KEY ||
            "explorer.statistics";

    }

    /*
    ====================================================
    INTERNAL VALIDATION
    ====================================================
    */

    _assertActive() {

        if (this.destroyed) {

            throw new Error(
                "Statistics Explorer has been destroyed"
            );
        }
    }

    _assertStarted() {

        this._assertActive();

        if (!this.started) {

            throw new Error(
                "Statistics Explorer is not started"
            );
        }
    }

    _validateIndexer() {

        this._assertActive();

        if (!this.indexer) {

            throw new Error(
                "Statistics Explorer requires an indexer"
            );
        }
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

        this._validateIndexer();

        this.started = true;

        this.emit("statistics.started", {

            version: this.versionNumber,

            timestamp: Date.now()

        });

        return true;
    }

    async stop() {

        this._assertActive();

        if (!this.started) {

            return true;
        }

        this.started = false;

        this.emit("statistics.stopped", {

            timestamp: Date.now()

        });

        return true;
    }

    /*
    ====================================================
    INDEXER EXECUTION
    ====================================================
    */

    async _readSection(section) {

        this._assertActive();

        this._validateIndexer();

        const methodName = this.sections[section];

        if (!methodName) {

            throw new Error(
                `Unknown statistics section: ${section}`
            );
        }

        const method = this.indexer[methodName];

        if (typeof method !== "function") {

            throw new Error(
                `Indexer method is unavailable: ${methodName}`
            );
        }

        const result = await method.call(this.indexer);

        if (
            result === null ||
            result === undefined
        ) {

            return {};
        }

        if (
            typeof result !== "object" ||
            Array.isArray(result)
        ) {

            throw new TypeError(
                `Invalid statistics result from ${methodName}`
            );
        }

        return result;
    }

    /*
    ====================================================
    INDIVIDUAL STATISTICS
    ====================================================
    */

    async blockchain() {

        return this._readSection("blockchain");
    }

    async transactions() {

        return this._readSection("transactions");
    }

    async wallets() {

        return this._readSection("wallets");
    }

    async validators() {

        return this._readSection("validators");
    }

    async tokens() {

        return this._readSection("tokens");
    }

    async governance() {

        return this._readSection("governance");
    }

    async treasury() {

        return this._readSection("treasury");
    }

    async bridge() {

        return this._readSection("bridge");
    }

    async network() {

        return this._readSection("network");
    }

    /*
    ====================================================
    OVERVIEW
    ====================================================
    */

    async overview(options = {}) {

        this._assertActive();

        if (
            options.requireStarted !== false &&
            !this.started
        ) {

            throw new Error(
                "Statistics Explorer is not started"
            );
        }

        if (this.overviewPromise) {

            return this.overviewPromise;
        }

        this.overviewPromise =
            this._executeOverview();

        try {

            return await this.overviewPromise;

        } finally {

            this.overviewPromise = null;
        }
    }

    async _executeOverview() {

        this.metrics.overviewRequests++;

        const names = Object.keys(this.sections);

        const results = await Promise.allSettled(

            names.map(name => this._readSection(name))

        );

        const statistics = {};

        const errors = [];

        let successful = 0;

        for (let i = 0; i < names.length; i++) {

            const name = names[i];

            const result = results[i];

            if (result.status === "fulfilled") {

                statistics[name] = result.value;

                successful++;

            } else {

                statistics[name] = null;

                errors.push({

                    section: name,

                    method: this.sections[name],

                    message:
                        result.reason?.message ||
                        "Unknown statistics error"

                });

            }
        }

        this.metrics.successfulSections += successful;

        this.metrics.failedSections += errors.length;

        const response = {

            ...statistics,

            partial: errors.length > 0,

            errors,

            generatedAt: Date.now()

        };

        this.emit("statistics:overview", {

            partial: response.partial,

            successfulSections: successful,

            failedSections: errors.length,

            timestamp: response.generatedAt

        });

        return response;
    }

    /*
    ====================================================
    SUMMARY
    ====================================================
    */

    async summary() {

        this._assertActive();

        const [

            blockchain,

            transactions,

            wallets,

            validators,

            tokens

        ] = await Promise.all([

            this.blockchain(),

            this.transactions(),

            this.wallets(),

            this.validators(),

            this.tokens()

        ]);

        return {

            height:
                blockchain.height ?? 0,

            blocks:
                blockchain.blocks ?? 0,

            transactions:
                transactions.total ?? 0,

            tps:
                blockchain.tps ?? 0,

            wallets:
                wallets.wallets ?? 0,

            validators:
                validators.validators ?? 0,

            tokens:
                tokens.tokens ?? 0,

            generatedAt: Date.now()

        };
    }

    /*
    ====================================================
    REFRESH
    ====================================================
    */

    async refresh() {

        this._assertActive();

        if (!this.started) {

            throw new Error(
                "Cannot refresh before starting Statistics Explorer"
            );
        }

        if (this.refreshPromise) {

            return this.refreshPromise;
        }

        this.refreshPromise =
            this._executeRefresh();

        try {

            return await this.refreshPromise;

        } finally {

            this.refreshPromise = null;
        }
    }

    async _executeRefresh() {

        this.metrics.refreshes++;

        try {

            const statistics = await this.overview();

            /*
             * Do not cache incomplete statistics by default.
             */

            if (
                !statistics.partial &&
                this.cache &&
                this.config.STATISTICS?.CACHE_RESULTS !== false
            ) {

                if (typeof this.cache.set !== "function") {

                    throw new Error(
                        "Cache does not implement set()"
                    );
                }

                await this.cache.set(
                    this.cacheKey,
                    statistics
                );

                this.metrics.cacheWrites++;
            }

            this.metrics.lastRefreshAt = Date.now();

            this.emit("statistics:refreshed", {

                partial: statistics.partial,

                timestamp: this.metrics.lastRefreshAt

            });

            return statistics;

        } catch (error) {

            this.metrics.refreshFailures++;

            this.metrics.lastErrorAt = Date.now();

            this.emit("statistics:refresh-error", {

                message: error.message,

                timestamp: Date.now()

            });

            throw error;
        }
    }

    /*
    ====================================================
    EXPORT
    ====================================================
    */

    async export(options = {}) {

        this._assertActive();

        const statistics = await this.overview();

        if (
            statistics.partial &&
            options.allowPartial !== true
        ) {

            const error = new Error(
                "Cannot export incomplete statistics"
            );

            error.code = "INCOMPLETE_STATISTICS";

            error.details = statistics.errors;

            throw error;
        }

        return JSON.stringify(

            statistics,

            null,

            options.indentation ?? 2

        );
    }

    /*
    ====================================================
    HEALTH
    ====================================================
    */

    async health() {

        this._assertActive();

        const indexerAvailable =
            Boolean(this.indexer);

        let indexerHealthy = null;

        let indexerError = null;

        if (
            indexerAvailable &&
            typeof this.indexer.health === "function"
        ) {

            try {

                const result =
                    await this.indexer.health();

                indexerHealthy =
                    result?.healthy === true ||
                    result?.online === true;

            } catch (error) {

                indexerHealthy = false;

                indexerError = error.message;
            }
        }

        const healthy =

            this.started &&

            indexerAvailable &&

            indexerHealthy !== false;

        return {

            online: this.started,

            healthy,

            service: "statistics-explorer",

            version: this.versionNumber,

            indexerAvailable,

            indexerHealthy,

            indexerError,

            activeRefresh: Boolean(this.refreshPromise),

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    STATISTICS METRICS
    ====================================================
    */

    async metricsSnapshot() {

        this._assertActive();

        return {

            service: "statistics-explorer",

            version: this.versionNumber,

            started: this.started,

            destroyed: this.destroyed,

            metrics: {

                ...this.metrics

            },

            sections: Object.keys(this.sections),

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

            name: "BXS Explorer Statistics",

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

        await this.stop();

        /*
         * Wait for an active refresh/overview.
         * These operations are not force-cancelled.
         */

        if (this.refreshPromise) {

            await this.refreshPromise.catch(() => {});
        }

        if (this.overviewPromise) {

            await this.overviewPromise.catch(() => {});
        }

        this.started = false;

        this.destroyed = true;

        /*
         * Injected indexer and cache are not destroyed.
         * They may be shared by other modules.
         */

        this.removeAllListeners();

        return true;
    }

}

module.exports = StatisticsExplorer;
