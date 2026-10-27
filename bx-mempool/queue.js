"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION PRIORITY QUEUE
Version: 3.0.0
=====================================================

Features:
- Priority-based transaction ordering
- Maximum queue size
- Per-address transaction limits
- Duplicate transaction protection
- Fee-based transaction replacement
- Block transaction selection
- Expired transaction cleanup
- Queue statistics
- Safe transaction handling
=====================================================
*/

class BXPriorityQueue {

    constructor(options = {}) {

        this.queue = [];

        this.maxSize = options.maxSize ?? 100000;
        this.maxPerAddress = options.maxPerAddress ?? 500;

        this.validateConfig();

        this.stats = {
            enqueued: 0,
            dequeued: 0,
            removed: 0,
            rejected: 0,
            replaced: 0,
            evicted: 0,
            expired: 0
        };

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isSafeInteger(this.maxSize) ||
            this.maxSize < 1
        ) {
            throw new Error("INVALID_MAX_SIZE");
        }

        if (
            !Number.isSafeInteger(this.maxPerAddress) ||
            this.maxPerAddress < 1
        ) {
            throw new Error("INVALID_MAX_PER_ADDRESS");
        }

    }

    /* =====================================================
       TRANSACTION VALIDATION
    ===================================================== */

    validateTransaction(tx) {

        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            return {
                valid: false,
                code: "INVALID_TRANSACTION"
            };
        }

        if (
            typeof tx.hash !== "string" ||
            !tx.hash.trim()
        ) {
            return {
                valid: false,
                code: "INVALID_TRANSACTION_HASH"
            };
        }

        if (
            typeof tx.from !== "string" ||
            !tx.from.trim()
        ) {
            return {
                valid: false,
                code: "INVALID_SENDER"
            };
        }

        if (
            tx.fee !== undefined &&
            (
                !Number.isFinite(Number(tx.fee)) ||
                Number(tx.fee) < 0
            )
        ) {
            return {
                valid: false,
                code: "INVALID_FEE"
            };
        }

        if (
            tx.amount !== undefined &&
            (
                !Number.isFinite(Number(tx.amount)) ||
                Number(tx.amount) < 0
            )
        ) {
            return {
                valid: false,
                code: "INVALID_AMOUNT"
            };
        }

        if (
            tx.timestamp !== undefined &&
            (
                !Number.isFinite(Number(tx.timestamp)) ||
                Number(tx.timestamp) < 0
            )
        ) {
            return {
                valid: false,
                code: "INVALID_TIMESTAMP"
            };
        }

        if (
            tx.size !== undefined &&
            (
                !Number.isFinite(Number(tx.size)) ||
                Number(tx.size) < 0
            )
        ) {
            return {
                valid: false,
                code: "INVALID_SIZE"
            };
        }

        return {
            valid: true,
            code: "VALID"
        };

    }

    /* =====================================================
       PRIORITY
    ===================================================== */

    calculatePriority(tx) {

        const fee = Number(tx.fee ?? 0);
        const amount = Number(tx.amount ?? 0);

        const timestamp = Number(
            tx.timestamp ?? Date.now()
        );

        const age = Math.max(
            0,
            Date.now() - timestamp
        );

        const ageScore = age / 1000;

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

        this.queue.sort((a, b) => {

            const priorityDifference =
                b.priority - a.priority;

            if (priorityDifference !== 0) {
                return priorityDifference;
            }

            return (
                Number(a.timestamp ?? 0) -
                Number(b.timestamp ?? 0)
            );

        });

        return true;

    }

    /* =====================================================
       ADD
    ===================================================== */

    enqueue(tx) {

        const validation = this.validateTransaction(tx);

        if (!validation.valid) {
            this.stats.rejected++;
            return false;
        }

        if (this.find(tx.hash)) {
            this.stats.rejected++;
            return false;
        }

        if (this.isAddressLimited(tx.from)) {
            this.stats.rejected++;
            return false;
        }

        // Avoid modifying the caller's transaction object.
        const transaction = {
            ...tx,
            timestamp: Number(tx.timestamp ?? Date.now())
        };

        transaction.priority =
            this.calculatePriority(transaction);

        if (this.queue.length >= this.maxSize) {

            const lowest = this.queue[
                this.queue.length - 1
            ];

            if (
                !lowest ||
                transaction.priority <= lowest.priority
            ) {
                this.stats.rejected++;
                return false;
            }

            this.queue.pop();
            this.stats.evicted++;

        }

        this.queue.push(transaction);

        this.reorder();

        this.stats.enqueued++;

        return true;

    }

    /* =====================================================
       REMOVE
    ===================================================== */

    dequeue() {

        if (this.queue.length === 0) {
            return null;
        }

        const transaction = this.queue.shift();

        this.stats.dequeued++;

        return transaction;

    }

    remove(hash) {

        const index = this.queue.findIndex(
            tx => tx.hash === hash
        );

        if (index === -1) {
            return false;
        }

        this.queue.splice(index, 1);

        this.stats.removed++;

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

    isEmpty() {

        return this.queue.length === 0;

    }

    clear() {

        const removed = this.queue.length;

        this.queue = [];

        this.stats.removed += removed;

        return removed;

    }

    /* =====================================================
       BLOCK SELECTION
    ===================================================== */

    selectForBlock({
        maxTransactions = 1000,
        maxBlockBytes = 1000000
    } = {}) {

        if (
            !Number.isSafeInteger(maxTransactions) ||
            maxTransactions < 0
        ) {
            throw new Error("INVALID_MAX_TRANSACTIONS");
        }

        if (
            !Number.isFinite(maxBlockBytes) ||
            maxBlockBytes < 0
        ) {
            throw new Error("INVALID_MAX_BLOCK_BYTES");
        }

        const selected = [];

        let totalBytes = 0;

        for (const tx of this.queue) {

            if (selected.length >= maxTransactions) {
                break;
            }

            const size = Number(tx.size ?? 250);

            if (totalBytes + size > maxBlockBytes) {
                continue;
            }

            selected.push(tx);

            totalBytes += size;

        }

        return selected;

    }

    /* =====================================================
       REPLACE BY FEE
    ===================================================== */

    replaceTransaction(newTx) {

        const validation = this.validateTransaction(newTx);

        if (!validation.valid) {
            this.stats.rejected++;
            return false;
        }

        const oldTx = this.queue.find(
            tx =>
                tx.from === newTx.from &&
                tx.nonce === newTx.nonce
        );

        if (!oldTx) {
            return false;
        }

        if (oldTx.hash === newTx.hash) {
            return false;
        }

        if (
            Number(newTx.fee ?? 0) <=
            Number(oldTx.fee ?? 0)
        ) {
            return false;
        }

        // Build the replacement without removing the old
        // transaction until all checks have passed.
        const replacement = {
            ...newTx,
            timestamp: Number(newTx.timestamp ?? Date.now())
        };

        replacement.priority =
            this.calculatePriority(replacement);

        const index = this.queue.indexOf(oldTx);

        this.queue[index] = replacement;

        this.reorder();

        this.stats.replaced++;

        return true;

    }

    /* =====================================================
       ADDRESS CONTROL
    ===================================================== */

    countAddress(address) {

        return this.queue.filter(
            tx => tx.from === address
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

        if (this.queue.length === 0) {
            return null;
        }

        this.reorder();

        const removed = this.queue.pop();

        this.stats.evicted++;

        return removed;

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanup(maxAge = 3600000) {

        if (
            !Number.isFinite(maxAge) ||
            maxAge < 0
        ) {
            throw new Error("INVALID_MAX_AGE");
        }

        const now = Date.now();

        const originalSize = this.queue.length;

        this.queue = this.queue.filter(tx => {

            const timestamp = Number(tx.timestamp);

            if (!Number.isFinite(timestamp)) {
                return false;
            }

            const age = now - timestamp;

            return age <= maxAge;

        });

        const removed =
            originalSize - this.queue.length;

        this.stats.expired += removed;

        return removed;

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    find(hash) {

        return this.queue.find(
            tx => tx.hash === hash
        ) || null;

    }

    findByNonce(address, nonce) {

        return this.queue.find(
            tx =>
                tx.from === address &&
                tx.nonce === nonce
        ) || null;

    }

    /* =====================================================
       GET ALL
    ===================================================== */

    getAll() {

        return [...this.queue];

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStats() {

        const totalFees = this.queue.reduce(
            (sum, tx) =>
                sum + Number(tx.fee ?? 0),
            0
        );

        return {
            size: this.queue.length,
            maxSize: this.maxSize,
            maxPerAddress: this.maxPerAddress,
            totalFees,
            highestPriority:
                this.queue[0]?.priority ?? 0,
            lowestPriority:
                this.queue[this.queue.length - 1]?.priority ?? 0,
            ...this.stats
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const stats = this.getStats();

        return {
            status:
                stats.size <= this.maxSize
                    ? "healthy"
                    : "degraded",
            size: stats.size,
            maxSize: this.maxSize,
            capacity:
                Number(
                    (stats.size / this.maxSize * 100).toFixed(2)
                )
        };

    }

}

/* =====================================================
   EXPORT
===================================================== */

module.exports = BXPriorityQueue;
