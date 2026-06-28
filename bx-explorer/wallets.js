"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - WALLETS ENGINE
Version: 3.0.0
====================================================
*/

class WalletExplorer {

    constructor(options = {}) {

        this.indexer =
            options.indexer;

        this.cache =
            options.cache;

        this.storage =
            options.storage;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    WALLET
    ==========================================
    */

    async get(address) {

        if (!address) {

            return null;

        }

        if (

            this.cache

        ) {

            const cached =

                await this.cache.get(

                    `wallet:${address}`

                );

            if (cached) {

                return cached;

            }

        }

        const wallet =

            await this.indexer
                ?.wallet(address);

        if (

            wallet &&

            this.cache

        ) {

            await this.cache.set(

                `wallet:${address}`,

                wallet

            );

        }

        return wallet || null;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        const wallet =
            await this.get(address);

        return wallet
            ? wallet.balance
            : "0";

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(

        address,

        limit = 50

    ) {

        return await this.indexer
            ?.walletTransactions(

                address,

                limit

            ) || [];

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens(address) {

        return await this.indexer
            ?.walletTokens(

                address

            ) || [];

    }

    /*
    ==========================================
    STAKING
    ==========================================
    */

    async staking(address) {

        return await this.indexer
            ?.walletStaking(

                address

            ) || {};

    }

    /*
    ==========================================
    NFTS
    ==========================================
    */

    async nfts(address) {

        return await this.indexer
            ?.walletNFTs(

                address

            ) || [];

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

        return await this.indexer
            ?.searchWallets(

                keyword

            ) || [];

    }

    /*
    ==========================================
    RICH LIST
    ==========================================
    */

    async richList(

        limit = 100

    ) {

        return await this.indexer
            ?.richList(limit)

            || [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return await this.indexer
            ?.walletStatistics()

            || {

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

        const wallet =

            await this.get(address);

        if (!wallet) {

            return null;

        }

        return {

            address:
                wallet.address,

            balance:
                wallet.balance,

            nonce:
                wallet.nonce,

            transactions:

                wallet.transactions ||

                0,

            tokens:

                wallet.tokens ||

                0,

            staking:

                wallet.staking ||

                {},

            createdAt:
                wallet.createdAt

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
                "wallet-explorer",

            timestamp:
                Date.now()

        };

    }

}

module.exports = WalletExplorer;
