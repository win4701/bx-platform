"use strict";

/*
====================================================
BXS NETWORK
WALLET INDEX ENGINE
Version: 3.0.0
====================================================
*/

class WalletsIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.wallets =
            new Map();

        this.richList =
            [];

        this.metrics = {

            indexed: 0,

            active: 0,

            totalBalance: 0n,

            totalReceived: 0n,

            totalSent: 0n

        };

    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    async index(
        address,
        tx = null
    ) {

        if (!address) {

            return false;

        }

        let wallet =
            this.wallets.get(
                address
            );

        if (!wallet) {

            wallet = this.createWallet(
                address
            );

            this.wallets.set(
                address,
                wallet
            );

            this.metrics.indexed++;

        }

        if (tx) {

            this.applyTransaction(
                wallet,
                tx
            );

        }

        wallet.updatedAt =
            Date.now();

        await this.persist(
            wallet
        );

        await this.updateRichList();

        return wallet;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    createWallet(
        address
    ) {

        return {

            address,

            balance:
                "0",

            received:
                "0",

            sent:
                "0",

            fees:
                "0",

            nonce: 0,

            transactions:
                [],

            firstSeen:
                Date.now(),

            updatedAt:
                Date.now(),

            lastTransaction:
                null

        };

    }

    /*
    ==========================================
    APPLY TX
    ==========================================
    */

    applyTransaction(
        wallet,
        tx
    ) {

        const amount =
            BigInt(
                tx.amount || 0
            );

        const fee =
            BigInt(
                tx.fee || 0
            );

        if (

            wallet.address ===
            tx.to

        ) {

            wallet.balance = (

                BigInt(
                    wallet.balance
                ) +

                amount

            ).toString();

            wallet.received = (

                BigInt(
                    wallet.received
                ) +

                amount

            ).toString();

            this.metrics.totalReceived +=
                amount;

        }

        if (

            wallet.address ===
            tx.from

        ) {

            wallet.balance = (

                BigInt(
                    wallet.balance
                ) -

                amount -
                fee

            ).toString();

            wallet.sent = (

                BigInt(
                    wallet.sent
                ) +

                amount

            ).toString();

            wallet.fees = (

                BigInt(
                    wallet.fees
                ) +

                fee

            ).toString();

            wallet.nonce++;

            this.metrics.totalSent +=
                amount;

        }

        wallet.transactions.push(
            tx.hash
        );

        wallet.lastTransaction =
            tx.hash;

        this.metrics.totalBalance +=
            BigInt(
                wallet.balance
            );

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(
        address
    ) {

        return this.wallets.get(
            address
        ) || null;

    }

    exists(
        address
    ) {

        return this.wallets.has(
            address
        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        address
    ) {

        const wallet =
            this.get(
                address
            );

        return wallet
            ? wallet.balance
            : "0";

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    history(
        address,
        limit = 100
    ) {

        const wallet =
            this.get(
                address
            );

        if (!wallet) {

            return [];
        }

        return wallet.transactions

            .slice(-limit)

            .reverse();

    }

    /*
    ==========================================
    RICHLIST
    ==========================================
    */

    async updateRichList() {

        this.richList =

            Array.from(

                this.wallets.values()

            )

            .sort(

                (a, b) =>

                    BigInt(
                        b.balance
                    ) >

                    BigInt(
                        a.balance
                    )

                        ? 1

                        : -1

            )

            .slice(0, 100);

    }

    richest(
        limit = 100
    ) {

        return this.richList.slice(
            0,
            limit
        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    activeWallets() {

        return Array.from(

            this.wallets.values()

        )

        .filter(

            wallet =>

                wallet.transactions
                    .length > 0

        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        wallet
    ) {

        if (
            !this.storage
        ) {

            return;
        }

        await this.storage.set(

            `wallet:${wallet.address}`,

            wallet

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (
            !this.cache
        ) {

            return;
        }

        await this.cache.set(

            "wallets.richlist",

            this.richest()

        );

        await this.cache.set(

            "wallets.count",

            this.wallets.size

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        keyword =
            keyword.toLowerCase();

        return Array.from(

            this.wallets.values()

        )

        .filter(

            wallet =>

                wallet.address

                    .toLowerCase()

                    .includes(
                        keyword
                    )

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        address
    ) {

        return this.wallets.delete(
            address
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            wallets:
                this.wallets.size,

            active:

                this.activeWallets()
                    .length,

            richList:
                this.richList.length,

            totalBalance:
                this.metrics
                    .totalBalance
                    .toString(),

            totalReceived:
                this.metrics
                    .totalReceived
                    .toString(),

            totalSent:
                this.metrics
                    .totalSent
                    .toString()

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

            wallets:
                this.wallets.size,

            active:

                this.activeWallets()
                    .length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = WalletsIndex;
