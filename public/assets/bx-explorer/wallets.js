
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - WALLETS ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Wallet lookup
- Wallet balance
- Wallet transactions
- Token holdings
- Staking information
- NFTs
- Wallet search
- Rich list
- Wallet statistics
- Wallet summary

Compatibility:
- Preserves original public method names.
- Preserves original indexer method signatures.
- Cache contract: get(key), set(key, value).
- Does not assume an undocumented BXS address format.

Security:
- No private keys are accessed or stored.
- No wallet signing or transaction execution.
====================================================
*/

const VERSION = "4.2.0";

const DEFAULTS = Object.freeze({
    MAX_LIMIT: 1000,
    DEFAULT_TRANSACTION_LIMIT: 50,
    DEFAULT_RICH_LIST_LIMIT: 100,
    MAX_ADDRESS_LENGTH: 256,
    MAX_SEARCH_LENGTH: 256
});

class WalletExplorer {

    constructor(options = {}) {
        this.indexer = options.indexer || null;
        this.cache = options.cache || null;
        this.storage = options.storage || null;
        this.config = options.config || {};

        this.settings = {
            ...DEFAULTS,
            ...(this.config.WALLETS || {}),
            ...(options.settings || {})
        };

        this.started = false;
        this.destroyed = false;
        this.destroying = false;

        this.inflight = new Map();

        this.metrics = {
            walletLookups: 0,
            cacheHits: 0,
            cacheMisses: 0,
            cacheErrors: 0,
            indexerErrors: 0,
            transactionRequests: 0,
            tokenRequests: 0,
            stakingRequests: 0,
            nftRequests: 0,
            searchRequests: 0,
            richListRequests: 0,
            statisticsRequests: 0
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
            "MAX_LIMIT",
            "DEFAULT_TRANSACTION_LIMIT",
            "DEFAULT_RICH_LIST_LIMIT",
            "MAX_ADDRESS_LENGTH",
            "MAX_SEARCH_LENGTH"
        ]) {
            const value = this.settings[key];

            if (
                !Number.isSafeInteger(value) ||
                value < 1
            ) {
                throw new TypeError(
                    `Invalid wallet setting: ${key}`
                );
            }
        }

        if (
            this.settings.DEFAULT_TRANSACTION_LIMIT >
                this.settings.MAX_LIMIT ||
            this.settings.DEFAULT_RICH_LIST_LIMIT >
                this.settings.MAX_LIMIT
        ) {
            throw new RangeError(
                "Default wallet limits cannot exceed MAX_LIMIT"
            );
        }
    }

    _assertAvailable() {
        if (this.destroyed || this.destroying) {
            throw new Error(
                "WalletExplorer has been destroyed"
            );
        }
    }

    _requireIndexer(method) {
        this._assertAvailable();

        if (!this.indexer) {
            throw new Error(
                "Wallet indexer is not configured"
            );
        }

        if (typeof this.indexer[method] !== "function") {
            throw new Error(
                `Indexer method "${method}" is not available`
            );
        }
    }

    _validateAddress(address) {
        if (
            typeof address !== "string" ||
            address.length === 0 ||
            address.length > this.settings.MAX_ADDRESS_LENGTH ||
            address.trim() !== address
        ) {
            throw new TypeError(
                "Invalid wallet address"
            );
        }

        /*
         * BXS address validation must be implemented
         * against the official address specification.
         *
         * Wallet addresses and smart-contract addresses
         * are different address categories.
         *
         * This method intentionally does not infer
         * checksum, encoding or length rules.
         */

        return address;
    }

    _validateKeyword(keyword) {
        if (
            typeof keyword !== "string" ||
            keyword.trim().length === 0 ||
            keyword.length > this.settings.MAX_SEARCH_LENGTH
        ) {
            throw new TypeError(
                "Invalid wallet search keyword"
            );
        }

        return keyword.trim();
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

        if (!this.indexer) {
            throw new Error(
                "Wallet indexer is required"
            );
        }

        this.started = true;

        return true;
    }

    async stop() {
        if (this.destroyed) {
            return false;
        }

        this.started = false;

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
        if (
            !this.cache ||
            typeof this.cache.get !== "function"
        ) {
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
            await this.cache.set(key, value);

            return true;
        } catch (error) {
            this.metrics.cacheErrors++;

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

            return false;
        }
    }

    /*
    ==========================================
    INDEXER EXECUTION
    ==========================================
    */

    async _call(method, ...args) {
        this._requireIndexer(method);

        try {
            return await this.indexer[method](...args);
        } catch (error) {
            this.metrics.indexerErrors++;

            throw error;
        }
    }

    /*
    ==========================================
    WALLET
    ==========================================
    */

    async get(address, options = {}) {
        this._assertAvailable();

        this._validateAddress(address);

        this.metrics.walletLookups++;

        const cacheKey = `wallet:${address}`;

        if (!options.skipCache) {
            const cached = await this._cacheGet(cacheKey);

            if (cached !== null) {
                return cached;
            }
        }

        if (this.inflight.has(cacheKey)) {
            return this.inflight.get(cacheKey);
        }

        const operation = (async () => {
            try {
                const wallet = await this._call(
                    "wallet",
                    address
                );

                if (
                    wallet !== null &&
                    wallet !== undefined &&
                    !options.skipCache
                ) {
                    await this._cacheSet(
                        cacheKey,
                        wallet
                    );
                }

                return wallet ?? null;
            } finally {
                this.inflight.delete(cacheKey);
            }
        })();

        this.inflight.set(cacheKey, operation);

        return operation;
    }

    async invalidate(address) {
        this._assertAvailable();

        this._validateAddress(address);

        return this._cacheDelete(
            `wallet:${address}`
        );
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {
        const wallet = await this.get(address);

        if (!wallet) {
            return "0";
        }

        return wallet.balance ?? "0";
    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(address, limit = 50) {
        this._assertAvailable();

        this._validateAddress(address);

        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_TRANSACTION_LIMIT
        );

        this.metrics.transactionRequests++;

        const result = await this._call(
            "walletTransactions",
            address,
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens(address) {
        this._assertAvailable();

        this._validateAddress(address);

        this.metrics.tokenRequests++;

        const result = await this._call(
            "walletTokens",
            address
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    STAKING
    ==========================================
    */

    async staking(address) {
        this._assertAvailable();

        this._validateAddress(address);

        this.metrics.stakingRequests++;

        const result = await this._call(
            "walletStaking",
            address
        );

        return result ?? {};
    }

    /*
    ==========================================
    NFTS
    ==========================================
    */

    async nfts(address) {
        this._assertAvailable();

        this._validateAddress(address);

        this.metrics.nftRequests++;

        const result = await this._call(
            "walletNFTs",
            address
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(address) {
        return (
            await this.get(address)
        ) !== null;
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(keyword) {
        this._assertAvailable();

        const safeKeyword = this._validateKeyword(
            keyword
        );

        this.metrics.searchRequests++;

        const result = await this._call(
            "searchWallets",
            safeKeyword
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    RICH LIST
    ==========================================
    */

    async richList(limit = 100) {
        this._assertAvailable();

        const safeLimit = this._validateLimit(
            limit,
            this.settings.DEFAULT_RICH_LIST_LIMIT
        );

        this.metrics.richListRequests++;

        const result = await this._call(
            "richList",
            safeLimit
        );

        return Array.isArray(result)
            ? result
            : [];
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {
        this._assertAvailable();

        this.metrics.statisticsRequests++;

        const result = await this._call(
            "walletStatistics"
        );

        return result ?? {
            wallets: 0,
            active: 0,
            holders: 0,
            totalBalance: "0"
        };
    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary(address) {
        const wallet = await this.get(address);

        if (!wallet) {
            return null;
        }

        return {
            address: wallet.address,
            balance: wallet.balance,
            nonce: wallet.nonce,
            transactions: wallet.transactions ?? 0,
            tokens: wallet.tokens ?? 0,
            staking: wallet.staking ?? {},
            createdAt: wallet.createdAt
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        this._assertAvailable();

        return {
            online: Boolean(this.indexer),
            healthy: Boolean(this.indexer),
            service: "wallet-explorer",
            version: VERSION,
            started: this.started,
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

        const active = Array.from(
            this.inflight.values()
        );

        if (active.length > 0) {
            await Promise.allSettled(active);
        }

        this.inflight.clear();

        this.destroyed = true;
        this.destroying = false;

        /*
         * Injected indexer, storage and cache are not
         * destroyed because they may be shared by
         * other Explorer modules.
         */

        return true;
    }
}

WalletExplorer.VERSION = VERSION;

module.exports = WalletExplorer;
