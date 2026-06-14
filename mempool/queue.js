"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION PRIORITY QUEUE
Version: 2.0.0
=====================================================
*/

class BXPriorityQueue {

    constructor(options = {}) {

        this.queue = [];

        this.maxSize =
            options.maxSize || 100000;

        this.maxPerAddress =
            options.maxPerAddress || 500;

    }

    /* =====================================================
       ADD
    ===================================================== */

    enqueue(tx) {

        if (!tx)
            return false;

        if (
            this.queue.length >=
            this.maxSize
        ) {

            this.removeLowestPriority();

        }

        tx.priority =
            this.calculatePriority(tx);

        this.queue.push(tx);

        this.reorder();

        return true;

    }

    /* =====================================================
       REMOVE
    ===================================================== */

    dequeue() {

        if (
            this.queue.length === 0
        ) {

            return null;

        }

        return this.queue.shift();

    }

    remove(hash) {

        const index =
            this.queue.findIndex(
                tx =>
                    tx.hash === hash
            );

        if (index === -1)
            return false;

        this.queue.splice(index, 1);

        return true;

    }

    /* =====================================================
       GETTERS
    ===================================================== */

    peek() {

        return this.queue[0] || null;

    }

    size() {

        return this.queue.length;

    }

    clear() {

        this.queue = [];

    }

    /* =====================================================
       PRIORITY
    ===================================================== */

    calculatePriority(tx) {

        const fee =
            Number(tx.fee || 0);

        const amount =
            Number(tx.amount || 0);

        const age =
            Date.now() -
            (tx.timestamp || Date.now());

        const ageScore =
            age / 1000;

        return (

            fee * 100 +

            amount * 0.00001 +

            ageScore

        );

    }

    /* =====================================================
       ORDER
    ===================================================== */

    reorder() {

        this.queue.sort(

            (a, b) =>

                b.priority -
                a.priority

        );

    }

    /* =====================================================
       BLOCK SELECTION
    ===================================================== */

    selectForBlock({

        maxTransactions = 1000,

        maxBlockBytes = 1000000

    } = {}) {

        const selected = [];

        let totalBytes = 0;

        for (const tx of this.queue) {

            const size =
                tx.size || 250;

            if (

                totalBytes + size >

                maxBlockBytes

            ) {

                break;

            }

            selected.push(tx);

            totalBytes += size;

            if (

                selected.length >=
                maxTransactions

            ) {

                break;

            }

        }

        return selected;

    }

    /* =====================================================
       REPLACE BY FEE
    ===================================================== */

    replaceTransaction(newTx) {

        const oldTx =
            this.queue.find(

                tx =>
                    tx.from === newTx.from &&
                    tx.nonce === newTx.nonce

            );

        if (!oldTx)
            return false;

        if (

            Number(newTx.fee) <=
            Number(oldTx.fee)

        ) {

            return false;

        }

        this.remove(oldTx.hash);

        this.enqueue(newTx);

        return true;

    }

    /* =====================================================
       ADDRESS CONTROL
    ===================================================== */

    countAddress(address) {

        return this.queue.filter(

            tx =>
                tx.from === address

        ).length;

    }

    isAddressLimited(address) {

        return (

            this.countAddress(address) >=
            this.maxPerAddress

        );

    }

    /* =====================================================
       LOW PRIORITY EVICTION
    ===================================================== */

    removeLowestPriority() {

        if (
            this.queue.length === 0
        ) {

            return;
        }

        this.queue.sort(

            (a, b) =>

                a.priority -
                b.priority

        );

        this.queue.shift();

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanup(maxAge = 3600000) {

        const now =
            Date.now();

        this.queue =
            this.queue.filter(

                tx =>

                    now -
                    tx.timestamp <

                    maxAge

            );

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStats() {

        const totalFees =
            this.queue.reduce(

                (sum, tx) =>

                    sum +
                    Number(
                        tx.fee || 0
                    ),

                0

            );

        return {

            size:
                this.queue.length,

            totalFees,

            highestPriority:
                this.queue[0]?.priority || 0,

            lowestPriority:
                this.queue[
                    this.queue.length - 1
                ]?.priority || 0

        };

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    find(hash) {

        return this.queue.find(

            tx =>
                tx.hash === hash

        );

    }

}

/* =====================================================
   EXPORT
=====================================================
*/

module.exports =
    BXPriorityQueue;
