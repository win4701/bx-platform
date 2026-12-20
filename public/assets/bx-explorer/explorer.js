
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");

class ExplorerEngine extends EventEmitter {
    constructor(options = {}) {
        super();

        this.versionNumber = "4.2.0";

        // Core modules
        this.blocks = options.blocks || null;
        this.transactions = options.transactions || null;
        this.validators = options.validators || null;
        this.wallets = options.wallets || null;
        this.search = options.search || null;

        this.stats =
            options.stats ||
            options.statistics ||
            null;

        // Optional modules
        this.tokens = options.tokens || null;
        this.mempool = options.mempool || null;
        this.treasury = options.treasury || null;
        this.bridge = options.bridge || null;
        this.api = options.api || null;

        this.config = options.config || {};

        this.strictMode =
            this.config.SECURITY?.STRICT_MODE !== false;

        this.enabled =
            this.config.ENABLED !== false;

        this.started = false;
        this.destroyed = false;
        this.destroying = false;

        this.startPromise = null;
        this.stopPromise = null;
        this.destroyPromise = null;

        this.activeOperations = new Set();
        this.operationSequence = 0;

        this.metrics = {
            requests: 0,
            errors: 0,
            successfulRequests: 0,
            dashboardRequests: 0,
            startedAt: null,
            stoppedAt: null,
            lastRequestAt: null,
            lastErrorAt: null
        };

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

        this.requiredModules = [
            "blocks",
            "transactions",
            "validators",
            "wallets",
            "search",
            "stats"
        ];
    }

    // ================================================
    // INTERNAL STATE
    // ================================================

    _assertActive() {
        if (this.destroyed || this.destroying) {
            throw new Error(
                "Explorer Engine is being destroyed or has been destroyed"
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

        if (!this.moduleNames.includes(name)) {
            throw new Error(
                `Unknown Explorer module: ${name}`
            );
        }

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

    // ================================================
    // SAFE MODULE CALL
    // ================================================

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
            id: ++this.operationSequence,
            module: moduleName,
            method: methods.join("|"),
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
                `${moduleName}.${methods.join("|")}`
            );

            throw error;
        } finally {
            this.activeOperations.delete(operation);

            this.emit("operation:complete", {
                id: operation.id,
                module: operation.module,
                duration: Date.now() - operation.startedAt,
                timestamp: Date.now()
            });
        }
    }

    // ================================================
    // LIFECYCLE
    // ================================================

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

        const missing = this.requiredModules.filter(
            name => !this[name]
        );

        if (this.strictMode && missing.length > 0) {
            throw new Error(
                `Missing required Explorer modules: ${missing.join(", ")}`
            );
        }

        this.started = true;

        this.metrics.startedAt = Date.now();
        this.metrics.stoppedAt = null;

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
        this.metrics.stoppedAt = Date.now();

        this.emit("explorer.stopped", {
            timestamp: Date.now()
        });

        return true;
    }

    // ================================================
    // BLOCKS
    // ================================================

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

    // ================================================
    // TRANSACTIONS
    // ================================================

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
                limit === undefined ? [] : [limit, offset],
                {
                    required: false,
                    fallback: []
                }
            );
        }

        return this._call(
            "transactions",
            ["pending", "pendingTransactions"],
            limit === undefined ? [] : [limit, offset],
            {
                required: false,
                fallback: []
            }
        );
    }

    // ================================================
    // VALIDATORS
    // ================================================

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
            ["active", "activeValidators"],
            limit === undefined ? [] : [limit]
        );
    }

    async validatorBlocks(address, limit = 50) {
        return this._call(
            "validators",
            ["blocks", "validatorBlocks"],
            [address, limit]
        );
    }

    async validatorRewards(address) {
        return this._call(
            "validators",
            ["rewards", "validatorRewards"],
            [address]
        );
    }

    async validatorDelegators(address, limit = 100) {
        return this._call(
            "validators",
            ["delegators", "validatorDelegators"],
            [address, limit]
        );
    }

    // ================================================
    // WALLETS
    // ================================================

    async wallet(address) {
        return this._call(
            "wallets",
            ["getWallet", "get"],
            [address]
        );
    }

    async walletTransactions(address, limit = 50) {
        return this._call(
            "wallets",
            ["transactions", "walletTransactions"],
            [address, limit]
        );
    }

    async walletTokens(address) {
        return this._call(
            "wallets",
            ["tokens", "walletTokens"],
            [address],
            {
                required: false,
                fallback: []
            }
        );
    }

    async walletStaking(address) {
        return this._call(
            "wallets",
            ["staking", "walletStaking"],
            [address],
            {
                required: false,
                fallback: null
            }
        );
    }

    async walletNFTs(address) {
        return this._call(
            "wallets",
            ["nfts", "walletNFTs"],
            [address],
            {
                required: false,
                fallback: []
            }
        );
    }

    // ================================================
    // TOKENS
    // ================================================

    async token(contract) {
        return this._call(
            "tokens",
            ["getToken", "get"],
            [contract],
            {
                required: false,
                fallback: null
            }
        );
    }

    // ================================================
    // MEMPOOL
    // ================================================

    async mempoolStatus() {
        return this._call(
            "mempool",
            ["statistics", "stats", "health"],
            [],
            {
                required: false,
                fallback: null
            }
        );
    }

    // ================================================
    // TREASURY
    // ================================================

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

    // ================================================
    // BRIDGE
    // ================================================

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

    // ================================================
    // GLOBAL SEARCH
    // ================================================

    async query(value) {
        return this._call(
            "search",
            ["search", "find"],
            [value]
        );
    }

    // ================================================
    // STATISTICS COMPATIBILITY
    // ================================================

    async _statisticsSection(names) {
        const stats = this._module("stats");

        const methodName = names.find(
            name => typeof stats[name] === "function"
        );

        if (!methodName) {
            throw new Error(
                `Statistics method not implemented: ${names.join(" or ")}`
            );
        }

        return this._call(
            "stats",
            [methodName],
            []
        );
    }

    async overview() {
        this._assertStarted();

        const tasks = [
            {
                key: "chain",
                run: () => this._statisticsSection([
                    "blockchain",
                    "chainStats"
                ])
            },
            {
                key: "transactions",
                run: () => this._statisticsSection([
                    "transactions",
                    "transactionStats"
                ])
            },
            {
                key: "validators",
                run: () => this._statisticsSection([
                    "validators",
                    "validatorStats"
                ])
            },
            {
                key: "treasury",
                optional: true,
                run: () => this._statisticsSection([
                    "treasury"
                ])
            },
            {
                key: "bridge",
                optional: true,
                run: () => this._statisticsSection([
                    "bridge"
                ])
            },
            {
                key: "network",
                optional: true,
                run: () => this._statisticsSection([
                    "network"
                ])
            }
        ];

        const results = await Promise.allSettled(
            tasks.map(task => {
                if (task.optional) {
                    const available =
                        task.key === "treasury"
                            ? Boolean(this.treasury)
                            : task.key === "bridge"
                                ? Boolean(this.bridge)
                                : true;

                    if (!available) {
                        return Promise.resolve(null);
                    }
                }

                return task.run();
            })
        );

        const data = {};
        const errors = [];

        for (let index = 0; index < tasks.length; index++) {
            const task = tasks[index];
            const result = results[index];

            if (result.status === "fulfilled") {
                data[task.key] = result.value;
            } else {
                data[task.key] = null;

                errors.push({
                    module: task.key,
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
            network: data.network,
            partial: errors.length > 0,
            errors,
            generatedAt: Date.now()
        };
    }

    // ================================================
    // DASHBOARD
    // ================================================

    async dashboard() {
        this._assertStarted();

        this.metrics.dashboardRequests++;

        const tasks = {
            latestBlocks: () => this.latestBlocks(10),
            latestTransactions: () => this.latestTransactions(20),
            validators: () => this.activeValidators(),
            network: () => this.overview()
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

    // ================================================
    // MODULES
    // ================================================

    modules() {
        const result = {};

        for (const name of this.moduleNames) {
            result[name] = Boolean(this[name]);
        }

        return result;
    }

    // ================================================
    // ENGINE STATISTICS
    // ================================================

    async statistics() {
        this._assertActive();

        return {
            service: "bxs-explorer",
            version: this.versionNumber,
            started: this.started,
            destroyed: this.destroyed,
            destroying: this.destroying,
            modules: this.modules(),

            metrics: {
                ...this.metrics,
                activeOperations: this.activeOperations.size
            },

            uptime: this.metrics.startedAt
                ? Date.now() - this.metrics.startedAt
                : 0,

            timestamp: Date.now()
        };
    }

    // ================================================
    // HEALTH
    // ================================================

    async health() {
        this._assertActive();

        const modules = this.modules();

        const missing = this.requiredModules.filter(
            name => !modules[name]
        );

        const moduleHealth = {};

        for (const name of this.requiredModules) {
            const module = this[name];

            if (!module) {
                moduleHealth[name] = {
                    available: false,
                    healthy: false,
                    checked: false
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
                    healthy: result?.healthy === true,
                    checked: true
                };
            } catch (error) {
                moduleHealth[name] = {
                    available: true,
                    healthy: false,
                    checked: true,
                    error: error?.message || "Health check failed"
                };
            }
        }

        const unhealthy = Object.entries(moduleHealth)
            .filter(([, value]) => value.healthy === false)
            .map(([name]) => name);

        const unknown = Object.entries(moduleHealth)
            .filter(([, value]) => value.healthy === null)
            .map(([name]) => name);

        const healthy =
            this.started &&
            missing.length === 0 &&
            unhealthy.length === 0 &&
            unknown.length === 0;

        return {
            online: this.started,
            healthy,
            service: "bxs-explorer",
            version: this.versionNumber,
            modules,
            moduleHealth,
            missingModules: missing,
            unhealthyModules: unhealthy,
            unknownHealthModules: unknown,
            activeOperations: this.activeOperations.size,
            timestamp: Date.now()
        };
    }

    // ================================================
    // VERSION
    // ================================================

    version() {
        return {
            name: "BXS Explorer Engine",
            version: this.versionNumber,
            apiVersion:
                this.config.API_VERSION ||
                this.config.API?.VERSION ||
                "v1"
        };
    }

    // ================================================
    // DESTROY
    // ================================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        if (this.destroyPromise) {
            return this.destroyPromise;
        }

        this.destroying = true;

        this.destroyPromise = this._destroyInternal();

        return this.destroyPromise;
    }

    async _destroyInternal() {
        try {
            if (this.started) {
                this.started = false;

                this.metrics.stoppedAt = Date.now();

                this.emit("explorer.stopped", {
                    timestamp: Date.now(),
                    reason: "destroy"
                });
            }

            /*
             * Wait for tracked operations.
             * This does not cancel provider operations.
             */
            while (this.activeOperations.size > 0) {
                await new Promise(resolve => {
                    setImmediate(resolve);
                });
            }

            this.started = false;
            this.destroyed = true;
            this.destroying = false;

            this.removeAllListeners();

            /*
             * Injected modules are not destroyed here.
             * They may be shared by other application services.
             */

            return true;
        } catch (error) {
            this.destroying = false;
            this.destroyPromise = null;
            throw error;
        }
    }
}

module.exports = ExplorerEngine;
