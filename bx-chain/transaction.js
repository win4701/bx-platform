
"use strict";

/**
 * BXS NETWORK
 * BX-CHAIN TRANSACTION MANAGER
 * Version: 4.2.0
 *
 * Features:
 * - Transaction normalization
 * - ChainAPI integration
 * - Bounded LRU cache
 * - Request deduplication
 * - Stale request protection
 * - Submission concurrency protection
 * - BigInt-safe financial values
 * - State subscriptions
 * - CommonJS + Browser compatible
 */

class ChainTransaction {
    static VERSION = "4.2.1";

    // ==============================================
    // STATE
    // ==============================================

    static cache = new Map();
    static transactions = [];

    static loading = false;
    static submitting = false;

    static error = null;
    static lastUpdated = null;

    static listeners = new Set();

    // ==============================================
    // CONFIGURATION
    // ==============================================

    static maxCacheSize = 2000;

    // ==============================================
    // INTERNAL CONCURRENCY
    // ==============================================

    static _loadPromise = null;
    static _loadSequence = 0;
    static _activeLoads = 0;

    static _getPromises = new Map();
    static _submitPromise = null;

    static _stateGeneration = 0;

    // ==============================================
    // API
    // ==============================================

    static API() {
        const api =
            typeof window !== "undefined"
                ? window.ChainAPI
                : typeof globalThis !== "undefined"
                    ? globalThis.ChainAPI
                    : null;

        if (!api || typeof api !== "object") {
            throw new Error(
                "ChainAPI is not initialized"
            );
        }

        return api;
    }

    static _assertMethod(api, method) {
        if (
            !api ||
            typeof api[method] !== "function"
        ) {
            throw new Error(
                `ChainAPI must implement ${method}()`
            );
        }
    }

    // ==============================================
    // UTILITIES
    // ==============================================

    static isObject(value) {
        return (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        );
    }

    static toNumber(value) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return null;
        }

        if (
            typeof value === "string" &&
            !/^\d+$/.test(value.trim())
        ) {
            return null;
        }

        const number = Number(value);

        if (
            !Number.isSafeInteger(number) ||
            number < 0
        ) {
            return null;
        }

        return number;
    }

    static normalizeIdentifier(value) {
        if (
            typeof value !== "string" &&
            typeof value !== "number"
        ) {
            return null;
        }

        const result = String(value).trim();

        return result.length > 0
            ? result
            : null;
    }

    static normalizeFinancialValue(value) {
        if (
            value === null ||
            value === undefined
        ) {
            return null;
        }

        if (
            typeof value === "string" ||
            typeof value === "number" ||
            typeof value === "bigint"
        ) {
            return value;
        }

        return value;
    }

    // ==============================================
    // EVENTS
    // ==============================================

    static subscribe(listener) {
        if (typeof listener !== "function") {
            throw new TypeError(
                "Listener must be a function"
            );
        }

        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    }

    static emit() {
        const state = this.getState();

        for (const listener of [...this.listeners]) {
            try {
                listener(state);
            } catch (error) {
                if (typeof console !== "undefined") {
                    console.error(
                        "[ChainTransaction] Listener error:",
                        error
                    );
                }
            }
        }
    }

    // ==============================================
    // STATE ACCESS
    // ==============================================

    static getState() {
        return {
            version: this.VERSION,

            transactions: [...this.transactions],

            loading: this.loading,
            submitting: this.submitting,

            error: this.error,
            lastUpdated: this.lastUpdated,

            cachedTransactions: this.cache.size
        };
    }

    static getAll() {
        return [...this.transactions];
    }

    static getCount() {
        return this.transactions.length;
    }

    static getLastUpdated() {
        return this.lastUpdated;
    }

    static getError() {
        return this.error;
    }

    static isLoading() {
        return this.loading;
    }

    static isSubmitting() {
        return this.submitting;
    }

    // ==============================================
    // RESPONSE UNWRAPPING
    // ==============================================

    static unwrapTransaction(response) {
        if (!this.isObject(response)) {
            return response;
        }

        if (this.isObject(response.transaction)) {
            return response.transaction;
        }

        if (this.isObject(response.data)) {
            if (this.isObject(response.data.transaction)) {
                return response.data.transaction;
            }

            return response.data;
        }

        return response;
    }

    // ==============================================
    // NORMALIZATION
    // ==============================================

    static normalize(transaction) {
        if (!this.isObject(transaction)) {
            throw new TypeError(
                "Invalid transaction data"
            );
        }

        const source = this.unwrapTransaction(transaction);

        if (!this.isObject(source)) {
            throw new TypeError(
                "Transaction payload is invalid"
            );
        }

        const hash = this.normalizeIdentifier(
            source.hash ??
            source.transactionHash ??
            source.txHash ??
            source.txid ??
            source.id ??
            null
        );

        return {
            ...source,

            hash,

            from:
                source.from ??
                source.sender ??
                source.fromAddress ??
                null,

            to:
                source.to ??
                source.recipient ??
                source.toAddress ??
                null,

            // Never convert financial values to Number.
            value: this.normalizeFinancialValue(
                source.value ??
                source.amount ??
                null
            ),

            fee: this.normalizeFinancialValue(
                source.fee ??
                source.gasFee ??
                null
            ),

            nonce: this.toNumber(source.nonce),

            gasLimit: this.toNumber(source.gasLimit),

            gasUsed: this.toNumber(source.gasUsed),

            blockHeight: this.toNumber(
                source.blockHeight ??
                source.blockNumber ??
                source.height
            ),

            timestamp:
                source.timestamp ??
                source.time ??
                null,

            status:
                source.status ??
                "unknown"
        };
    }

    // ==============================================
    // RESPONSE PARSING
    // ==============================================

    static extractList(response) {
        if (Array.isArray(response)) {
            return response;
        }

        if (!this.isObject(response)) {
            return [];
        }

        const containers = [
            response,
            response.data,
            response.result,
            response.result?.data
        ];

        for (const container of containers) {
            if (!this.isObject(container)) {
                continue;
            }

            for (const key of [
                "transactions",
                "items",
                "results"
            ]) {
                if (Array.isArray(container[key])) {
                    return container[key];
                }
            }
        }

        if (Array.isArray(response.data)) {
            return response.data;
        }

        return [];
    }

    // ==============================================
    // CACHE
    // ==============================================

    static _cacheKey(hash) {
        return `tx:${String(hash)}`;
    }

    static _touchCache(key, transaction) {
        this.cache.delete(key);
        this.cache.set(key, transaction);
    }

    static _trimCache() {
        while (this.cache.size > this.maxCacheSize) {
            const oldestKey =
                this.cache.keys().next().value;

            if (oldestKey === undefined) {
                break;
            }

            this.cache.delete(oldestKey);
        }
    }

    static cacheTransaction(transaction) {
        const normalized = this.normalize(transaction);

        const identifier = this.normalizeIdentifier(
            normalized.hash
        );

        if (identifier !== null) {
            normalized.hash = identifier;

            const key = this._cacheKey(identifier);

            this._touchCache(key, normalized);

            this._trimCache();
        }

        return normalized;
    }

    static getCached(hash) {
        const identifier = this.normalizeIdentifier(hash);

        if (identifier === null) {
            return null;
        }

        const key = this._cacheKey(identifier);

        if (!this.cache.has(key)) {
            return null;
        }

        const transaction = this.cache.get(key);

        this._touchCache(key, transaction);

        return transaction;
    }

    static setCacheLimit(limit) {
        const normalized = this.toNumber(limit);

        if (
            normalized === null ||
            normalized < 1 ||
            normalized > 100000
        ) {
            throw new RangeError(
                "Cache limit must be between 1 and 100000"
            );
        }

        this.maxCacheSize = normalized;

        this._trimCache();

        return this.maxCacheSize;
    }

    // ==============================================
    // LOAD TRANSACTIONS
    // ==============================================

    static async load(options = {}) {
        if (!this.isObject(options)) {
            throw new TypeError(
                "Load options must be an object"
            );
        }

        if (
            this._loadPromise &&
            options.force !== true
        ) {
            return this._loadPromise;
        }

        const sequence = ++this._loadSequence;
        const generation = this._stateGeneration;

        this._activeLoads++;

        this.loading = true;
        this.error = null;

        this.emit();

        let request;

        request = (async () => {
            try {
                const api = this.API();

                this._assertMethod(
                    api,
                    "getTransactions"
                );

                const response = await api.getTransactions(
                    options
                );

                const result = this.extractList(response);

                const normalized = [];

                for (const transaction of result) {
                    try {
                        normalized.push(
                            this.cacheTransaction(transaction)
                        );
                    } catch (error) {
                        // Do not silently accept malformed entries.
                        // Keep valid transactions and report the issue.
                        if (generation === this._stateGeneration) {
                            this.error = error;
                        }
                    }
                }

                if (
                    sequence === this._loadSequence &&
                    generation === this._stateGeneration
                ) {
                    this.transactions = normalized;

                    this.lastUpdated =
                        new Date().toISOString();
                }

                return [...normalized];
            } catch (error) {
                if (
                    sequence === this._loadSequence &&
                    generation === this._stateGeneration
                ) {
                    this.error = error;
                }

                throw error;
            } finally {
                this._activeLoads = Math.max(
                    0,
                    this._activeLoads - 1
                );

                this.loading = this._activeLoads > 0;

                if (this._loadPromise === request) {
                    this._loadPromise = null;
                }

                this.emit();
            }
        })();

        this._loadPromise = request;

        return request;
    }

    static async refresh(options = {}) {
        return this.load({
            ...options,
            force: true
        });
    }

    // ==============================================
    // GET TRANSACTION
    // ==============================================

    static async get(hash, options = {}) {
        const identifier = this.normalizeIdentifier(hash);

        if (identifier === null) {
            throw new TypeError(
                "Transaction hash is required"
            );
        }

        if (!this.isObject(options)) {
            throw new TypeError(
                "Get options must be an object"
            );
        }

        if (options.force !== true) {
            const cached = this.getCached(identifier);

            if (cached) {
                return cached;
            }

            if (this._getPromises.has(identifier)) {
                return this._getPromises.get(identifier);
            }
        }

        const api = this.API();

        this._assertMethod(api, "getTransaction");

        let request;

        request = (async () => {
            try {
                const response = await api.getTransaction(
                    identifier,
                    options
                );

                if (!this.isObject(response)) {
                    throw new TypeError(
                        "ChainAPI returned an invalid transaction response"
                    );
                }

                return this.cacheTransaction(response);
            } finally {
                if (
                    this._getPromises.get(identifier) === request
                ) {
                    this._getPromises.delete(identifier);
                }
            }
        })();

        if (options.force !== true) {
            this._getPromises.set(identifier, request);
        }

        return request;
    }

    // ==============================================
    // SUBMIT TRANSACTION
    // ==============================================

    static async submit(transaction) {
        if (!this.isObject(transaction)) {
            throw new TypeError(
                "Transaction payload must be an object"
            );
        }

        if (this._submitPromise) {
            throw new Error(
                "A transaction submission is already in progress"
            );
        }

        const generation = this._stateGeneration;

        this.submitting = true;
        this.error = null;

        this.emit();

        let request;

        request = (async () => {
            try {
                const api = this.API();

                this._assertMethod(
                    api,
                    "submitTransaction"
                );

                const response = await api.submitTransaction(
                    transaction
                );

                if (this.isObject(response)) {
                    const payload = this.unwrapTransaction(response);

                    if (this.isObject(payload)) {
                        const identifier =
                            payload.hash ??
                            payload.transactionHash ??
                            payload.txHash ??
                            payload.txid ??
                            payload.id ??
                            null;

                        if (identifier !== null) {
                            this.cacheTransaction(payload);
                        }
                    }
                }

                return response;
            } catch (error) {
                if (generation === this._stateGeneration) {
                    this.error = error;
                }

                throw error;
            } finally {
                if (this._submitPromise === request) {
                    this._submitPromise = null;

                    if (generation === this._stateGeneration) {
                        this.submitting = false;
                        this.emit();
                    }
                }
            }
        })();

        this._submitPromise = request;

        return request;
    }

    // ==============================================
    // FILTER BY STATUS
    // ==============================================

    static getByStatus(status) {
        if (
            typeof status !== "string" ||
            !status.trim()
        ) {
            throw new TypeError(
                "Transaction status is required"
            );
        }

        const normalizedStatus =
            status.trim().toLowerCase();

        return this.transactions.filter(
            transaction =>
                String(transaction.status).toLowerCase() ===
                normalizedStatus
        );
    }

    // ==============================================
    // FILTER BY ADDRESS
    // ==============================================

    static getByAddress(address) {
        if (
            typeof address !== "string" ||
            !address.trim()
        ) {
            throw new TypeError(
                "Address is required"
            );
        }

        const normalizedAddress =
            address.trim().toLowerCase();

        return this.transactions.filter(transaction => {
            const from = String(
                transaction.from ?? ""
            ).toLowerCase();

            const to = String(
                transaction.to ?? ""
            ).toLowerCase();

            return (
                from === normalizedAddress ||
                to === normalizedAddress
            );
        });
    }

    // ==============================================
    // FILTER BY BLOCK HEIGHT
    // ==============================================

    static getByBlockHeight(height) {
        const normalizedHeight = this.toNumber(height);

        if (normalizedHeight === null) {
            throw new TypeError(
                "A valid safe block height is required"
            );
        }

        return this.transactions.filter(
            transaction =>
                transaction.blockHeight === normalizedHeight
        );
    }

    // ==============================================
    // CACHE CLEAR
    // ==============================================

    static clearCache() {
        this.cache.clear();

        this.transactions = [];

        this.lastUpdated = null;
        this.error = null;

        this.emit();
    }

    // ==============================================
    // RESET
    // ==============================================

    static reset() {
        // Invalidate results from all previous requests.
        this._stateGeneration++;
        this._loadSequence++;

        this.cache.clear();

        this.transactions = [];

        // Do not reset _activeLoads here.
        // Existing requests may still be running.
        // Their finally handlers will decrement it safely.
        this.loading = this._activeLoads > 0;

        this.submitting = false;

        this.error = null;
        this.lastUpdated = null;

        this._loadPromise = null;
        this._submitPromise = null;

        // Existing get requests cannot be cancelled.
        // Clear the map so new requests do not reuse old promises.
        this._getPromises.clear();

        this.emit();

        return true;
    }
}

// ==============================================
// BROWSER EXPORT
// ==============================================

if (typeof window !== "undefined") {
    window.ChainTransaction = ChainTransaction;
}

// ==============================================
// COMMONJS EXPORT
// ==============================================

if (
    typeof module !== "undefined" &&
    module.exports
) {
    module.exports = ChainTransaction;
}
