"use strict";

/*
====================================================
BXS NETWORK
MEMPOOL INDEX ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class MempoolIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.transactions =
            new Map();

        this.bySender =
            new Map();

        this.byReceiver =
            new Map();

        this.byFee =
            [];

        this.metrics = {

            accepted: 0,

            rejected: 0,

            removed: 0,

            expired: 0,

            totalFees: 0n,

            totalValue: 0n

        };

        this.maxSize =
            this.config
                ?.MEMPOOL
                ?.MAX_SIZE ||
            100000;

        this.ttl =
            this.config
                ?.MEMPOOL
                ?.TTL ||
            3600000;

    }

    /*
    ==========================================
    ADD
    ==========================================
    */

    async add(tx) {

        if (!tx || !tx.hash) {

            return false;

        }

        if (

            this.transactions.size >=
            this.maxSize

        ) {

            this.metrics.rejected++;

            return false;

        }

        if (

            this.transactions.has(
                tx.hash
            )

        ) {

            return false;

        }

        const record =
            this.normalize(tx);

        this.transactions.set(
            record.hash,
            record
        );

        this.indexSender(
            record
        );

        this.indexReceiver(
            record
        );

        this.byFee.push(
            record
        );

        this.byFee.sort(

            (a, b) =>

                BigInt(b.fee) >
                BigInt(a.fee)

                    ? 1

                    : -1

        );

        this.metrics.accepted++;

        this.metrics.totalFees +=
            BigInt(record.fee);

        this.metrics.totalValue +=
            BigInt(record.amount);

        await this.persist(
            record
        );

        return true;

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(tx) {

        return {

            hash:
                tx.hash,

            from:
                tx.from,

            to:
                tx.to,

            amount:
                String(
                    tx.amount || 0
                ),

            fee:
                String(
                    tx.fee || 0
                ),

            nonce:
                tx.nonce,

            type:
                tx.type ||
                "TRANSFER",

            timestamp:
                tx.timestamp ||
                Date.now(),

            signature:
                tx.signature ||

                null

        };

    }

    /*
    ==========================================
    INDEXES
    ==========================================
    */

    indexSender(
        tx
    ) {

        if (

            !this.bySender.has(
                tx.from
            )

        ) {

            this.bySender.set(
                tx.from,
                []
            );

        }

        this.bySender
            .get(tx.from)
            .push(tx.hash);

    }

    indexReceiver(
        tx
    ) {

        if (

            !this.byReceiver.has(
                tx.to
            )

        ) {

            this.byReceiver.set(
                tx.to,
                []
            );

        }

        this.byReceiver
            .get(tx.to)
            .push(tx.hash);

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        hash
    ) {

        const tx =
            this.transactions.get(
                hash
            );

        if (!tx) {

            return false;

        }

        this.transactions.delete(
            hash
        );

        this.byFee =
            this.byFee.filter(

                item =>

                    item.hash !==
                    hash

            );

        this.metrics.removed++;

        return true;

    }

    /*
    ==========================================
    CONFIRM
    ==========================================
    */

    confirm(
        hash
    ) {

        return this.remove(
            hash
        );

    }

    /*
    ==========================================
    EXPIRE
    ==========================================
    */

    cleanup() {

        const now =
            Date.now();

        for (

            const [

                hash,

                tx

            ]

            of

            this.transactions

        ) {

            if (

                now -
                tx.timestamp >

                this.ttl

            ) {

                this.transactions.delete(
                    hash
                );

                this.metrics.expired++;

            }

        }

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(
        hash
    ) {

        return this.transactions.get(
            hash
        ) || null;

    }

    exists(
        hash
    ) {

        return this.transactions.has(
            hash
        );

    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    all() {

        return Array.from(

            this.transactions.values()

        );

    }

    pending(
        limit = 100
    ) {

        return this.all()
            .slice(0, limit);

    }

    highestFees(
        limit = 100
    ) {

        return this.byFee.slice(
            0,
            limit
        );

    }

    senderTransactions(
        address
    ) {

        const hashes =

            this.bySender.get(
                address
            ) || [];

        return hashes.map(

            hash =>

                this.get(hash)

        );

    }

    receiverTransactions(
        address
    ) {

        const hashes =

            this.byReceiver.get(
                address
            ) || [];

        return hashes.map(

            hash =>

                this.get(hash)

        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        tx
    ) {

        if (
            !this.storage
        ) {

            return;
        }

        await this.storage.set(

            `mempool:${tx.hash}`,

            tx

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

            "mempool.pending",

            this.pending()

        );

        await this.cache.set(

            "mempool.fees",

            this.highestFees()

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

        return this.all()

            .filter(

                tx =>

                    tx.hash
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    tx.from
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    tx.to
                        .toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.transactions.clear();

        this.bySender.clear();

        this.byReceiver.clear();

        this.byFee = [];

        return true;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(
        tx
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(
                JSON.stringify(tx)
            )

            .digest(
                "hex"
            );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            pending:
                this.transactions.size,

            accepted:
                this.metrics.accepted,

            rejected:
                this.metrics.rejected,

            removed:
                this.metrics.removed,

            expired:
                this.metrics.expired,

            totalFees:
                this.metrics
                    .totalFees
                    .toString(),

            totalValue:
                this.metrics
                    .totalValue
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

            pending:
                this.transactions.size,

            maxSize:
                this.maxSize,

            utilization:

                Number(

                    (

                        this.transactions.size *

                        100 /

                        this.maxSize

                    ).toFixed(2)

                ),

            timestamp:
                Date.now()

        };

    }

}

module.exports = MempoolIndex;
