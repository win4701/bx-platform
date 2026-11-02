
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
- Preserves V4.2.0 public methods
- Preserves existing API routes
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

        function clone(value, seen = new WeakMap()) {
            if (
                value === null ||
                typeof value !== "object"
            ) {
                return value;
            }

            if (seen.has(value)) {
                throw new TypeError(
                    "Circular references cannot be cloned"
                );
            }

            if (Array.isArray(value)) {
                seen.set(value, true);

                const result = value.map(item =>
                    clone(item, seen)
                );

                seen.delete(value);

                return result;
            }

            if (!isObject(value)) {
                return value;
            }

            const prototype = Object.getPrototypeOf(value);

            if (
                prototype !== Object.prototype &&
                prototype !== null
            ) {
                return value;
            }

            seen.set(value, true);

            const result = {};

            for (const [key, item] of Object.entries(value)) {
                if (
                    key === "__proto__" ||
                    key === "constructor" ||
                    key === "prototype"
                ) {
                    continue;
                }

                result[key] = clone(item, seen);
            }

            seen.delete(value);

            return result;
        }

        class GovernanceTreasuryError extends Error {
            constructor(
                message,
                code = "TREASURY_ERROR",
                details = null
            ) {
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
                    strictResponses:
                        options.strictResponses !== false,

                    maxCollectionSize:
                        Number.isSafeInteger(
                            options.maxCollectionSize
                        ) &&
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

                // Invalidates state updates from old requests.
                this.generation = 0;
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

                        let resolved =
                            imported && imported.default
                                ? imported.default
                                : imported;

                        if (resolved && resolved.API) {
                            resolved = resolved.API;
                        }

                        if (resolved) {
                            this.api = resolved;
                            return resolved;
                        }
                    } catch (error) {
                        // Continue with browser global fallback.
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
                if (
                    !api ||
                    typeof api[method] !== "function"
                ) {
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
                const normalized =
                    error instanceof Error
                        ? error
                        : new Error(String(error));

                this.metrics.errors += 1;

                this.metrics.lastError = {
                    message: normalized.message,
                    code:
                        normalized.code ||
                        "UNKNOWN_ERROR",
                    operation,
                    timestamp: new Date().toISOString()
                };

                throw normalized;
            }

            async _run(operation, callback) {
                this._assertActive();

                try {
                    const result = await callback();

                    this._assertActive();

                    this.metrics.lastOperation = operation;
                    this.metrics.lastError = null;

                    return result;
                } catch (error) {
                    // Do not mutate metrics after destruction.
                    if (this.destroyed) {
                        throw error;
                    }

                    return this._recordError(
                        error,
                        operation
                    );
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

                if (
                    data.length >
                    this.config.maxCollectionSize
                ) {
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

            _normalizeStatistics(response) {
                if (response === undefined || response === null) {
                    throw new GovernanceTreasuryError(
                        "Treasury statistics response is empty",
                        "INVALID_STATISTICS_RESPONSE"
                    );
                }

                let data = response;

                if (
                    isObject(data) &&
                    hasOwn(data, "data")
                ) {
                    data = data.data;
                }

                if (!isObject(data)) {
                    throw new GovernanceTreasuryError(
                        "Invalid treasury statistics response",
                        "INVALID_STATISTICS_RESPONSE"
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
                this._assertActive();

                if (this.inFlight.has(key)) {
                    return this.inFlight.get(key);
                }

                const promise = Promise.resolve()
                    .then(() => {
                        this._assertActive();
                        return callback();
                    })
                    .finally(() => {
                        if (
                            this.inFlight.get(key) === promise
                        ) {
                            this.inFlight.delete(key);
                        }
                    });

                this.inFlight.set(key, promise);

                return promise;
            }

            _captureGeneration() {
                this._assertActive();

                return this.generation;
            }

            _assertGeneration(generation) {
                this._assertActive();

                if (generation !== this.generation) {
                    throw new GovernanceTreasuryError(
                        "Treasury operation was invalidated",
                        "OPERATION_INVALIDATED"
                    );
                }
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
                        const generation =
                            this._captureGeneration();

                        const response = await this._request(
                            "GET",
                            "/treasury",
                            undefined,
                            options
                        );

                        this._assertGeneration(generation);

                        const treasury =
                            this._normalizeTreasury(response);

                        this._assertGeneration(generation);

                        this.treasury = treasury;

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
                    const generation =
                        this._captureGeneration();

                    const response = await this._request(
                        "GET",
                        "/treasury",
                        undefined,
                        options
                    );

                    this._assertGeneration(generation);

                    const treasury =
                        this._normalizeTreasury(response);

                    this._assertGeneration(generation);

                    this.treasury = treasury;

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

                // Preserve original representation and precision.
                // No floating-point conversion is performed.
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

                    const result =
                        this._normalizeCollection(
                            response,
                            "transactions"
                        );

                    this.metrics.transactions += 1;

                    this._updateTimestamp();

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

                    const result =
                        this._normalizeCollection(
                            response,
                            "assets"
                        );

                    this.metrics.assets += 1;

                    this._updateTimestamp();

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

                    const result =
                        this._normalizeStatistics(response);

                    this.metrics.statistics += 1;

                    this._updateTimestamp();

                    return result;
                });
            }

            /*
            ==========================================
            RESET
            ==========================================
            */

            reset() {
                this._assertActive();

                // Invalidate pending state-changing operations.
                this.generation += 1;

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
                    if (
                        typeof options.strictResponses !==
                        "boolean"
                    ) {
                        throw new TypeError(
                            "strictResponses must be boolean"
                        );
                    }

                    this.config.strictResponses =
                        options.strictResponses;
                }

                if (hasOwn(options, "maxCollectionSize")) {
                    if (
                        !Number.isSafeInteger(
                            options.maxCollectionSize
                        ) ||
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
                const destroyed = this.destroyed;

                return {
                    module: "treasury",
                    version: VERSION,
                    online: !destroyed,
                    healthy: !destroyed,
                    started: this.started,
                    loaded: destroyed
                        ? 0
                        : Object.keys(this.treasury).length,
                    inFlight: this.inFlight.size,
                    timestamp: new Date().toISOString(),

                    metrics: {
                        ...clone(this.metrics),
                        inFlight: this.inFlight.size,
                        started: this.started,
                        destroyed
                    }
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

                // Invalidate pending requests before clearing state.
                this.generation += 1;

                // Requests are not forcibly cancelled here.
                // Their results cannot update treasury state.
                this.inFlight.clear();

                this.treasury = {};
                this.api = null;

                this.destroyed = true;

                return true;
            }
        }

        /*
        ==============================================
        DEFAULT INSTANCE
        ==============================================
        */

        const instance = new GovernanceTreasury();

        instance.GovernanceTreasury =
            GovernanceTreasury;

        instance.GovernanceTreasuryError =
            GovernanceTreasuryError;

        instance.VERSION = VERSION;

        return instance;
    }
);
