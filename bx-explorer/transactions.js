
"use strict";

/*
====================================================
BXS NETWORK
TRANSACTION EXPLORER ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Transaction lookup
- Transaction status
- Confirmation calculation
- Pending transactions
- Address history
- Latest transactions
- Fee and volume analytics
- Search
- Health and lifecycle management

Compatibility:
- Preserves original public method names.
- Keeps original storage and mempool method signatures.
- Cache uses get(key), set(key, value), and
  optional delete(key).

Important:
- This module does not verify consensus finality.
- A blockHeight only indicates inclusion according
  to the storage adapter.
====================================================
*/

const EventEmitter = require("events");

const VERSION = "4.2.0";

const DEFAULTS = Object.freeze({
    CACHE_TTL: 30000,
    MAX_LIMIT: 1000,
    DEFAULT_LATEST_LIMIT: 50,
    DEFAULT_HISTORY_LIMIT: 100,
    MAX_HASH_LENGTH: 256,
    MAX_ADDRESS_LENGTH: 256,
    MAX_QUERY_LENGTH: 256
});

class TransactionsExplorer extends EventEmitter {

    constructor(options = {}) {
        super();

        this.storage = options.storage || null;
        this.mempool = options.mempool || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.settings = {
            ...DEFAULTS,
            ...(this.config.TRANSACTIONS || {}),
            ...(options.settings || {})
        };

        this.started = false;
        this.destroyed = false;
        this.destroying = false;

        this.inflight = new Map();
        this.cacheTimers = new Map();

        this.metrics = {
            lookups: 0,
            cacheHits: 0,
            cacheMisses: 0,
            cacheErrors: 0,
            storageErrors: 0,
            mempoolErrors: 0,
            analyticsRequests: 0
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
            "CACHE_TTL",
            "MAX_LIMIT",
            "DEFAULT_LATEST_LIMIT",
            "DEFAULT_HISTORY_LIMIT",
            "MAX_HASH_LENGTH",
            "MAX_ADDRESS_LENGTH",
            "MAX_QUERY_LENGTH"
        ]) {
            const value = this.settings[key];

            if (
                !Number.isSafeInteger(value) ||
                value < 0
            ) {
                throw new TypeError(
                    `Invalid transaction setting: ${key}`
                );
            }
        }

        if (
            this.settings.MAX_LIMIT < 1 ||
            this.settings.MAX_HASH_LENGTH < 1 ||
            this.settings.MAX_ADDRESS_LENGTH < 1 ||
            this.settings.MAX_QUERY_LENGTH < 1
        ) {
            throw new RangeError(
                "Transaction limits must be greater than zero"
            );
        }
    }

    _assertAvailable() {
        if (this.destroyed || this.destroying) {
            throw new Error(
                "TransactionsExplorer has been destroyed"
            );
        }
    }

    _requireStorage(method) {
        this._assertAvailable();

        if (!this.storage) {
            throw new Error(
                "Transaction storage is not configured"
            );
        }

        if (typeof this.storage[method] !== "function") {
            throw new Error(
                `Storage method "${method}" is not available`
            );
        }
    }

    _validateString(value, name, maxLength) {
        if (
            typeof value !== "string" ||
            value.length === 0 ||
            value.length > maxLength ||
            value.trim() !== value
        ) {
            throw new TypeError(
                `Invalid ${name}`
            );
        }

        return value;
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

    _toBigInt(value, fieldName) {
        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {
            return 0n;
        }

        try {
            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new TypeError(
                    `${fieldName} must not be an unsafe number`
                );
            }

            if (
                typeof value !== "string" &&
                typeof value !== "number" &&
                typeof value !== "bigint"
            ) {
                throw new TypeError(
                    `${fieldName} must be an integer`
                );
            }

            const result = BigInt(value);

            if (result < 0n) {
                throw new RangeError(
                    `${fieldName} cannot be negative`
                );
            }

            return result;
        } catch (error) {
            throw new TypeError(
                `Invalid ${fieldName}: ${error.message}`
            );
        }
    }

    _isConfirmed(tx) {
        return (
            tx &&
            tx.blockHeight !== undefined &&
            tx.blockHeight !== null
        );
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

        if (!this.storage) {
            throw new Error(
                "Transaction storage is required"
            );
        }

        this.started = true;

        this.emit("started", {
            version: VERSION,
            timestamp: Date.now()
        });

        return true;
    }

    async stop() {
        if (this.destroyed) {
            return false;
        }

        if (!this.started) {
            return true;
        }

        this.started = false;

        this.emit("stopped", {
            timestamp: Date.now()
        });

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
        if (!this.cache) {
            return null;
        }

        if (typeof this.cache.get !== "function") {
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

            this.emit("cacheError", {
                operation: "get",
                key,
                error
            });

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
            // Preserve the original two-argument cache contract.
            await this.cache.set(key, value);

            return true;
        } catch (error) {
            this.metrics.cacheErrors++;

            this.emit("cacheError", {
                operation: "set",
                key,
                error
            });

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

            this.emit("cacheError", {
                operation: "delete",
                key,
                error
            });

            return false;
        }
    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async getTransaction(hash, options = {}) {
        this._assertAvailable();

        this._validateString(
            hash,
            "transaction hash",
            this.settings.MAX_HASH_LENGTH
        );

        this.metrics.lookups++;

        const cacheKey = `tx:${hash}`;

        if (!options.skipCache) {
            const cached = await this._cacheGet(cacheKey);

            if (cached !== null) {
                return cached;
            }
        }

        if (this.inflight.has(cacheKey)) {
            return this.inflight.get(cacheKey);
        }

        this._requireStorage("getTransaction");

        const operation = (async () => {
            try {
                const transaction = await this.storage.getTransaction(hash);

                if (
                    transaction !== null &&
                    transaction !== undefined &&
                    !options.skipCache
                ) {
                    await this._cacheSet(
                        cacheKey,
                        transaction
                    );
                }

                this.emit("transactionLookup", {
                    hash,
                    found: Boolean(transaction),
                    timestamp: Date.now()
                });

                return transaction ?? null;
            } catch (error) {
                this.metrics.storageErrors++;

                this.emit("storageError", {
                    operation: "getTransaction",
                    hash,
                    error
                });

                throw error;
            } finally {
                this.inflight.delete(cacheKey);
            }
        })();

        this.inflight.set(cacheKey, operation);

        return operation;
    }

    async invalidateTransaction(hash) {
        this._assertAvailable();

        this._validateString(
            hash,
            "transaction hash",
            this.settings.MAX_HASH_LENGTH
        );

        return this._cacheDelete(`tx:${hash}`);
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(hash) {
        const tx = await this.getTransaction(hash);

        return tx !== null && tx !== undefined;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(hash) {
        const tx = await this.getTransaction(hash);

        if (!tx) {
            return "NOT_FOUND";
        }

        if (this._isConfirmed(tx)) {
            return "CONFIRMED";
        }

        return "PENDING";
    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    async confirmations(hash) {
        const tx = await this.getTransaction(hash);

        if (!tx || !this._isConfirmed(tx)) {
            return 0;
        }

        this._requireStorage("latestHeight");

        const blockHeight = this._toBigInt(
            tx.blockHeight,
            "blockHeight"
        );

        const latestHeight = this._toBigInt(
            await this.storage.latestHeight(),
            "latestHeight"
        );

        if (latestHeight < blockHeight) {
            return 0;
        }

        const count = latestHeight - blockHeight + 1n;

        // Preserve a numeric return value when safely representable.
        if (count <= BigInt(Number.MAX_SAFE_INTEGER)) {
            return Number(count);
        }

        return count.toString();
    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pendingTransactions() {
        this._assertAvailable();

        if (!this.mempool) {
            return [];
        }

        if (typeof this.mempool.pending !== "function") {
            throw new Error(
                "Mempool pending() method is not available"
            );
        }

        try {
            const result = await this.mempool.pending();

            return Array.isArray(result)
                ? result
                : [];
        } catch (error) {
            this.metrics.mempoolErrors++;

            this.emit("mempoolError", {
                operation: "pending",
                error
            });

            throw error;
        }
    }

    /*
    ==========================================
    ADDRESS HISTORY
    ==========================================
    */

    async addressTransactions(address, limit = 100) {
        this._validateString(
            address,
            "address",
            this.settings.MAX_ADDRESS_LENGTH
        );

        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_HISTORY_LIMIT
        );

        this._requireStorage("transactionsByAddress");

        const result = await this.storage.transactionsByAddress(
            address,
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    LATEST TRANSACTIONS
    ==========================================
    */

    async latestTransactions(limit = 50) {
        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_LATEST_LIMIT
        );

        this._requireStorage("latestTransactions");

        const result = await this.storage.latestTransactions(
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    FEES
    ==========================================
    */

    async averageFee(limit = 1000) {
        const txs = await this.latestTransactions(limit);

        if (txs.length === 0) {
            return "0";
        }

        let total = 0n;

        for (const tx of txs) {
            total += this._toBigInt(
                tx?.fee,
                "transaction fee"
            );
        }

        return (
            total / BigInt(txs.length)
        ).toString();
    }

    /*
    ==========================================
    VOLUME
    ==========================================
    */

    async totalVolume(limit = 1000) {
        const txs = await this.latestTransactions(limit);

        let volume = 0n;

        for (const tx of txs) {
            volume += this._toBigInt(
                tx?.amount,
                "transaction amount"
            );
        }

        return volume.toString();
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(query) {
        this._validateString(
            query,
            "search query",
            this.settings.MAX_QUERY_LENGTH
        );

        return this.getTransaction(query);
    }

    /*
    ==========================================
    ANALYTICS
    ==========================================
    */

    async analytics() {
        this._assertAvailable();

        this.metrics.analyticsRequests++;

        const latest = await this.latestTransactions(1000);

        let confirmed = 0;
        let pending = 0;

        for (const tx of latest) {
            if (this._isConfirmed(tx)) {
                confirmed++;
            } else {
                pending++;
            }
        }

        const [averageFee, volume] = await Promise.all([
            this.averageFee(),
            this.totalVolume()
        ]);

        const result = {
            confirmed,
            pending,
            total: latest.length,
            averageFee,
            volume,
            timestamp: Date.now()
        };

        this.emit("analytics", result);

        return result;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {
        const [averageFee, volume] = await Promise.all([
            this.averageFee(),
            this.totalVolume()
        ]);

        return {
            averageFee,
            volume,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {
        this._assertAvailable();

        let pending = 0;
        let mempoolHealthy = true;
        let mempoolError = null;

        if (this.mempool) {
            try {
                pending = (
                    await this.pendingTransactions()
                ).length;
            } catch (error) {
                mempoolHealthy = false;
                mempoolError = error.message;
            }
        }

        return {
            online: Boolean(this.storage),
            healthy: Boolean(this.storage) && mempoolHealthy,
            service: "transactions-explorer",
            version: VERSION,
            started: this.started,
            pending,
            mempoolHealthy,
            mempoolError,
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

        // Wait for active lookups to settle.
        const active = Array.from(this.inflight.values());

        if (active.length > 0) {
            await Promise.allSettled(active);
        }

        this.inflight.clear();

        for (const timer of this.cacheTimers.values()) {
            clearTimeout(timer);
        }

        this.cacheTimers.clear();

        this.destroyed = true;
        this.destroying = false;

        this.emit("destroyed", {
            timestamp: Date.now()
        });

        this.removeAllListeners();

        // Injected storage, cache, and mempool are not owned here.
        return true;
    }
}

TransactionsExplorer.VERSION = VERSION;

module.exports = TransactionsExplorer;
