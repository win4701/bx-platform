
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY
Version: 4.2.0
====================================================

Responsibilities:
- Treasury data management
- Deposits and withdrawals
- Treasury transactions
- Treasury assets
- Treasury statistics
- API integration
- Lifecycle and health monitoring

Compatibility:
- Preserves V3 public methods
- Supports browser and CommonJS
- Does not assume monetary units or decimals
====================================================
*/

(function (root, factory) {
    const GovernanceTreasury = factory();

    if (typeof module !== "undefined" && module.exports) {
        module.exports = GovernanceTreasury;
    }

    if (root) {
        root.GovernanceTreasury = GovernanceTreasury;
    }
})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function () {

        const VERSION = "4.2.0";

        const hasOwn = (object, key) =>
            Object.prototype.hasOwnProperty.call(object, key);

        function isObject(value) {
            return (
                value !== null &&
                typeof value === "object" &&
                !Array.isArray(value)
            );
        }

        function clone(value) {
            if (Array.isArray(value)) {
                return value.map(clone);
            }

            if (isObject(value)) {
                const result = {};

                for (const [key, item] of Object.entries(value)) {
                    if (
                        key === "__proto__" ||
                        key === "constructor" ||
                        key === "prototype"
                    ) {
                        continue;
                    }

                    result[key] = clone(item);
                }

                return result;
            }

            return value;
        }

        class GovernanceTreasuryError extends Error {
            constructor(message, code = "TREASURY_ERROR", details = null) {
                super(message);

                this.name = "GovernanceTreasuryError";
                this.code = code;
                this.details = details;
            }
        }

        class GovernanceTreasury {

            constructor(options = {}) {
                if (!isObject(options)) {
                    throw new TypeError(
                        "Treasury options must be an object"
                    );
                }

                this.treasury = {};

                this.api = options.api || null;

                this.config = {
                    strictResponses: options.strictResponses !== false,
                    maxCollectionSize:
                        Number.isSafeInteger(options.maxCollectionSize) &&
                        options.maxCollectionSize > 0
                            ? options.maxCollectionSize
                            : 10000
                };

                this.metrics = {
                    loads: 0,
                    refreshes: 0,
                    deposits: 0,
                    withdrawals: 0,
                    transactions: 0,
                    assets: 0,
                    statistics: 0,
                    errors: 0,
                    lastOperation: null,
                    lastError: null,
                    lastUpdated: null
                };

                this.started = false;
                this.destroyed = false;
                this.inFlight = new Map();
            }

            /*
            ==========================================
            INTERNAL
            ==========================================
            */

            _assertActive() {
                if (this.destroyed) {
                    throw new GovernanceTreasuryError(
                        "Treasury module has been destroyed",
                        "TREASURY_DESTROYED"
                    );
                }
            }

            _resolveAPI() {
                this._assertActive();

                if (this.api) {
                    return this.api;
                }

                if (
                    typeof require === "function" &&
                    typeof module !== "undefined" &&
                    module.exports
                ) {
                    try {
                        const imported = require("./api");

                        this.api =
                            imported && imported.default
                                ? imported.default
                                : imported;

                        if (this.api && this.api.API) {
                            this.api = this.api.API;
                        }

                        if (this.api) {
                            return this.api;
                        }
                    } catch (error) {
                        // Fall through to browser global.
                    }
                }

                if (
                    typeof globalThis !== "undefined" &&
                    globalThis.GovernanceAPI
                ) {
                    this.api = globalThis.GovernanceAPI;
                    return this.api;
                }

                throw new GovernanceTreasuryError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            _assertMethod(api, method) {
                if (!api || typeof api[method] !== "function") {
                    throw new GovernanceTreasuryError(
                        `GovernanceAPI.${method} is not available`,
                        "API_METHOD_UNAVAILABLE",
                        { method }
                    );
                }
            }

            async _request(method, path, body, options) {
                const api = this._resolveAPI();

                this._assertMethod(api, "request");

                return api.request(
                    method,
                    path,
                    body,
                    options
                );
            }

            _recordError(error, operation) {
                this.metrics.errors += 1;
                this.metrics.lastError = {
                    message: error?.message || String(error),
                    code: error?.code || "UNKNOWN_ERROR",
                    operation,
                    timestamp: new Date().toISOString()
                };

                throw error;
            }

            async _run(operation, callback) {
                this._assertActive();

                try {
                    const result = await callback();

                    this.metrics.lastOperation = operation;
                    this.metrics.lastError = null;

                    return result;
                } catch (error) {
                    return this._recordError(error, operation);
                }
            }

            _normalizeTreasury(response) {
                if (response == null) {
                    if (this.config.strictResponses) {
                        throw new GovernanceTreasuryError(
                            "Treasury response is empty",
                            "INVALID_TREASURY_RESPONSE"
                        );
                    }

                    return {};
                }

                let data = response;

                if (
                    isObject(data) &&
                    hasOwn(data, "data") &&
                    isObject(data.data)
                ) {
                    data = data.data;
                }

                if (!isObject(data)) {
                    throw new GovernanceTreasuryError(
                        "Treasury response must be an object",
                        "INVALID_TREASURY_RESPONSE"
                    );
                }

                return clone(data);
            }

            _normalizeCollection(response, key) {
                let data = response;

                if (
                    isObject(data) &&
                    hasOwn(data, "data")
                ) {
                    data = data.data;
                }

                if (
                    isObject(data) &&
                    hasOwn(data, key)
                ) {
                    data = data[key];
                }

                if (!Array.isArray(data)) {
                    if (!this.config.strictResponses) {
                        return [];
                    }

                    throw new GovernanceTreasuryError(
                        `Invalid ${key} response`,
                        "INVALID_COLLECTION_RESPONSE",
                        { key }
                    );
                }

                if (data.length > this.config.maxCollectionSize) {
                    throw new GovernanceTreasuryError(
                        `${key} exceeds the configured collection limit`,
                        "COLLECTION_LIMIT_EXCEEDED",
                        {
                            key,
                            limit: this.config.maxCollectionSize
                        }
                    );
                }

                return clone(data);
            }

            _normalizeResult(response) {
                if (response === undefined) {
                    throw new GovernanceTreasuryError(
                        "API returned an undefined response",
                        "EMPTY_API_RESPONSE"
                    );
                }

                return response;
            }

            _updateTimestamp() {
                this.metrics.lastUpdated =
                    new Date().toISOString();
            }

            _singleFlight(key, callback) {
                if (this.inFlight.has(key)) {
                    return this.inFlight.get(key);
                }

                const promise = Promise.resolve()
                    .then(callback)
                    .finally(() => {
                        if (this.inFlight.get(key) === promise) {
                            this.inFlight.delete(key);
                        }
                    });

                this.inFlight.set(key, promise);

                return promise;
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            async start() {
                this._assertActive();

                this._resolveAPI();

                this.started = true;

                return this;
            }

            async stop() {
                this._assertActive();

                this.started = false;

                return true;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {
                return this._singleFlight("load", () =>
                    this._run("load", async () => {
                        const response = await this._request(
                            "GET",
                            "/treasury",
                            undefined,
                            options
                        );

                        this.treasury =
                            this._normalizeTreasury(response);

                        this.metrics.loads += 1;

                        this._updateTimestamp();

                        return this.details();
                    })
                );
            }

            /*
            ==========================================
            REFRESH
            ==========================================
            */

            async refresh(options = {}) {
                return this._run("refresh", async () => {
                    const response = await this._request(
                        "GET",
                        "/treasury",
                        undefined,
                        options
                    );

                    this.treasury =
                        this._normalizeTreasury(response);

                    this.metrics.refreshes += 1;

                    this._updateTimestamp();

                    return this.details();
                });
            }

            /*
            ==========================================
            DETAILS
            ==========================================
            */

            details() {
                this._assertActive();

                return clone(this.treasury);
            }

            /*
            ==========================================
            BALANCE
            ==========================================
            */

            balance() {
                this._assertActive();

                if (
                    !hasOwn(this.treasury, "balance") ||
                    this.treasury.balance == null
                ) {
                    return 0;
                }

                // Preserve the original value and its precision.
                // Do not convert monetary values to floating point.
                return this.treasury.balance;
            }

            /*
            ==========================================
            DEPOSIT
            ==========================================
            */

            async deposit(data = {}, options = {}) {
                return this._run("deposit", async () => {
                    if (!isObject(data)) {
                        throw new GovernanceTreasuryError(
                            "Deposit data must be an object",
                            "INVALID_DEPOSIT_DATA"
                        );
                    }

                    const response = await this._request(
                        "POST",
                        "/treasury/deposit",
                        data,
                        options
                    );

                    this.metrics.deposits += 1;
                    this._updateTimestamp();

                    return this._normalizeResult(response);
                });
            }

            /*
            ==========================================
            WITHDRAW
            ==========================================
            */

            async withdraw(data = {}, options = {}) {
                return this._run("withdraw", async () => {
                    if (!isObject(data)) {
                        throw new GovernanceTreasuryError(
                            "Withdrawal data must be an object",
                            "INVALID_WITHDRAWAL_DATA"
                        );
                    }

                    const response = await this._request(
                        "POST",
                        "/treasury/withdraw",
                        data,
                        options
                    );

                    this.metrics.withdrawals += 1;
                    this._updateTimestamp();

                    return this._normalizeResult(response);
                });
            }

            /*
            ==========================================
            TRANSACTIONS
            ==========================================
            */

            async transactions(options = {}) {
                return this._run("transactions", async () => {
                    const response = await this._request(
                        "GET",
                        "/treasury/transactions",
                        undefined,
                        options
                    );

                    const result = this._normalizeCollection(
                        response,
                        "transactions"
                    );

                    this.metrics.transactions += 1;

                    return result;
                });
            }

            /*
            ==========================================
            ASSETS
            ==========================================
            */

            async assets(options = {}) {
                return this._run("assets", async () => {
                    const response = await this._request(
                        "GET",
                        "/treasury/assets",
                        undefined,
                        options
                    );

                    const result = this._normalizeCollection(
                        response,
                        "assets"
                    );

                    this.metrics.assets += 1;

                    return result;
                });
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            async statistics(options = {}) {
                return this._run("statistics", async () => {
                    const response = await this._request(
                        "GET",
                        "/treasury/statistics",
                        undefined,
                        options
                    );

                    if (!isObject(response)) {
                        throw new GovernanceTreasuryError(
                            "Invalid treasury statistics response",
                            "INVALID_STATISTICS_RESPONSE"
                        );
                    }

                    this.metrics.statistics += 1;

                    return clone(response);
                });
            }

            /*
            ==========================================
            RESET
            ==========================================
            */

            reset() {
                this._assertActive();

                this.treasury = {};

                this._updateTimestamp();

                return true;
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
                    started: this.started,
                    destroyed: this.destroyed,
                    treasury: this.details(),
                    metrics: clone(this.metrics)
                };
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            configure(options = {}) {
                this._assertActive();

                if (!isObject(options)) {
                    throw new TypeError(
                        "Configuration must be an object"
                    );
                }

                if (hasOwn(options, "api")) {
                    if (
                        options.api !== null &&
                        !isObject(options.api)
                    ) {
                        throw new TypeError(
                            "API must be an object or null"
                        );
                    }

                    this.api = options.api;
                }

                if (hasOwn(options, "strictResponses")) {
                    if (typeof options.strictResponses !== "boolean") {
                        throw new TypeError(
                            "strictResponses must be boolean"
                        );
                    }

                    this.config.strictResponses =
                        options.strictResponses;
                }

                if (hasOwn(options, "maxCollectionSize")) {
                    if (
                        !Number.isSafeInteger(options.maxCollectionSize) ||
                        options.maxCollectionSize <= 0
                    ) {
                        throw new TypeError(
                            "maxCollectionSize must be a positive safe integer"
                        );
                    }

                    this.config.maxCollectionSize =
                        options.maxCollectionSize;
                }

                return this;
            }

            /*
            ==========================================
            STATISTICS / METRICS
            ==========================================
            */

            getStats() {
                this._assertActive();

                return {
                    ...clone(this.metrics),
                    inFlight: this.inFlight.size,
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
                    module: "treasury",
                    version: VERSION,
                    online: !this.destroyed,
                    healthy: !this.destroyed,
                    started: this.started,
                    loaded: Object.keys(this.treasury).length,
                    inFlight: this.inFlight.size,
                    timestamp: new Date().toISOString(),
                    metrics: this.getStats()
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

                this.started = false;

                // Existing requests are not forcibly cancelled.
                // The API layer should handle request cancellation.
                this.inFlight.clear();

                this.treasury = {};
                this.api = null;

                this.destroyed = true;

                return true;
            }
        }

        const instance = new GovernanceTreasury();

        instance.GovernanceTreasury = GovernanceTreasury;
        instance.GovernanceTreasuryError = GovernanceTreasuryError;
        instance.VERSION = VERSION;

        return instance;
    }
);
