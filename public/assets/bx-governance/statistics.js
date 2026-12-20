
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STATISTICS
Version: 4.2.0
====================================================

Features:
- Governance statistics loading
- Statistics refresh
- Safe get/set operations
- Proposal, member and voting metrics
- Treasury and quorum metrics
- API dependency injection
- Browser and CommonJS support

Important:
- Values are returned as provided by the API.
- No assumptions about monetary units,
  percentages or quorum calculation are made.
====================================================
*/

(function (root, factory) {

    const exported = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = exported;
    }

    if (root) {
        root.GovernanceStatistics = exported;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_CONFIG = Object.freeze({
            strictResponses: false,
            maxKeyLength: 128
        });

        const BLOCKED_KEYS = new Set([
            "__proto__",
            "prototype",
            "constructor"
        ]);

        class GovernanceStatisticsError extends Error {

            constructor(
                message,
                code = "GOVERNANCE_STATISTICS_ERROR",
                details = null
            ) {
                super(message);

                this.name = "GovernanceStatisticsError";
                this.code = code;
                this.details = details;
            }
        }

        class Statistics {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError("Invalid statistics options");
                }

                this.statistics = Object.create(null);

                this.api = options.api || null;

                this.config = {
                    ...DEFAULT_CONFIG,
                    ...(options.config || {})
                };

                this.destroyed = false;

                this.metrics = {
                    requests: 0,
                    failures: 0,
                    successfulLoads: 0,
                    localUpdates: 0,
                    lastLoadAt: null,
                    lastError: null
                };

                this._validateConfig(this.config);
            }

            /*
            ==========================================
            CONFIG VALIDATION
            ==========================================
            */

            _validateConfig(config) {

                if (
                    typeof config.strictResponses !== "boolean" ||
                    !Number.isInteger(config.maxKeyLength) ||
                    config.maxKeyLength < 1
                ) {
                    throw new GovernanceStatisticsError(
                        "Invalid statistics configuration",
                        "INVALID_CONFIG"
                    );
                }
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceStatisticsError(
                        "Statistics module has been destroyed",
                        "MODULE_DESTROYED"
                    );
                }
            }

            /*
            ==========================================
            KEY VALIDATION
            ==========================================
            */

            _validateKey(key) {

                if (typeof key !== "string") {
                    throw new GovernanceStatisticsError(
                        "Statistics key must be a string",
                        "INVALID_STATISTICS_KEY"
                    );
                }

                const value = key.trim();

                if (
                    !value ||
                    value.length > this.config.maxKeyLength ||
                    BLOCKED_KEYS.has(value)
                ) {
                    throw new GovernanceStatisticsError(
                        "Invalid or blocked statistics key",
                        "INVALID_STATISTICS_KEY"
                    );
                }

                return value;
            }

            /*
            ==========================================
            API RESOLUTION
            ==========================================
            */

            _resolveAPI() {

                if (this.api) {
                    return this.api;
                }

                if (
                    root &&
                    root.GovernanceAPI &&
                    typeof root.GovernanceAPI.statistics === "function"
                ) {
                    return root.GovernanceAPI;
                }

                if (typeof require === "function") {

                    try {

                        const imported = require("./api");

                        const api =
                            imported &&
                            imported.API &&
                            typeof imported.API.statistics === "function"
                                ? imported.API
                                : imported;

                        if (
                            api &&
                            typeof api.statistics === "function"
                        ) {
                            return api;
                        }

                    } catch (_) {
                        // Browser environment or unavailable module.
                    }
                }

                throw new GovernanceStatisticsError(
                    "GovernanceAPI.statistics is not available",
                    "API_UNAVAILABLE"
                );
            }

            /*
            ==========================================
            LOAD API DATA
            ==========================================
            */

            async _loadFromAPI(options = {}) {

                this._assertActive();

                const api = this._resolveAPI();

                if (typeof api.statistics !== "function") {
                    throw new GovernanceStatisticsError(
                        "Invalid GovernanceAPI.statistics implementation",
                        "INVALID_API"
                    );
                }

                this.metrics.requests++;

                try {

                    const result = await api.statistics(options);

                    this.metrics.lastError = null;

                    return result;

                } catch (error) {

                    this.metrics.failures++;

                    this.metrics.lastError = {
                        message: error.message || String(error),
                        code: error.code || "API_REQUEST_FAILED",
                        timestamp: new Date().toISOString()
                    };

                    throw error;
                }
            }

            /*
            ==========================================
            RESPONSE VALIDATION
            ==========================================
            */

            _normalizeResponse(response) {

                let result = response;

                if (
                    result &&
                    typeof result === "object" &&
                    !Array.isArray(result) &&
                    result.data &&
                    typeof result.data === "object" &&
                    !Array.isArray(result.data)
                ) {
                    result = result.data;
                }

                if (
                    !result ||
                    typeof result !== "object" ||
                    Array.isArray(result)
                ) {
                    if (this.config.strictResponses) {
                        throw new GovernanceStatisticsError(
                            "Invalid statistics API response",
                            "INVALID_API_RESPONSE"
                        );
                    }

                    return {};
                }

                return result;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {

                this._assertActive();

                const response = await this._loadFromAPI(options);

                const normalized = this._normalizeResponse(response);

                const next = Object.create(null);

                for (const key of Object.keys(normalized)) {

                    const safeKey = this._validateKey(key);

                    next[safeKey] = normalized[key];
                }

                this.statistics = next;

                this.metrics.successfulLoads++;

                this.metrics.lastLoadAt =
                    new Date().toISOString();

                return this.statistics;
            }

            /*
            ==========================================
            REFRESH
            ==========================================
            */

            async refresh(options = {}) {

                return this.load(options);
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            get(key) {

                this._assertActive();

                const safeKey = this._validateKey(key);

                return Object.prototype.hasOwnProperty.call(
                    this.statistics,
                    safeKey
                )
                    ? this.statistics[safeKey]
                    : undefined;
            }

            /*
            ==========================================
            SET
            ==========================================
            */

            set(key, value) {

                this._assertActive();

                const safeKey = this._validateKey(key);

                this.statistics[safeKey] = value;

                this.metrics.localUpdates++;

                return value;
            }

            /*
            ==========================================
            TOTAL PROPOSALS
            ==========================================
            */

            totalProposals() {

                return this.get("proposals") ?? 0;
            }

            /*
            ==========================================
            TOTAL MEMBERS
            ==========================================
            */

            totalMembers() {

                return this.get("members") ?? 0;
            }

            /*
            ==========================================
            TOTAL DELEGATES
            ==========================================
            */

            totalDelegates() {

                return this.get("delegates") ?? 0;
            }

            /*
            ==========================================
            TOTAL VOTES
            ==========================================
            */

            totalVotes() {

                return this.get("votes") ?? 0;
            }

            /*
            ==========================================
            EXECUTED
            ==========================================
            */

            executed() {

                return this.get("executed") ?? 0;
            }

            /*
            ==========================================
            TREASURY
            ==========================================
            */

            treasury() {

                return this.get("treasury") ?? 0;
            }

            /*
            ==========================================
            PARTICIPATION
            ==========================================
            */

            participation() {

                return this.get("participation") ?? 0;
            }

            /*
            ==========================================
            QUORUM
            ==========================================
            */

            quorum() {

                return this.get("quorum") ?? 0;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                this._assertActive();

                return {
                    version: VERSION,
                    statistics: {
                        ...this.statistics
                    },
                    metrics: {
                        ...this.metrics
                    }
                };
            }

            /*
            ==========================================
            RESET
            ==========================================
            */

            reset() {

                this._assertActive();

                this.statistics = Object.create(null);

                return true;
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            configure(options = {}) {

                this._assertActive();

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new GovernanceStatisticsError(
                        "Invalid configuration options",
                        "INVALID_CONFIG"
                    );
                }

                const next = {
                    ...this.config,
                    ...options
                };

                this._validateConfig(next);

                this.config = next;

                return this;
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    loaded: Object.keys(this.statistics).length,
                    version: VERSION,
                    destroyed: this.destroyed
                };
            }

            /*
            ==========================================
            HEALTH
            ==========================================
            */

            health() {

                return {
                    module: "statistics",
                    version: VERSION,
                    status: this.destroyed ? "stopped" : "ready",
                    healthy: !this.destroyed,
                    loaded: Object.keys(this.statistics).length,
                    apiAvailable: Boolean(
                        this.api ||
                        (
                            root &&
                            root.GovernanceAPI &&
                            typeof root.GovernanceAPI.statistics === "function"
                        )
                    ),
                    metrics: this.getStats(),
                    timestamp: new Date().toISOString()
                };
            }

            /*
            ==========================================
            DESTROY
            ==========================================
            */

            destroy(options = {}) {

                if (this.destroyed) {
                    return false;
                }

                if (options.clearStatistics === true) {
                    this.statistics = Object.create(null);
                }

                this.destroyed = true;

                return true;
            }
        }

        /*
        ==========================================
        DEFAULT INSTANCE
        ==========================================
        */

        const instance = new Statistics();

        Object.defineProperties(instance, {

            Statistics: {
                value: Statistics,
                enumerable: true
            },

            GovernanceStatistics: {
                value: instance,
                enumerable: true
            },

            GovernanceStatisticsError: {
                value: GovernanceStatisticsError,
                enumerable: true
            },

            VERSION: {
                value: VERSION,
                enumerable: true
            }

        });

        return instance;
    }
);
