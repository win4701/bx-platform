
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE ANALYTICS
Version: 4.2.0
====================================================

Features:
- Load governance analytics
- Refresh analytics
- Read analytics sections
- Export analytics
- Reset local analytics
- API dependency injection
- Response validation
- Lifecycle management
- Runtime metrics

Compatibility:
- Preserves V3.0.0 public methods
- Browser and CommonJS support
====================================================
*/

(function (root, factory) {

    const instance = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = instance;
        module.exports.GovernanceAnalytics = instance.GovernanceAnalytics;
        module.exports.Analytics = instance.GovernanceAnalytics;
        module.exports.VERSION = instance.VERSION;
    }

    if (root) {
        root.GovernanceAnalytics = instance;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_OPTIONS = Object.freeze({
            strictResponses: false,
            maxCollectionSize: 100000
        });

        class GovernanceAnalyticsError extends Error {

            constructor(
                message,
                code = "ANALYTICS_ERROR",
                details = {}
            ) {
                super(message);

                this.name = "GovernanceAnalyticsError";
                this.code = code;
                this.details = details;

                if (Error.captureStackTrace) {
                    Error.captureStackTrace(
                        this,
                        GovernanceAnalyticsError
                    );
                }
            }
        }

        class Analytics {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError(
                        "Analytics options must be an object."
                    );
                }

                this.options = {
                    ...DEFAULT_OPTIONS,
                    ...options
                };

                this.api = options.api || null;

                this.analytics = {};

                this.started = false;
                this.destroyed = false;

                this._loadPromise = null;

                this.metrics = {
                    loads: 0,
                    refreshes: 0,
                    exports: 0,
                    errors: 0,
                    lastOperation: null,
                    lastError: null,
                    lastUpdated: null
                };

                this._validateOptions();
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            _validateOptions() {

                if (
                    typeof this.options.strictResponses !== "boolean"
                ) {
                    throw new GovernanceAnalyticsError(
                        "strictResponses must be boolean.",
                        "INVALID_CONFIGURATION"
                    );
                }

                if (
                    !Number.isSafeInteger(
                        this.options.maxCollectionSize
                    ) ||
                    this.options.maxCollectionSize < 1
                ) {
                    throw new GovernanceAnalyticsError(
                        "maxCollectionSize must be a positive safe integer.",
                        "INVALID_CONFIGURATION"
                    );
                }
            }

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceAnalyticsError(
                        "Analytics module has been destroyed.",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _resolveAPI() {

                this._assertActive();

                if (this.api) {
                    return this.api;
                }

                if (root && root.GovernanceAPI) {
                    return root.GovernanceAPI;
                }

                if (typeof require === "function") {

                    try {

                        const imported = require("./api");

                        this.api =
                            imported && imported.API
                                ? imported.API
                                : imported;

                        if (this.api) {
                            return this.api;
                        }

                    } catch (error) {

                        throw new GovernanceAnalyticsError(
                            "Unable to load GovernanceAPI.",
                            "API_LOAD_FAILED",
                            {
                                cause: error.message
                            }
                        );
                    }
                }

                throw new GovernanceAnalyticsError(
                    "GovernanceAPI is not available.",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, options = {}) {

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceAnalyticsError(
                        "GovernanceAPI.request is not available.",
                        "INVALID_API_CONTRACT"
                    );
                }

                return api.request(
                    method,
                    path,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            RESPONSE VALIDATION
            ==========================================
            */

            _normalizeAnalytics(response) {

                let data = response;

                if (
                    data &&
                    typeof data === "object" &&
                    !Array.isArray(data) &&
                    data.data &&
                    typeof data.data === "object" &&
                    !Array.isArray(data.data)
                ) {
                    data = data.data;
                }

                if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data)
                ) {

                    if (this.options.strictResponses) {
                        throw new GovernanceAnalyticsError(
                            "Invalid analytics response.",
                            "INVALID_API_RESPONSE"
                        );
                    }

                    return {};
                }

                return data;
            }

            _validateCollections(data) {

                const collectionFields = [
                    "proposals",
                    "members",
                    "delegates",
                    "executions"
                ];

                for (const field of collectionFields) {

                    if (
                        data[field] !== undefined &&
                        !Array.isArray(data[field])
                    ) {
                        if (this.options.strictResponses) {
                            throw new GovernanceAnalyticsError(
                                `Invalid analytics collection: ${field}.`,
                                "INVALID_ANALYTICS_COLLECTION",
                                { field }
                            );
                        }

                        continue;
                    }

                    if (
                        Array.isArray(data[field]) &&
                        data[field].length >
                            this.options.maxCollectionSize
                    ) {
                        throw new GovernanceAnalyticsError(
                            `Analytics collection exceeds limit: ${field}.`,
                            "ANALYTICS_LIMIT_EXCEEDED",
                            { field }
                        );
                    }
                }

                return data;
            }

            _record(operation, error = null) {

                this.metrics.lastOperation = operation;

                if (error) {

                    this.metrics.errors++;

                    this.metrics.lastError = {
                        message: error.message,
                        code: error.code || "UNKNOWN_ERROR",
                        timestamp: Date.now()
                    };

                    return;
                }

                this.metrics.lastError = null;
                this.metrics.lastUpdated = Date.now();
            }

            _readObject(field) {

                this._assertActive();

                const value = this.analytics[field];

                return (
                    value &&
                    typeof value === "object" &&
                    !Array.isArray(value)
                )
                    ? value
                    : {};
            }

            _readArray(field) {

                this._assertActive();

                const value = this.analytics[field];

                return Array.isArray(value)
                    ? value
                    : [];
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            start() {

                this._assertActive();

                this.started = true;

                return this;
            }

            stop() {

                this._assertActive();

                this.started = false;

                return this;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {

                this._assertActive();

                if (this._loadPromise) {
                    return this._loadPromise;
                }

                const operation = (async () => {

                    try {

                        const response = await this._request(
                            "GET",
                            "/analytics",
                            options
                        );

                        const data = this._normalizeAnalytics(
                            response
                        );

                        this._validateCollections(data);

                        this.analytics = data;

                        this.metrics.loads++;

                        this._record("load");

                        return this.analytics;

                    } catch (error) {

                        this._record("load", error);

                        throw error;
                    }

                })();

                this._loadPromise = operation;

                try {
                    return await operation;
                } finally {
                    if (this._loadPromise === operation) {
                        this._loadPromise = null;
                    }
                }
            }

            /*
            ==========================================
            REFRESH
            ==========================================
            */

            async refresh(options = {}) {

                this._assertActive();

                try {

                    const result = await this.load(options);

                    this.metrics.refreshes++;

                    this._record("refresh");

                    return result;

                } catch (error) {

                    this._record("refresh", error);

                    throw error;
                }
            }

            /*
            ==========================================
            OVERVIEW
            ==========================================
            */

            overview() {

                return this._readObject("overview");
            }

            /*
            ==========================================
            PROPOSALS
            ==========================================
            */

            proposals() {

                return this._readArray("proposals");
            }

            /*
            ==========================================
            VOTING
            ==========================================
            */

            voting() {

                return this._readObject("voting");
            }

            /*
            ==========================================
            PARTICIPATION
            ==========================================
            */

            participation() {

                return this._readObject("participation");
            }

            /*
            ==========================================
            TREASURY
            ==========================================
            */

            treasury() {

                return this._readObject("treasury");
            }

            /*
            ==========================================
            MEMBERS
            ==========================================
            */

            members() {

                return this._readArray("members");
            }

            /*
            ==========================================
            DELEGATES
            ==========================================
            */

            delegates() {

                return this._readArray("delegates");
            }

            /*
            ==========================================
            EXECUTIONS
            ==========================================
            */

            executions() {

                return this._readArray("executions");
            }

            /*
            ==========================================
            EXPORT
            ==========================================
            */

            async export(options = {}) {

                this._assertActive();

                try {

                    const result = await this._request(
                        "GET",
                        "/analytics/export",
                        options
                    );

                    this.metrics.exports++;

                    this._record("export");

                    return result;

                } catch (error) {

                    this._record("export", error);

                    throw error;
                }
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                this._assertActive();

                return {
                    ...this.analytics
                };
            }

            /*
            ==========================================
            RESET
            ==========================================
            */

            reset() {

                this._assertActive();

                this.analytics = {};

                this._record("reset");

                return true;
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    loadedFields: Object.keys(
                        this.analytics
                    ).length,
                    started: this.started,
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
                    module: "analytics",
                    version: VERSION,
                    status: this.destroyed
                        ? "destroyed"
                        : "ready",
                    loaded: this.destroyed
                        ? 0
                        : Object.keys(this.analytics).length,
                    started: this.started,
                    apiAvailable: Boolean(
                        this.api ||
                        (root && root.GovernanceAPI)
                    ),
                    metrics: this.getStats()
                };
            }

            /*
            ==========================================
            DESTROY
            ==========================================
            */

            destroy(options = {}) {

                if (this.destroyed) {
                    return true;
                }

                this.started = false;

                if (options.clear !== false) {
                    this.analytics = {};
                }

                if (options.releaseAPI === true) {
                    this.api = null;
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

        const instance = new Analytics();

        instance.GovernanceAnalytics = Analytics;
        instance.Analytics = Analytics;
        instance.AnalyticsError = GovernanceAnalyticsError;
        instance.VERSION = VERSION;

        return instance;
    }
);
