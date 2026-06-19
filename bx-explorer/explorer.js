"use strict";

/*
====================================================
BXS NETWORK
EXPLORER ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class ExplorerEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.blocks =
            options.blocks;

        this.transactions =
            options.transactions;

        this.validators =
            options.validators;

        this.wallets =
            options.wallets;

        this.search =
            options.search;

        this.stats =
            options.stats;

        this.tokens =
            options.tokens;

        this.mempool =
            options.mempool;

        this.treasury =
            options.treasury;

        this.bridge =
            options.bridge;

        this.config =
            options.config;

        this.started = false;
    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    async start() {

        if (this.started) {

            return true;
        }

        this.started = true;

        this.emit(
            "explorer.started"
        );

        return true;
    }

    async stop() {

        this.started = false;

        this.emit(
            "explorer.stopped"
        );

        return true;
    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    async block(height) {

        return this.blocks
            .getBlock(height);
    }

    async blockByHash(hash) {

        return this.blocks
            .getBlockByHash(hash);
    }

    async latestBlocks(limit = 20) {

        return this.blocks
            .latestBlocks(limit);
    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transaction(hash) {

        return this.transactions
            .getTransaction(hash);
    }

    async latestTransactions(limit = 50) {

        return this.transactions
            .latestTransactions(limit);
    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validator(address) {

        return this.validators
            .getValidator(address);
    }

    async activeValidators() {

        return this.validators
            .activeValidators();
    }

    /*
    ==========================================
    WALLETS
    ==========================================
    */

    async wallet(address) {

        return this.wallets
            .getWallet(address);
    }

    async walletTransactions(address) {

        return this.wallets
            .transactions(address);
    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async token(contract) {

        if (!this.tokens) {

            return null;
        }

        return this.tokens
            .getToken(contract);
    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async pendingTransactions() {

        if (!this.mempool) {

            return [];
        }

        return this.mempool
            .pending();
    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasuryStatus() {

        if (!this.treasury) {

            return null;
        }

        return this.treasury
            .statistics();
    }

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    async bridgeStatus() {

        if (!this.bridge) {

            return null;
        }

        return this.bridge
            .statistics();
    }

    /*
    ==========================================
    GLOBAL SEARCH
    ==========================================
    */

    async query(value) {

        return this.search
            .search(value);
    }

    /*
    ==========================================
    NETWORK OVERVIEW
    ==========================================
    */

    async overview() {

        return {

            chain:

                await this.stats
                    .chainStats(),

            transactions:

                await this.stats
                    .transactionStats(),

            validators:

                await this.stats
                    .validatorStats(),

            treasury:

                this.treasury

                    ? await this.treasury
                        .statistics()

                    : null,

            bridge:

                this.bridge

                    ? await this.bridge
                        .statistics()

                    : null

        };
    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            latestBlocks:

                await this.latestBlocks(10),

            latestTransactions:

                await this.latestTransactions(20),

            validators:

                await this.activeValidators(),

            network:

                await this.overview()

        };
    }

    /*
    ==========================================
    MODULES
    ==========================================
    */

    modules() {

        return {

            blocks:
                !!this.blocks,

            transactions:
                !!this.transactions,

            validators:
                !!this.validators,

            wallets:
                !!this.wallets,

            search:
                !!this.search,

            stats:
                !!this.stats,

            tokens:
                !!this.tokens,

            mempool:
                !!this.mempool,

            treasury:
                !!this.treasury,

            bridge:
                !!this.bridge

        };
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            started:
                this.started,

            modules:
                this.modules(),

            timestamp:
                Date.now()

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            online:
                this.started,

            modules:
                this.modules(),

            timestamp:
                Date.now()

        };
    }

}

module.exports = ExplorerEngine;
