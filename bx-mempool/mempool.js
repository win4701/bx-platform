"use strict";

/*
=====================================================
BXS NETWORK
MEMPOOL ENGINE
Version: 2.0.0
=====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class BXMempool extends EventEmitter {

    constructor(options = {}) {

        super();

        this.transactions = new Map();

        this.maxSize =
            options.maxSize || 50000;

        this.maxAge =
            options.maxAge || 3600000;

        this.maxPerAddress =
            options.maxPerAddress || 500;

        this.stats = {

            totalTransactions: 0,
            accepted: 0,
            rejected: 0,
            removed: 0

        };

    }

    /* =====================================================
       ADD TRANSACTION
    ===================================================== */

    add(tx) {

        try {

            if (!tx || !tx.hash)
                throw new Error(
                    "Invalid transaction"
                );

            if (this.transactions.has(tx.hash))
                throw new Error(
                    "Duplicate transaction"
                );

            if (
                this.transactions.size >=
                this.maxSize
            ) {

                this.evictLowPriority();

            }

            tx.timestamp =
                tx.timestamp || Date.now();

            tx.priority =
                this.calculatePriority(tx);

            this.transactions.set(
                tx.hash,
                tx
            );

            this.stats.accepted++;

            this.emit(
                "transaction:added",
                tx
            );

            return true;

        } catch (error) {

            this.stats.rejected++;

            return false;

        }

    }

    /* =====================================================
       REMOVE
    ===================================================== */

    remove(hash) {

        const tx =
            this.transactions.get(hash);

        if (!tx)
            return false;

        this.transactions.delete(hash);

        this.stats.removed++;

        this.emit(
            "transaction:removed",
            tx
        );

        return true;

    }

    /* =====================================================
       GET
    ===================================================== */

    get(hash) {

        return this.transactions.get(hash);

    }

    has(hash) {

        return this.transactions.has(hash);

    }

    /* =====================================================
       PENDING LIST
    ===================================================== */

    getPending(limit = 1000) {

        return [...this.transactions.values()]
            .sort(
                (a, b) =>
                    b.priority -
                    a.priority
            )
            .slice(0, limit);

    }

    /* =====================================================
       BLOCK SELECTION
    ===================================================== */

    selectForBlock(maxTx = 1000) {

        return [...this.transactions.values()]
            .sort(
                (a, b) =>
                    b.priority -
                    a.priority
            )
            .slice(0, maxTx);

    }

    /* =====================================================
       PRIORITY
    ===================================================== */

    calculatePriority(tx) {

        const fee =
            Number(tx.fee || 0);

        const age =
            Date.now() -
            (tx.timestamp || Date.now());

        return fee + (age / 1000);

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanup() {

        const now =
            Date.now();

        let removed = 0;

        for (
            const [hash, tx]
            of this.transactions
        ) {

            if (
                now - tx.timestamp >
                this.maxAge
            ) {

                this.transactions.delete(hash);

                removed++;

            }

        }

        return removed;

    }

    /* =====================================================
       EVICTION
    ===================================================== */

    evictLowPriority() {

        const txs =
            [...this.transactions.values()]
            .sort(
                (a, b) =>
                    a.priority -
                    b.priority
            );

        const removeCount =
            Math.ceil(
                this.maxSize * 0.05
            );

        for (
            let i = 0;
            i < removeCount;
            i++
        ) {

            const tx = txs[i];

            if (!tx)
                continue;

            this.transactions.delete(
                tx.hash
            );

        }

    }

    /* =====================================================
       ADDRESS TX COUNT
    ===================================================== */

    countByAddress(address) {

        let count = 0;

        for (
            const tx
            of this.transactions.values()
        ) {

            if (
                tx.from === address
            ) {

                count++;

            }

        }

        return count;

    }

    /* =====================================================
       SPAM CHECK
    ===================================================== */

    isSpam(address) {

        return (
            this.countByAddress(address) >
            this.maxPerAddress
        );

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStats() {

        return {

            size:
                this.transactions.size,

            maxSize:
                this.maxSize,

            pending:
                this.transactions.size,

            accepted:
                this.stats.accepted,

            rejected:
                this.stats.rejected,

            removed:
                this.stats.removed,

            memory:
                process.memoryUsage()

        };

    }

    /* =====================================================
       CLEAR
    ===================================================== */

    clear() {

        this.transactions.clear();

    }

    /* =====================================================
       HASH
    ===================================================== */

    generateHash(data) {

        return crypto
            .createHash("sha256")
            .update(
                JSON.stringify(data)
            )
            .digest("hex");

    }

}

/* =====================================================
   EXPORT
===================================================== */

module.exports =
    new BXMempool();
