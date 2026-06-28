"use strict";

/*
====================================================
BXS NETWORK
EXPLORER API ENGINE
Version: 3.0.0
====================================================
*/

class ExplorerAPI {

    constructor(options = {}) {

        this.blocks =
            options.blocks;

        this.transactions =
            options.transactions;

        this.wallets =
            options.wallets;

        this.validators =
            options.validators;

        this.search =
            options.search;

        this.statistics =
            options.statistics;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    async block(heightOrHash) {

        return await this.blocks
            ?.get(heightOrHash)

            || null;

    }

    async latestBlocks(limit = 20) {

        return await this.blocks
            ?.latest(limit)

            || [];

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transaction(hash) {

        return await this.transactions
            ?.get(hash)

            || null;

    }

    async latestTransactions(limit = 20) {

        return await this.transactions
            ?.latest(limit)

            || [];

    }

    async pendingTransactions(limit = 20) {

        return await this.transactions
            ?.pending(limit)

            || [];

    }

    /*
    ==========================================
    WALLETS
    ==========================================
    */

    async wallet(address) {

        return await this.wallets
            ?.get(address)

            || null;

    }

    async walletTransactions(

        address,

        limit = 50

    ) {

        return await this.wallets
            ?.transactions(

                address,

                limit

            )

            || [];

    }

    async walletTokens(address) {

        return await this.wallets
            ?.tokens(address)

            || [];

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validator(address) {

        return await this.validators
            ?.get(address)

            || null;

    }

    async validatorBlocks(

        address,

        limit = 20

    ) {

        return await this.validators
            ?.blocks(

                address,

                limit

            )

            || [];

    }

    async validatorRewards(address) {

        return await this.validators
            ?.rewards(address)

            || {};

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async find(query) {

        return await this.search
            ?.search(query)

            || {};

    }

    async suggestions(query) {

        return await this.search
            ?.suggestions(query)

            || [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statisticsOverview() {

        return await this.statistics
            ?.overview()

            || {};

    }

    async statisticsSummary() {

        return await this.statistics
            ?.summary()

            || {};

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        const [

            blocks,

            transactions,

            statistics

        ] = await Promise.all([

            this.latestBlocks(10),

            this.latestTransactions(10),

            this.statisticsSummary()

        ]);

        return {

            statistics,

            latestBlocks:
                blocks,

            latestTransactions:
                transactions,

            generatedAt:
                Date.now()

        };

    }

    /*
    ==========================================
    ROUTES
    ==========================================
    */

    routes() {

        return [

            "/v1/block/:id",

            "/v1/blocks",

            "/v1/transaction/:hash",

            "/v1/transactions",

            "/v1/transactions/pending",

            "/v1/wallet/:address",

            "/v1/wallet/:address/transactions",

            "/v1/wallet/:address/tokens",

            "/v1/validator/:address",

            "/v1/validator/:address/blocks",

            "/v1/validator/:address/rewards",

            "/v1/search",

            "/v1/statistics",

            "/v1/dashboard",

            "/health"

        ];

    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    version() {

        return {

            name:
                "BXS Explorer API",

            version:
                "3.0.0"

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            service:
                "explorer-api",

            version:
                "3.0.0",

            timestamp:
                Date.now()

        };

    }

}

module.exports = ExplorerAPI;
