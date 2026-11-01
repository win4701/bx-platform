
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER API ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Unified Explorer API contract
- Backward-compatible module method resolution
- Input validation
- Safe pagination
- Dashboard aggregation
- Health reporting

====================================================
*/

const EventEmitter = require("events");

class ExplorerAPI extends EventEmitter {

    constructor(options = {}) {

        super();

        this.blocks = options.blocks || null;
        this.transactions = options.transactions || null;
        this.wallets = options.wallets || null;
        this.validators = options.validators || null;
        this.search = options.search || null;
        this.statistics = options.statistics || null;
        this.config = options.config || {};

        this.started = false;
        this.destroyed = false;

        this.versionNumber = "4.2.0";

        this.limits = {
            default: this._positiveInteger(
                this.config.PAGINATION?.DEFAULT_LIMIT,
                25
            ),

            maximum: this._positiveInteger(
                this.config.PAGINATION?.MAX_LIMIT,
                100
            ),

            maximumOffset: this._positiveInteger(
                this.config.PAGINATION?.MAX_OFFSET,
                100000
            )
        };

        if (this.limits.default > this.limits.maximum) {
            this.limits.default = this.limits.maximum;
        }
    }

    /*
    ====================================================
    INTERNAL VALIDATION
    ====================================================
    */

    _assertActive() {

        if (this.destroyed) {
            throw new Error("Explorer API has been destroyed");
        }
    }

    _positiveInteger(value, fallback) {

        const number = Number(value);

        if (
            !Number.isSafeInteger(number) ||
            number <= 0
        ) {
            return fallback;
        }

        return number;
    }

    _requiredString(value, field, maxLength = 256) {

        if (typeof value !== "string") {
            throw new TypeError(`${field} must be a string`);
        }

        const normalized = value.trim();

        if (!normalized) {
            throw new TypeError(`${field} is required`);
        }

        if (normalized.length > maxLength) {
            throw new RangeError(`${field} is too long`);
        }

        if (/[\u0000-\u001F\u007F]/.test(normalized)) {
            throw new TypeError(`${field} contains invalid characters`);
        }

        return normalized;
    }

    _pagination(limit, offset = 0) {

        const parsedLimit =
            limit === undefined
                ? this.limits.default
                : Number(limit);

        const parsedOffset =
            offset === undefined
                ? 0
                : Number(offset);

        if (
            !Number.isSafeInteger(parsedLimit) ||
            parsedLimit <= 0
        ) {
            throw new RangeError("Invalid pagination limit");
        }

        if (
            !Number.isSafeInteger(parsedOffset) ||
            parsedOffset < 0
        ) {
            throw new RangeError("Invalid pagination offset");
        }

        return {
            limit: Math.min(
                parsedLimit,
                this.limits.maximum
            ),

            offset: Math.min(
                parsedOffset,
                this.limits.maximumOffset
            )
        };
    }

    _method(module, candidates, moduleName) {

        if (!module) {
            throw new Error(`${moduleName} module is unavailable`);
        }

        for (const name of candidates) {

            if (typeof module[name] === "function") {
                return module[name].bind(module);
            }
        }

        throw new Error(
            `${moduleName} does not implement: ${candidates.join(" or ")}`
        );
    }

    async _call(module, candidates, args, moduleName) {

        this._assertActive();

        const method = this._method(
            module,
            candidates,
            moduleName
        );

        return await method(...args);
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

        this.started = true;

        this.emit("started", {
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

        this.emit("stopped", {
            timestamp: Date.now()
        });

        return true;
    }

    /*
    ====================================================
    BLOCKS
    ====================================================
    */

    async block(heightOrHash) {

        if (
            typeof heightOrHash !== "string" &&
            typeof heightOrHash !== "number"
        ) {
            throw new TypeError("Invalid block identifier");
        }

        if (
            typeof heightOrHash === "number" &&
            (
                !Number.isSafeInteger(heightOrHash) ||
                heightOrHash < 0
            )
        ) {
            throw new RangeError("Invalid block height");
        }

        if (typeof heightOrHash === "string") {

            heightOrHash = this._requiredString(
                heightOrHash,
                "block identifier"
            );
        }

        const method = this._method(
            this.blocks,
            ["get", "getBlock", "search"],
            "Blocks"
        );

        return await method(heightOrHash) ?? null;
    }

    async latestBlocks(limit, offset = 0) {

        const page = this._pagination(limit, offset);

        const method = this._method(
            this.blocks,
            ["latest", "latestBlocks"],
            "Blocks"
        );

        const result = await method(
            page.limit,
            page.offset
        );

        return Array.isArray(result) ? result : [];
    }

    async blockTransactions(height) {

        if (
            !Number.isSafeInteger(Number(height)) ||
            Number(height) < 0
        ) {
            throw new RangeError("Invalid block height");
        }

        return await this._call(
            this.blocks,
            ["transactions"],
            [Number(height)],
            "Blocks"
        );
    }

    /*
    ====================================================
    TRANSACTIONS
    ====================================================
    */

    async transaction(hash) {

        hash = this._requiredString(
            hash,
            "transaction hash"
        );

        const method = this._method(
            this.transactions,
            ["get", "getTransaction", "search"],
            "Transactions"
        );

        return await method(hash) ?? null;
    }

    async latestTransactions(limit, offset = 0) {

        const page = this._pagination(limit, offset);

        const method = this._method(
            this.transactions,
            ["latest", "latestTransactions"],
            "Transactions"
        );

        const result = await method(
            page.limit,
            page.offset
        );

        return Array.isArray(result) ? result : [];
    }

    async pendingTransactions(limit, offset = 0) {

        const page = this._pagination(limit, offset);

        const method = this._method(
            this.transactions,
            ["pending", "pendingTransactions"],
            "Transactions"
        );

        const result = await method(
            page.limit,
            page.offset
        );

        return Array.isArray(result) ? result : [];
    }

    async transactionStatus(hash) {

        hash = this._requiredString(
            hash,
            "transaction hash"
        );

        return await this._call(
            this.transactions,
            ["status"],
            [hash],
            "Transactions"
        );
    }

    async transactionConfirmations(hash) {

        hash = this._requiredString(
            hash,
            "transaction hash"
        );

        return await this._call(
            this.transactions,
            ["confirmations"],
            [hash],
            "Transactions"
        );
    }

    /*
    ====================================================
    WALLETS
    ====================================================
    */

    async wallet(address) {

        address = this._requiredString(
            address,
            "wallet address"
        );

        const method = this._method(
            this.wallets,
            ["get", "getWallet"],
            "Wallets"
        );

        return await method(address) ?? null;
    }

    async walletBalance(address) {

        address = this._requiredString(
            address,
            "wallet address"
        );

        return await this._call(
            this.wallets,
            ["balance"],
            [address],
            "Wallets"
        );
    }

    async walletTransactions(address, limit, offset = 0) {

        address = this._requiredString(
            address,
            "wallet address"
        );

        const page = this._pagination(limit, offset);

        const method = this._method(
            this.wallets,
            ["transactions", "walletTransactions"],
            "Wallets"
        );

        const result = await method(
            address,
            page.limit,
            page.offset
        );

        return Array.isArray(result) ? result : [];
    }

    async walletTokens(address) {

        address = this._requiredString(
            address,
            "wallet address"
        );

        const result = await this._call(
            this.wallets,
            ["tokens"],
            [address],
            "Wallets"
        );

        return Array.isArray(result) ? result : [];
    }

    /*
    ====================================================
    VALIDATORS
    ====================================================
    */

    async validator(address) {

        address = this._requiredString(
            address,
            "validator address"
        );

        const method = this._method(
            this.validators,
            ["get", "getValidator"],
            "Validators"
        );

        return await method(address) ?? null;
    }

    async validatorBlocks(address, limit, offset = 0) {

        address = this._requiredString(
            address,
            "validator address"
        );

        const page = this._pagination(limit, offset);

        const result = await this._call(
            this.validators,
            ["blocks"],
            [address, page.limit, page.offset],
            "Validators"
        );

        return Array.isArray(result) ? result : [];
    }

    async validatorRewards(address) {

        address = this._requiredString(
            address,
            "validator address"
        );

        return await this._call(
            this.validators,
            ["rewards"],
            [address],
            "Validators"
        );
    }

    async activeValidators(limit) {

        const page = this._pagination(limit);

        const method = this._method(
            this.validators,
            ["active", "activeValidators"],
            "Validators"
        );

        const result = await method(page.limit);

        return Array.isArray(result) ? result : [];
    }

    /*
    ====================================================
    SEARCH
    ====================================================
    */

    async find(query) {

        query = this._requiredString(
            query,
            "search query",
            512
        );

        return await this._call(
            this.search,
            ["search", "find"],
            [query],
            "Search"
        );
    }

    async suggestions(query) {

        query = this._requiredString(
            query,
            "search query",
            512
        );

        const result = await this._call(
            this.search,
            ["suggestions"],
            [query],
            "Search"
        );

        return Array.isArray(result) ? result : [];
    }

    /*
    ====================================================
    STATISTICS
    ====================================================
    */

    async statisticsOverview() {

        return await this._call(
            this.statistics,
            ["overview"],
            [],
            "Statistics"
        );
    }

    async statisticsSummary() {

        return await this._call(
            this.statistics,
            ["summary"],
            [],
            "Statistics"
        );
    }

    /*
    ====================================================
    DASHBOARD
    ====================================================
    */

    async dashboard() {

        this._assertActive();

        const results = await Promise.allSettled([

            this.latestBlocks(10),

            this.latestTransactions(10),

            this.statisticsSummary()

        ]);

        const errors = [];

        const read = (index, name, fallback) => {

            const result = results[index];

            if (result.status === "fulfilled") {
                return result.value;
            }

            errors.push({
                module: name,
                message: result.reason?.message || "Unknown error"
            });

            return fallback;
        };

        return {

            statistics: read(2, "statistics", null),

            latestBlocks: read(0, "blocks", []),

            latestTransactions: read(1, "transactions", []),

            partial: errors.length > 0,

            errors,

            generatedAt: Date.now()

        };
    }

    /*
    ====================================================
    ROUTES
    ====================================================
    */

    routes() {

        return [

            "/v1/block/:id",
            "/v1/blocks",
            "/v1/transaction/:hash",
            "/v1/transactions",
            "/v1/transactions/pending",
            "/v1/wallet/:address",
            "/v1/wallet/:address/balance",
            "/v1/wallet/:address/transactions",
            "/v1/wallet/:address/tokens",
            "/v1/validator/:address",
            "/v1/validator/:address/blocks",
            "/v1/validator/:address/rewards",
            "/v1/validators/active",
            "/v1/search",
            "/v1/search/suggestions",
            "/v1/statistics",
            "/v1/dashboard",
            "/health"

        ];
    }

    /*
    ====================================================
    VERSION
    ====================================================
    */

    version() {

        return {

            name: "BXS Explorer API",

            version: this.versionNumber,

            apiVersion: "v1"

        };
    }

    /*
    ====================================================
    MODULE STATUS
    ====================================================
    */

    modules() {

        return {

            blocks: Boolean(this.blocks),

            transactions: Boolean(this.transactions),

            wallets: Boolean(this.wallets),

            validators: Boolean(this.validators),

            search: Boolean(this.search),

            statistics: Boolean(this.statistics)

        };
    }

    /*
    ====================================================
    HEALTH
    ====================================================
    */

    health() {

        this._assertActive();

        const modules = this.modules();

        const missing = Object.entries(modules)
            .filter(([, available]) => !available)
            .map(([name]) => name);

        return {

            online: this.started && missing.length === 0,

            started: this.started,

            service: "explorer-api",

            version: this.versionNumber,

            modules,

            missingModules: missing,

            timestamp: Date.now()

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

        this.started = false;
        this.destroyed = true;

        this.removeAllListeners();

        this.blocks = null;
        this.transactions = null;
        this.wallets = null;
        this.validators = null;
        this.search = null;
        this.statistics = null;

        return true;
    }

}

module.exports = ExplorerAPI;
