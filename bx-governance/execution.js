
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE EXECUTION
Version: 4.2.0
====================================================

Features:
- Load execution records
- Retrieve execution details
- Execute, cancel and retry
- Retrieve execution history
- Retrieve pending, completed and failed executions
- Retrieve execution statistics
- API dependency injection
- Input validation
- Lifecycle management
- Runtime metrics

Compatibility:
- Preserves V3.0.0 public methods
- Preserves original API paths
- Browser and CommonJS support
====================================================
*/

(function (root, factory) {

    const instance = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = instance;
        module.exports.GovernanceExecution = instance.GovernanceExecution;
        module.exports.Execution = instance.GovernanceExecution;
        module.exports.VERSION = instance.VERSION;
    }

    if (root) {
        root.GovernanceExecution = instance;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_OPTIONS = Object.freeze({
            maxExecutions: 100000,
            strictResponses: false
        });

        class GovernanceExecutionError extends Error {

            constructor(
                message,
                code = "EXECUTION_ERROR",
                details = {}
            ) {
                super(message);

                this.name = "GovernanceExecutionError";
                this.code = code;
                this.details = details;

                if (Error.captureStackTrace) {
                    Error.captureStackTrace(
                        this,
                        GovernanceExecutionError
                    );
                }
            }
        }

        class Execution {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError(
                        "Execution options must be an object."
                    );
                }

                this.options = {
                    ...DEFAULT_OPTIONS,
                    ...options
                };

                this.api = options.api || null;

                this.executions = [];

                this.started = false;
                this.destroyed = false;

                this.metrics = {
                    loads: 0,
                    reads: 0,
                    executeRequests: 0,
                    cancelRequests: 0,
                    retries: 0,
                    historyReads: 0,
                    pendingReads: 0,
                    completedReads: 0,
                    failedReads: 0,
                    statisticsReads: 0,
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
                    !Number.isSafeInteger(
                        this.options.maxExecutions
                    ) ||
                    this.options.maxExecutions < 1
                ) {
                    throw new GovernanceExecutionError(
                        "maxExecutions must be a positive safe integer.",
                        "INVALID_CONFIGURATION"
                    );
                }

                if (
                    typeof this.options.strictResponses !== "boolean"
                ) {
                    throw new GovernanceExecutionError(
                        "strictResponses must be boolean.",
                        "INVALID_CONFIGURATION"
                    );
                }
            }

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceExecutionError(
                        "Execution module has been destroyed.",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _validateId(id) {

                if (
                    typeof id !== "string" &&
                    typeof id !== "number"
                ) {
                    throw new GovernanceExecutionError(
                        "Execution ID must be a string or number.",
                        "INVALID_EXECUTION_ID"
                    );
                }

                const value = String(id).trim();

                if (!value || value.length > 256) {
                    throw new GovernanceExecutionError(
                        "Execution ID is empty or too long.",
                        "INVALID_EXECUTION_ID"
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

                        throw new GovernanceExecutionError(
                            "Unable to load GovernanceAPI.",
                            "API_LOAD_FAILED",
                            {
                                cause: error.message
                            }
                        );
                    }
                }

                throw new GovernanceExecutionError(
                    "GovernanceAPI is not available.",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, options = {}) {

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceExecutionError(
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
            RESPONSE HANDLING
            ==========================================
            */

            _normalizeExecutions(response) {

                if (Array.isArray(response)) {
                    return response;
                }

                if (
                    response &&
                    typeof response === "object"
                ) {
                    if (Array.isArray(response.executions)) {
                        return response.executions;
                    }

                    if (Array.isArray(response.data)) {
                        return response.data;
                    }

                    if (
                        response.data &&
                        Array.isArray(response.data.executions)
                    ) {
                        return response.data.executions;
                    }
                }

                if (this.options.strictResponses) {
                    throw new GovernanceExecutionError(
                        "API returned an invalid executions list.",
                        "INVALID_API_RESPONSE"
                    );
                }

                return [];
            }

            _setExecutions(response) {

                const executions = this._normalizeExecutions(
                    response
                );

                if (
                    executions.length >
                    this.options.maxExecutions
                ) {
                    throw new GovernanceExecutionError(
                        "Execution list exceeds the configured limit.",
                        "EXECUTION_LIMIT_EXCEEDED"
                    );
                }

                this.executions = executions;

                return this.executions;
            }

            _path(id, suffix = "") {

                return (
                    "/executions/" +
                    encodeURIComponent(this._validateId(id)) +
                    suffix
                );
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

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

                try {

                    const response = await this._request(
                        "GET",
                        "/executions",
                        options
                    );

                    this._setExecutions(response);

                    this.metrics.loads++;

                    this._record("load");

                    return this.executions;

                } catch (error) {

                    this._record("load", error);

                    throw error;
                }
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                this._assertActive();

                const path = this._path(id);

                try {

                    const response = await this._request(
                        "GET",
                        path,
                        options
                    );

                    this.metrics.reads++;

                    this._record("get");

                    return response;

                } catch (error) {

                    this._record("get", error);

                    throw error;
                }
            }

            /*
            ==========================================
            EXECUTE
            ==========================================
            */

            async execute(id, options = {}) {

                this._assertActive();

                const path = this._path(
                    id,
                    "/execute"
                );

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        options
                    );

                    this.metrics.executeRequests++;

                    this._record("execute");

                    return response;

                } catch (error) {

                    this._record("execute", error);

                    throw error;
                }
            }

            /*
            ==========================================
            CANCEL
            ==========================================
            */

            async cancel(id, options = {}) {

                this._assertActive();

                const path = this._path(
                    id,
                    "/cancel"
                );

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        options
                    );

                    this.metrics.cancelRequests++;

                    this._record("cancel");

                    return response;

                } catch (error) {

                    this._record("cancel", error);

                    throw error;
                }
            }

            /*
            ==========================================
            RETRY
            ==========================================
            */

            async retry(id, options = {}) {

                this._assertActive();

                const path = this._path(
                    id,
                    "/retry"
                );

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        options
                    );

                    this.metrics.retries++;

                    this._record("retry");

                    return response;

                } catch (error) {

                    this._record("retry", error);

                    throw error;
                }
            }

            /*
            ==========================================
            HISTORY
            ==========================================
            */

            async history(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/executions/history",
                        options
                    );

                    this.metrics.historyReads++;

                    this._record("history");

                    return response;

                } catch (error) {

                    this._record("history", error);

                    throw error;
                }
            }

            /*
            ==========================================
            PENDING
            ==========================================
            */

            async pending(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/executions/pending",
                        options
                    );

                    this.metrics.pendingReads++;

                    this._record("pending");

                    return response;

                } catch (error) {

                    this._record("pending", error);

                    throw error;
                }
            }

            /*
            ==========================================
            COMPLETED
            ==========================================
            */

            async completed(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/executions/completed",
                        options
                    );

                    this.metrics.completedReads++;

                    this._record("completed");

                    return response;

                } catch (error) {

                    this._record("completed", error);

                    throw error;
                }
            }

            /*
            ==========================================
            FAILED
            ==========================================
            */

            async failed(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/executions/failed",
                        options
                    );

                    this.metrics.failedReads++;

                    this._record("failed");

                    return response;

                } catch (error) {

                    this._record("failed", error);

                    throw error;
                }
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            async statistics(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/executions/statistics",
                        options
                    );

                    this.metrics.statisticsReads++;

                    this._record("statistics");

                    return response;

                } catch (error) {

                    this._record("statistics", error);

                    throw error;
                }
            }

            /*
            ==========================================
            COUNT
            ==========================================
            */

            count() {

                this._assertActive();

                return this.executions.length;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                this._assertActive();

                return this.executions.slice();
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    executionCount: this.executions.length,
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
                    module: "execution",
                    version: VERSION,
                    status: this.destroyed
                        ? "destroyed"
                        : "ready",
                    started: this.started,
                    executions: this.executions.length,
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
                    this.executions = [];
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

        const instance = new Execution();

        instance.GovernanceExecution = Execution;
        instance.Execution = Execution;
        instance.ExecutionError = GovernanceExecutionError;
        instance.VERSION = VERSION;

        return instance;
    }
);
