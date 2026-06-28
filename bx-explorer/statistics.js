"use strict";

/*
====================================================
BXS NETWORK
EXPLORER STATISTICS ENGINE
Version: 3.0.0
====================================================
*/

class StatisticsExplorer {

    constructor(options = {}) {

        this.indexer =
            options.indexer;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    OVERVIEW
    ==========================================
    */

    async overview() {

        return {

            blockchain:
                await this.blockchain(),

            transactions:
                await this.transactions(),

            wallets:
                await this.wallets(),

            validators:
                await this.validators(),

            tokens:
                await this.tokens(),

            governance:
                await this.governance(),

            treasury:
                await this.treasury(),

            bridge:
                await this.bridge(),

            network:
                await this.network()

        };

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    async blockchain() {

        return await this.indexer
            ?.blockchainStatistics()

            || {};

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions() {

        return await this.indexer
            ?.transactionStatistics()

            || {};

    }

    /*
    ==========================================
    WALLETS
    ==========================================
    */

    async wallets() {

        return await this.indexer
            ?.walletStatistics()

            || {};

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validators() {

        return await this.indexer
            ?.validatorStatistics()

            || {};

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens() {

        return await this.indexer
            ?.tokenStatistics()

            || {};

    }

    /*
    ==========================================
    GOVERNANCE
    ==========================================
    */

    async governance() {

        return await this.indexer
            ?.governanceStatistics()

            || {};

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasury() {

        return await this.indexer
            ?.treasuryStatistics()

            || {};

    }

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    async bridge() {

        return await this.indexer
            ?.bridgeStatistics()

            || {};

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async network() {

        return await this.indexer
            ?.networkStatistics()

            || {};

    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary() {

        const [

            blockchain,

            transactions,

            wallets,

            validators,

            tokens

        ] = await Promise.all([

            this.blockchain(),

            this.transactions(),

            this.wallets(),

            this.validators(),

            this.tokens()

        ]);

        return {

            height:
                blockchain.height || 0,

            blocks:
                blockchain.blocks || 0,

            transactions:
                transactions.total || 0,

            tps:
                blockchain.tps || 0,

            wallets:
                wallets.wallets || 0,

            validators:
                validators.validators || 0,

            tokens:
                tokens.tokens || 0

        };

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        const statistics =
            await this.overview();

        if (this.cache) {

            await this.cache.set(

                "explorer.statistics",

                statistics

            );

        }

        return statistics;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return JSON.stringify(

            await this.overview(),

            null,

            2

        );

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
                "statistics-explorer",

            timestamp:
                Date.now()

        };

    }

}

module.exports = StatisticsExplorer;
