
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY TRANSACTION
Version: 4.2.0
====================================================

Features:
- Transaction lifecycle management
- Create / Update / Delete
- Approve / Reject / Execute
- Transaction history and statistics
- API dependency injection
- Response normalization
- Metrics and lifecycle management

Compatibility:
- Preserves V3 methods and API routes
- Does not assume transaction status values
- Does not assume monetary units or decimals
====================================================
*/

(function (root, factory) {
    const api = factory();

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }

    if (root) {
        root.GovernanceTreasuryTransaction = api;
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
                        key === "prototype" ||
                        key === "constructor"
                    ) {
                        continue;
                    }

                    result[key] = clone(item);
                }

                return result;
            }

            return value;
        }

        class TreasuryTransactionError extends Error {
            constructor(message, code = "TREASURY_TRANSACTION_ERROR", details = null) {
                super(message);

                this.name = "TreasuryTransactionError";
                this.code = code;
                this.details = details;
            }
        }

        class GovernanceTreasuryTransaction {

            constructor(options = {}) {
                if (!isObject(options)) {
                    throw new TypeError(
                        "Transaction options must be an object"
                    );
                }

                this.transactions = [];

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
                    gets: 0,
                    creates: 0,
                    updates: 0,
                    deletes: 0,
                    approvals: 0,
                    rejections: 0,
                    executions: 0,
                    historyReads: 0,
                    statisticsReads: 0,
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
                    throw new TreasuryTransactionError(
                        "Treasury transaction module has been destroyed",
                        "MODULE_DESTROYED"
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
                        // Try the browser global below.
                    }
                }

                if (
                    typeof globalThis !== "undefined" &&
                    globalThis.GovernanceAPI
                ) {
                    this.api = globalThis.GovernanceAPI;
                    return this.api;
                }

                throw new TreasuryTransactionError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            _assertAPI() {
                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new TreasuryTransactionError(
                        "GovernanceAPI.request is not available",
                        "API_METHOD_UNAVAILABLE"
                    );
                }

                return api;
            }

            _validateId(id) {
                if (
                    id === undefined ||
                    id === null ||
                    (typeof id !== "string" && typeof id !== "number")
                ) {
                    throw new TreasuryTransactionError(
                        "Transaction ID must be a string or number",
                        "INVALID_TRANSACTION_ID"
                    );
                }

                const value = String(id);

                if (
                    value.trim() === "" ||
                    value.length > 256 ||
                    /[\u0000-\u001F\u007F]/.test(value)
                ) {
                    throw new TreasuryTransactionError(
                        "Transaction ID is invalid",
                        "INVALID_TRANSACTION_ID"
                    );
                }

                return value;
            }

            _encodeId(id) {
                return encodeURIComponent(this._validateId(id));
            }

            _validateData(data, label = "Transaction data") {
                if (!isObject(data)) {
                    throw new TreasuryTransactionError(
                        `${label} must be an object`,
                        "INVALID_TRANSACTION_DATA"
                    );
                }

                return data;
            }

            _normalizeTransaction(response) {
                if (response === undefined || response === null) {
                    if (this.config.strictResponses) {
                        throw new TreasuryTransactionError(
                            "Transaction response is empty",
                            "INVALID_TRANSACTION_RESPONSE"
                        );
                    }

                    return response;
                }

                if (
                    isObject(response) &&
                    hasOwn(response, "data") &&
                    isObject(response.data)
                ) {
                    return clone(response.data);
                }

                return clone(response);
            }

            _normalizeList(response, key = "transactions") {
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

                    throw new TreasuryTransactionError(
                        `Invalid ${key} response`,
                        "INVALID_TRANSACTION_LIST"
                    );
                }

                if (data.length > this.config.maxCollectionSize) {
                    throw new TreasuryTransactionError(
                        `${key} exceeds the configured limit`,
                        "COLLECTION_LIMIT_EXCEEDED",
                        {
                            limit: this.config.maxCollectionSize,
                            received: data.length
                        }
                    );
                }

                return clone(data);
            }

            _updateLocal(id, transaction) {
                const normalizedId = String(id);

                const index = this.transactions.findIndex(item =>
                    item &&
                    String(item.id ?? item.transactionId ?? "") === normalizedId
                );

                if (index === -1) {
                    this.transactions.push(clone(transaction));
                } else {
                    this.transactions[index] = clone(transaction);
                }
            }

            _removeLocal(id) {
                const normalizedId = String(id);

                this.transactions = this.transactions.filter(item =>
                    !item ||
                    String(item.id ?? item.transactionId ?? "") !== normalizedId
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

            async _request(method, path, body, options) {
                const api = this._assertAPI();

                return api.request(
                    method,
                    path,
                    body,
                    options
                );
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

            _timestamp() {
                this.metrics.lastUpdated =
                    new Date().toISOString();
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            async start() {
                this._assertActive();

                this._assertAPI();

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
                            "/treasury/transactions",
                            undefined,
                            options
                        );

                        this.transactions = this._normalizeList(
                            response,
                            "transactions"
                        );

                        this.metrics.loads += 1;

                        this._timestamp();

                        return this.list();
                    })
                );
            }

            /*
            ==========================================
            LIST
            ==========================================
            */

            list() {
                this._assertActive();

                return clone(this.transactions);
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {
                return this._run("get", async () => {
                    const transactionId = this._encodeId(id);

                    const response = await this._request(
                        "GET",
                        `/treasury/transactions/${transactionId}`,
                        undefined,
                        options
                    );

                    this.metrics.gets += 1;

                    return this._normalizeTransaction(response);
                });
            }

            /*
            ==========================================
            CREATE
            ==========================================
            */

            async create(data = {}, options = {}) {
                return this._run("create", async () => {
                    this._validateData(data);

                    const response = await this._request(
                        "POST",
                        "/treasury/transactions",
                        data,
                        options
                    );

                    const result = this._normalizeTransaction(response);

                    if (isObject(result)) {
                        const id = result.id ?? result.transactionId;

                        if (id !== undefined && id !== null) {
                            this._updateLocal(id, result);
                        }
                    }

                    this.metrics.creates += 1;

                    this._timestamp();

                    return result;
                });
            }

            /*
            ==========================================
            UPDATE
            ==========================================
            */

            async update(id, data = {}, options = {}) {
                return this._run("update", async () => {
                    const transactionId = this._encodeId(id);

                    this._validateData(data);

                    const response = await this._request(
                        "PUT",
                        `/treasury/transactions/${transactionId}`,
                        data,
                        options
                    );

                    const result = this._normalizeTransaction(response);

                    if (isObject(result)) {
                        this._updateLocal(
                            id,
                            result
                        );
                    }

                    this.metrics.updates += 1;

                    this._timestamp();

                    return result;
                });
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {
                return this._run("delete", async () => {
                    const transactionId = this._encodeId(id);

                    const response = await this._request(
                        "DELETE",
                        `/treasury/transactions/${transactionId}`,
                        undefined,
                        options
                    );

                    // Update local state only after API success.
                    this._removeLocal(id);

                    this.metrics.deletes += 1;

                    this._timestamp();

                    return response;
                });
            }

            /*
            ==========================================
            APPROVE
            ==========================================
            */

            async approve(id, options = {}) {
                return this._run("approve", async () => {
                    const transactionId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/treasury/transactions/${transactionId}/approve`,
                        undefined,
                        options
                    );

                    this.metrics.approvals += 1;

                    this._timestamp();

                    return this._normalizeTransaction(response);
                });
            }

            /*
            ==========================================
            REJECT
            ==========================================
            */

            async reject(id, options = {}) {
                return this._run("reject", async () => {
                    const transactionId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/treasury/transactions/${transactionId}/reject`,
                        undefined,
                        options
                    );

                    this.metrics.rejections += 1;

                    this._timestamp();

                    return this._normalizeTransaction(response);
                });
            }

            /*
            ==========================================
            EXECUTE
            ==========================================
            */

            async execute(id, options = {}) {
                return this._run("execute", async () => {
                    const transactionId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/treasury/transactions/${transactionId}/execute`,
                        undefined,
                        options
                    );

                    this.metrics.executions += 1;

                    this._timestamp();

                    return this._normalizeTransaction(response);
                });
            }

            /*
            ==========================================
            HISTORY
            ==========================================
            */

            async history(options = {}) {
                return this._run("history", async () => {
                    const response = await this._request(
                        "GET",
                        "/treasury/transactions/history",
                        undefined,
                        options
                    );

                    const result = this._normalizeList(
                        response,
                        "history"
                    );

                    this.metrics.historyReads += 1;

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
                        "/treasury/transactions/statistics",
                        undefined,
                        options
                    );

                    if (!isObject(response)) {
                        throw new TreasuryTransactionError(
                            "Invalid transaction statistics response",
                            "INVALID_STATISTICS_RESPONSE"
                        );
                    }

                    this.metrics.statisticsReads += 1;

                    return clone(response);
                });
            }

            /*
            ==========================================
            COUNT
            ==========================================
            */

            count() {
                this._assertActive();

                return this.transactions.length;
            }

            /*
            ==========================================
            FIND
            ==========================================
            */

            find(id) {
                this._assertActive();

                const transactionId = this._validateId(id);

                const transaction = this.transactions.find(item =>
                    item &&
                    String(item.id ?? item.transactionId ?? "") === transactionId
                );

                return transaction ? clone(transaction) : null;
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
                    transactions: this.list(),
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
            METRICS
            ==========================================
            */

            getStats() {
                this._assertActive();

                return {
                    ...clone(this.metrics),
                    count: this.transactions.length,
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
                    module: "treasury.transaction",
                    version: VERSION,
                    online: !this.destroyed,
                    healthy: !this.destroyed,
                    started: this.started,
                    transactions: this.transactions.length,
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

                // In-flight HTTP requests are not cancelled here.
                // Pass AbortSignal through API options when supported.
                this.inFlight.clear();

                this.transactions = [];
                this.api = null;

                this.destroyed = true;

                return true;
            }
        }

        const instance = new GovernanceTreasuryTransaction();

        instance.GovernanceTreasuryTransaction =
            GovernanceTreasuryTransaction;

        instance.TreasuryTransactionError =
            TreasuryTransactionError;

        instance.VERSION = VERSION;

        return instance;
    }
);
