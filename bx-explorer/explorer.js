
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER ENGINE
Version: 4.2.0
====================================================

Features:
- Unified Explorer Engine
- Module dependency validation
- Safe lifecycle management
- Dashboard aggregation
- Partial failure reporting
- Backward-compatible APIs
- Health monitoring
- Request metrics
- Optional module support
- Safe shutdown

====================================================
*/

const EventEmitter = require("events");

class ExplorerEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.versionNumber = "4.2.0";

        /*
        ====================================================
        CORE MODULES
        ====================================================
        */

        this.blocks = options.blocks || null;

        this.transactions = options.transactions || null;

        this.validators = options.validators || null;

        this.wallets = options.wallets || null;

        this.search = options.search || null;

        this.stats =
            options.stats ||
            options.statistics ||
            null;

        /*
        ====================================================
        OPTIONAL MODULES
        ====================================================
        */

        this.tokens = options.tokens || null;

        this.mempool = options.mempool || null;

        this.treasury = options.treasury || null;

        this.bridge = options.bridge || null;

        this.api = options.api || null;

        /*
        ====================================================
        CONFIGURATION
        ====================================================
        */

        this.config = options.config || {};

        this.strictMode =
            this.config.SECURITY?.STRICT_MODE !== false;

        this.enabled =
            this.config.ENABLED !== false;

        this.started = false;

        this.destroyed = false;

        this.startPromise = null;

        this.stopPromise = null;

        this.destroyPromise = null;

        this.metrics = {

            requests: 0,

            errors: 0,

            successfulRequests: 0,

            dashboardRequests: 0,

            startedAt: null,

            lastRequestAt: null,

            lastErrorAt: null

        };

        this.activeOperations = new Set();

        /*
        ====================================================
        MODULE DEFINITIONS
        ====================================================
        */

        this.moduleNames = [

            "blocks",

            "transactions",

            "validators",

            "wallets",

            "search",

            "stats",

            "tokens",

            "mempool",

            "treasury",

            "bridge",

            "api"

        ];

    }

    /*
    ====================================================
    INTERNAL VALIDATION
    ====================================================
    */

    _assertActive() {

        if (this.destroyed) {

            throw new Error(
                "Explorer Engine has been destroyed"
            );
        }
    }

    _assertStarted() {

        this._assertActive();

        if (!this.started) {

            throw new Error(
                "Explorer Engine is not started"
            );
        }
    }

    _module(name, required = true) {

        this._assertActive();

        const module = this[name];

        if (!module && required) {

            throw new Error(
                `Explorer module is unavailable: ${name}`
            );
        }

        return module || null;
    }

    _method(module, names, moduleName) {

        if (!module) {

            throw new Error(
                `${moduleName} module is unavailable`
            );
        }

        for (const name of names) {

            if (typeof module[name] === "function") {

                return module[name].bind(module);
            }
        }

        throw new Error(
            `${moduleName} method not implemented: ${names.join(" or ")}`
        );
    }

    _recordSuccess() {

        this.metrics.requests++;

        this.metrics.successfulRequests++;

        this.metrics.lastRequestAt = Date.now();
    }

    _recordError(error, operation) {

        this.metrics.requests++;

        this.metrics.errors++;

        this.metrics.lastRequestAt = Date.now();

        this.metrics.lastErrorAt = Date.now();

        this.emit("operation:error", {

            operation,

            message: error?.message || "Unknown error",

            timestamp: Date.now()

        });
    }

    /*
    ====================================================
    SAFE MODULE CALL
    ====================================================
    */

    async _call(
        moduleName,
        methods,
        args = [],
        options = {}
    ) {

        this._assertStarted();

        const module = this._module(
            moduleName,
            options.required !== false
        );

        if (!module) {

            return options.fallback ?? null;
        }

        const method = this._method(
            module,
            methods,
            moduleName
        );

        const operation = {

            module: moduleName,

            method: methods[0],

            startedAt: Date.now()

        };

        this.activeOperations.add(operation);

        try {

            const result = await method(...args);

            this._recordSuccess();

            return result;

        } catch (error) {

            this._recordError(
                error,
                `${moduleName}.${methods[0]}`
            );

            throw error;

        } finally {

            this.activeOperations.delete(operation);
        }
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

        if (this.startPromise) {

            return this.startPromise;
        }

        this.startPromise = this._startInternal();

        try {

            return await this.startPromise;

        } finally {

            this.startPromise = null;
        }
    }

    async _startInternal() {

        this._assertActive();

        if (!this.enabled) {

            throw new Error(
                "Explorer Engine is disabled by configuration"
            );
        }

        const requiredModules = [

            "blocks",

            "transactions",

            "validators",

            "wallets",

            "search",

            "stats"

        ];

        const missing = requiredModules.filter(
            name => !this[name]
        );

        if (
            this.strictMode &&
            missing.length > 0
        ) {

            throw new Error(
                `Missing required Explorer modules: ${missing.join(", ")}`
            );
        }

        this.started = true;

        this.metrics.startedAt = Date.now();

        this.emit("explorer.started", {

            version: this.versionNumber,

            modules: this.modules(),

            timestamp: Date.now()

        });

        return true;
    }

    async stop() {

        this._assertActive();

        if (!this.started) {

            return true;
        }

        if (this.stopPromise) {

            return this.stopPromise;
        }

        this.stopPromise = this._stopInternal();

        try {

            return await this.stopPromise;

        } finally {

            this.stopPromise = null;
        }
    }

    async _stopInternal() {

        this.started = false;

        this.emit("explorer.stopped", {

            timestamp: Date.now()

        });

        return true;
    }

    /*
    ====================================================
    BLOCKS
    ====================================================
    */

    async block(height) {

        return this._call(
            "blocks",
            ["getBlock", "get"],
            [height]
        );
    }

    async blockByHash(hash) {

        return this._call(
            "blocks",
            ["getBlockByHash"],
            [hash]
        );
    }

    async latestBlocks(limit = 20, offset = 0) {

        return this._call(
            "blocks",
            ["latestBlocks", "latest"],
            [limit, offset]
        );
    }

    async blockTransactions(height) {

        return this._call(
            "blocks",
            ["transactions"],
            [height]
        );
    }

    /*
    ====================================================
    TRANSACTIONS
    ====================================================
    */

    async transaction(hash) {

        return this._call(
            "transactions",
            ["getTransaction", "get"],
            [hash]
        );
    }

    async latestTransactions(limit = 50, offset = 0) {

        return this._call(
            "transactions",
            ["latestTransactions", "latest"],
            [limit, offset]
        );
    }

    async pendingTransactions(limit, offset = 0) {

        if (this.mempool) {

            return this._call(
                "mempool",
                ["pending", "pendingTransactions"],
                limit === undefined
                    ? []
                    : [limit, offset],
                {
                    required: false,
                    fallback: []
                }
            );
        }

        return this._call(
            "transactions",
            ["pending", "pendingTransactions"],
            limit === undefined
                ? []
                : [limit, offset],
            {
                required: false,
                fallback: []
            }
        );
    }

    /*
    ====================================================
    VALIDATORS
    ====================================================
    */

    async validator(address) {

        return this._call(
            "validators",
            ["getValidator", "get"],
            [address]
        );
    }

    async activeValidators(limit) {

        return this._call(
            "validators",
            ["activeValidators", "active"],
            limit === undefined
                ? []
                : [limit]
        );
    }

    /*
    ====================================================
    WALLETS
    ====================================================
    */

    async wallet(address) {

        return this._call(
            "wallets",
            ["getWallet", "get"],
            [address]
        );
    }

    async walletBalance(address) {

        return this._call(
            "wallets",
            ["balance", "getBalance"],
            [address]
        );
    }

    async walletTransactions(address, limit, offset = 0) {

        const args = limit === undefined
            ? [address]
            : [address, limit, offset];

        return this._call(
            "wallets",
            ["transactions", "walletTransactions"],
            args
        );
    }

    /*
    ====================================================
    TOKENS
    ====================================================
    */

    async token(contract) {

        return this._call(
            "tokens",
            ["getToken"],
            [contract],
            {
                required: false,
                fallback: null
            }
        );
    }

    /*
    ====================================================
    MEMPOOL
    ====================================================
    */

    async mempoolStatistics() {

        return this._call(
            "mempool",
            ["statistics", "stats"],
            [],
            {
                required: false,
                fallback: null
            }
        );
    }

    /*
    ====================================================
    TREASURY
    ====================================================
    */

    async treasuryStatus() {

        return this._call(
            "treasury",
            ["statistics", "getStatistics"],
            [],
            {
                required: false,
                fallback: null
            }
        );
    }

    /*
    ====================================================
    BRIDGE
    ====================================================
    */

    async bridgeStatus() {

        return this._call(
            "bridge",
            ["statistics", "getStatistics"],
            [],
            {
                required: false,
                fallback: null
            }
        );
    }

    /*
    ====================================================
    GLOBAL SEARCH
    ====================================================
    */

    async query(value) {

        return this._call(
            "search",
            ["search", "find"],
            [value]
        );
    }

    /*
    ====================================================
    NETWORK OVERVIEW
    ====================================================
    */

    async overview() {

        this._assertStarted();

        const tasks = [

            [
                "chain",
                "stats",
                ["chainStats"]
            ],

            [
                "transactions",
                "stats",
                ["transactionStats"]
            ],

            [
                "validators",
                "stats",
                ["validatorStats"]
            ],

            [
                "treasury",
                "treasury",
                ["statistics", "getStatistics"]
            ],

            [
                "bridge",
                "bridge",
                ["statistics", "getStatistics"]
            ]

        ];

        const results = await Promise.allSettled(

            tasks.map(async ([key, moduleName, methods]) => {

                const optional =
                    moduleName === "treasury" ||
                    moduleName === "bridge";

                if (
                    optional &&
                    !this[moduleName]
                ) {

                    return [key, null];
                }

                const result = await this._call(
                    moduleName,
                    methods,
                    [],
                    {
                        required: !optional,
                        fallback: null
                    }
                );

                return [key, result];

            })

        );

        const data = {};

        const errors = [];

        for (let i = 0; i < results.length; i++) {

            const result = results[i];

            const key = tasks[i][0];

            if (result.status === "fulfilled") {

                data[key] = result.value[1];

            } else {

                data[key] = null;

                errors.push({

                    module: key,

                    message:
                        result.reason?.message ||
                        "Unknown error"

                });
            }
        }

        return {

            chain: data.chain,

            transactions: data.transactions,

            validators: data.validators,

            treasury: data.treasury,

            bridge: data.bridge,

            partial: errors.length > 0,

            errors,

            generatedAt: Date.now()

        };
    }

    /*
    ====================================================
    DASHBOARD
    ====================================================
    */

    async dashboard() {

        this._assertStarted();

        this.metrics.dashboardRequests++;

        const tasks = {

            latestBlocks: () =>
                this.latestBlocks(10),

            latestTransactions: () =>
                this.latestTransactions(20),

            validators: () =>
                this.activeValidators(),

            network: () =>
                this.overview()

        };

        const names = Object.keys(tasks);

        const results = await Promise.allSettled(

            names.map(name => tasks[name]())

        );

        const dashboard = {};

        const errors = [];

        names.forEach((name, index) => {

            const result = results[index];

            if (result.status === "fulfilled") {

                dashboard[name] = result.value;

            } else {

                dashboard[name] = null;

                errors.push({

                    module: name,

                    message:
                        result.reason?.message ||
                        "Unknown error"

                });
            }

        });

        return {

            ...dashboard,

            partial: errors.length > 0,

            errors,

            generatedAt: Date.now()

        };
    }

    /*
    ====================================================
    MODULES
    ====================================================
    */

    modules() {

        const result = {};

        for (const name of this.moduleNames) {

            result[name] = Boolean(this[name]);
        }

        return result;
    }

    /*
    ====================================================
    STATISTICS
    ====================================================
    */

    async statistics() {

        this._assertActive();

        return {

            service: "bxs-explorer",

            version: this.versionNumber,

            started: this.started,

            destroyed: this.destroyed,

            modules: this.modules(),

            metrics: {

                ...this.metrics,

                activeOperations:
                    this.activeOperations.size

            },

            uptime: this.metrics.startedAt
                ? Date.now() - this.metrics.startedAt
                : 0,

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    HEALTH
    ====================================================
    */

    async health() {

        this._assertActive();

        const modules = this.modules();

        const requiredModules = [

            "blocks",

            "transactions",

            "validators",

            "wallets",

            "search",

            "stats"

        ];

        const missing = requiredModules.filter(
            name => !modules[name]
        );

        const moduleHealth = {};

        const checkableModules = [
            "blocks",
            "transactions",
            "validators",
            "wallets",
            "search",
            "stats"
        ];

        for (const name of checkableModules) {

            const module = this[name];

            if (!module) {

                moduleHealth[name] = {
                    available: false,
                    healthy: false
                };

                continue;
            }

            if (typeof module.health !== "function") {

                moduleHealth[name] = {
                    available: true,
                    healthy: null,
                    checked: false
                };

                continue;
            }

            try {

                const result = await module.health();

                moduleHealth[name] = {

                    available: true,

                    healthy:
                        result?.healthy === true ||
                        result?.online === true,

                    checked: true

                };

            } catch (error) {

                moduleHealth[name] = {

                    available: true,

                    healthy: false,

                    checked: true,

                    error: error.message

                };
            }
        }

        const unhealthy = Object.entries(moduleHealth)
            .filter(([, value]) => value.healthy === false)
            .map(([name]) => name);

        const healthy =
            this.started &&
            missing.length === 0 &&
            unhealthy.length === 0;

        return {

            online: this.started,

            healthy,

            service: "bxs-explorer",

            version: this.versionNumber,

            modules,

            moduleHealth,

            missingModules: missing,

            unhealthyModules: unhealthy,

            activeOperations: this.activeOperations.size,

            timestamp: Date.now()

        };
    }

    /*
    ====================================================
    VERSION
    ====================================================
    */

    version() {

        return {

            name: "BXS Explorer Engine",

            version: this.versionNumber,

            apiVersion:
                this.config.API_VERSION ||
                "v1"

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

        if (this.destroyPromise) {

            return this.destroyPromise;
        }

        this.destroyPromise = this._destroyInternal();

        return this.destroyPromise;
    }

    async _destroyInternal() {

        if (this.started) {

            await this.stop();
        }

        /*
         * Wait for currently tracked operations.
         * This does not cancel operations inside providers.
         */

        while (this.activeOperations.size > 0) {

            await new Promise(resolve => {

                setImmediate(resolve);

            });
        }

        this.started = false;

        this.destroyed = true;

        this.removeAllListeners();

        /*
         * Do not destroy injected modules.
         * They may be shared by other application services.
         */

        return true;
    }

}

module.exports = ExplorerEngine;
