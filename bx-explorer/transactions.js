"use strict";

/*
====================================================
BXS NETWORK
TRANSACTION EXPLORER ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class TransactionsExplorer extends EventEmitter {

    constructor(options = {}) {

        super();

        this.storage =
            options.storage;

        this.mempool =
            options.mempool;

        this.cache =
            options.cache;

        this.config =
            options.config;

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async getTransaction(hash) {

        const cacheKey =
            `tx:${hash}`;

        if (this.cache) {

            const cached =
                await this.cache.get(
                    cacheKey
                );

            if (cached) {

                return cached;
            }
        }

        const transaction =

            await this.storage
                .getTransaction(
                    hash
                );

        if (
            transaction &&
            this.cache
        ) {

            await this.cache.set(

                cacheKey,

                transaction

            );
        }

        return transaction;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(hash) {

        const tx =

            await this.getTransaction(
                hash
            );

        return !!tx;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(hash) {

        const tx =

            await this.getTransaction(
                hash
            );

        if (!tx) {

            return "NOT_FOUND";
        }

        if (tx.blockHeight) {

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

        const tx =

            await this.getTransaction(
                hash
            );

        if (
            !tx ||
            !tx.blockHeight
        ) {

            return 0;
        }

        const latestHeight =

            await this.storage
                .latestHeight();

        return Math.max(

            0,

            latestHeight -
            tx.blockHeight

        );
    }

    /*
    ==========================================
    PENDING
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
    ADDRESS HISTORY
    ==========================================
    */

    async addressTransactions(
        address,
        limit = 100
    ) {

        return this.storage
            .transactionsByAddress(
                address,
                limit
            );

    }

    /*
    ==========================================
    LATEST TRANSACTIONS
    ==========================================
    */

    async latestTransactions(
        limit = 50
    ) {

        return this.storage
            .latestTransactions(
                limit
            );

    }

    /*
    ==========================================
    FEES
    ==========================================
    */

    async averageFee(
        limit = 1000
    ) {

        const txs =

            await this.latestTransactions(
                limit
            );

        if (
            txs.length === 0
        ) {

            return "0";
        }

        let total = 0n;

        for (

            const tx

            of txs

        ) {

            total += BigInt(
                tx.fee || 0
            );

        }

        return (

            total /

            BigInt(
                txs.length
            )

        ).toString();

    }

    /*
    ==========================================
    VOLUME
    ==========================================
    */

    async totalVolume(
        limit = 1000
    ) {

        const txs =

            await this.latestTransactions(
                limit
            );

        let volume = 0n;

        for (

            const tx

            of txs

        ) {

            volume += BigInt(
                tx.amount || 0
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

        return this.getTransaction(
            query
        );

    }

    /*
    ==========================================
    ANALYTICS
    ==========================================
    */

    async analytics() {

        const latest =

            await this.latestTransactions(
                1000
            );

        let confirmed = 0;
        let pending = 0;

        for (

            const tx

            of latest

        ) {

            if (

                tx.blockHeight

            ) {

                confirmed++;

            } else {

                pending++;
            }
        }

        return {

            confirmed,

            pending,

            averageFee:

                await this.averageFee(),

            volume:

                await this.totalVolume()

        };
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            averageFee:

                await this.averageFee(),

            volume:

                await this.totalVolume(),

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

            online: true,

            pending:

                this.mempool

                    ? (
                        await this
                            .pendingTransactions()
                      ).length

                    : 0,

            timestamp:
                Date.now()

        };
    }

}

module.exports = TransactionsExplorer;
