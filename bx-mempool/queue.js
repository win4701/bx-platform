
"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION PRIORITY QUEUE
Version: 4.2.0
=====================================================

Features:
- Dynamic priority-based transaction ordering
- Maximum queue size
- Per-address transaction limits
- Duplicate transaction protection
- Fee-based transaction replacement
- Block transaction selection
- Expired transaction cleanup
- Safe transaction handling
- Configuration and statistics
=====================================================
*/

class BXPriorityQueue {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new Error("INVALID_OPTIONS");
        }

        this.maxSize = options.maxSize ?? 100000;
        this.maxPerAddress = options.maxPerAddress ?? 500;

        this.queue = [];

        this.stats = {
            enqueued: 0,
            dequeued: 0,
            removed: 0,
            rejected: 0,
            replaced: 0,
            evicted: 0,
            expired: 0
        };

        this.validateConfig();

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

        return true;

    }

    getConfig() {

        return {
            maxSize: this.maxSize,
            maxPerAddress: this.maxPerAddress
        };

    }

    /* =====================================================
       SAFE HELPERS
    ===================================================== */

    incrementStat(name, amount = 1) {

        if (
            !Object.prototype.hasOwnProperty.call(
                this.stats,
                name
            )
        ) {
            return false;
        }

        if (
            !Number.isSafeInteger(amount) ||
            amount < 0
        ) {
            return false;
        }

        const next = this.stats[name] + amount;

        if (!Number.isSafeInteger(next)) {
            return false;
        }

        this.stats[name] = next;

        return true;

    }

    toNumber(value, fallback = 0) {

        if (
            typeof value !== "number" &&
            typeof value !== "string"
        ) {
            return fallback;
        }

        if (
            typeof value === "string" &&
            !value.trim()
        ) {
            return fallback;
        }

        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : fallback;

    }

    cloneTransaction(tx) {

        if (!tx || typeof tx !== "object") {
            return null;
        }

        return {
            ...tx
        };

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

        if (tx.fee !== undefined) {

            const fee = this.toNumber(tx.fee, NaN);

            if (
                !Number.isFinite(fee) ||
                fee < 0
            ) {
                return {
                    valid: false,
                    code: "INVALID_FEE"
                };
            }

        }

        if (tx.amount !== undefined) {

            const amount = this.toNumber(
                tx.amount,
                NaN
            );

            if (
                !Number.isFinite(amount) ||
                amount < 0
            ) {
                return {
                    valid: false,
                    code: "INVALID_AMOUNT"
                };
            }

        }

        if (tx.timestamp !== undefined) {

            const timestamp = this.toNumber(
                tx.timestamp,
                NaN
            );

            if (
                !Number.isFinite(timestamp) ||
                timestamp < 0
            ) {
                return {
                    valid: false,
                    code: "INVALID_TIMESTAMP"
                };
            }

        }

        if (tx.size !== undefined) {

            const size = this.toNumber(
                tx.size,
                NaN
            );

            if (
                !Number.isFinite(size) ||
                size < 0
            ) {
                return {
                    valid: false,
                    code: "INVALID_SIZE"
                };
            }

        }

        if (tx.nonce !== undefined) {

            const nonce = this.toNumber(
                tx.nonce,
                NaN
            );

            if (
                !Number.isSafeInteger(nonce) ||
                nonce < 0
            ) {
                return {
                    valid: false,
                    code: "INVALID_NONCE"
                };
            }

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

        const fee = this.toNumber(
            tx.fee,
            0
        );

        const amount = this.toNumber(
            tx.amount,
            0
        );

        const timestamp = this.toNumber(
            tx.timestamp,
            Date.now()
        );

        const age = Math.max(
            0,
            Date.now() - timestamp
        );

        const ageScore = age / 1000;

        const priority =
            fee * 100 +
            amount * 0.00001 +
            ageScore;

        return Number.isFinite(priority)
            ? priority
            : Number.MAX_SAFE_INTEGER;

    }

    /* =====================================================
       ORDER
    ===================================================== */

    reorder() {

        // Recalculate priority so transaction age
        // remains reflected in the current ordering.

        for (const tx of this.queue) {

            tx.priority = this.calculatePriority(tx);

        }

        this.queue.sort((a, b) => {

            const difference =
                b.priority - a.priority;

            if (difference !== 0) {
                return difference;
            }

            return (
                Number(a.timestamp ?? 0) -
                Number(b.timestamp ?? 0)
            );

        });

        return true;

    }

    /* =====================================================
       DUPLICATE CHECK
    ===================================================== */

    hasHash(hash, excludedTransaction = null) {

        return this.queue.some(tx => {

            if (tx === excludedTransaction) {
                return false;
            }

            return tx.hash === hash;

        });

    }

    /* =====================================================
       ADD
    ===================================================== */

    enqueue(tx) {

        const validation = this.validateTransaction(tx);

        if (!validation.valid) {

            this.incrementStat("rejected");

            return false;

        }

        if (this.hasHash(tx.hash)) {

            this.incrementStat("rejected");

            return false;

        }

        if (this.isAddressLimited(tx.from)) {

            this.incrementStat("rejected");

            return false;

        }

        const transaction = {
            ...tx,
            timestamp: this.toNumber(
                tx.timestamp,
                Date.now()
            )
        };

        transaction.priority =
            this.calculatePriority(transaction);

        if (this.queue.length >= this.maxSize) {

            this.reorder();

            const lowest = this.queue[
                this.queue.length - 1
            ];

            if (
                !lowest ||
                transaction.priority <= lowest.priority
            ) {

                this.incrementStat("rejected");

                return false;

            }

            this.queue.pop();

            this.incrementStat("evicted");

        }

        this.queue.push(transaction);

        this.reorder();

        this.incrementStat("enqueued");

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

        this.incrementStat("dequeued");

        return this.cloneTransaction(transaction);

    }

    remove(hash) {

        const index = this.queue.findIndex(
            tx => tx.hash === hash
        );

        if (index === -1) {
            return false;
        }

        this.queue.splice(index, 1);

        this.incrementStat("removed");

        return true;

    }

    /* =====================================================
       GETTERS
    ===================================================== */

    peek() {

        return this.cloneTransaction(
            this.queue[0]
        );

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

        this.incrementStat("removed", removed);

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

        this.reorder();

        const selected = [];

        let totalBytes = 0;

        for (const tx of this.queue) {

            if (selected.length >= maxTransactions) {
                break;
            }

            const size = this.toNumber(
                tx.size,
                250
            );

            if (totalBytes + size > maxBlockBytes) {
                continue;
            }

            selected.push(
                this.cloneTransaction(tx)
            );

            totalBytes += size;

        }

        return selected;

    }

    /* =====================================================
       REPLACE BY FEE
    ===================================================== */

    replaceTransaction(newTx) {

        const validation = this.validateTransaction(
            newTx
        );

        if (!validation.valid) {

            this.incrementStat("rejected");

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

        // A replacement must not reuse another
        // transaction's hash.

        if (this.hasHash(newTx.hash, oldTx)) {

            this.incrementStat("rejected");

            return false;

        }

        const oldFee = this.toNumber(
            oldTx.fee,
            0
        );

        const newFee = this.toNumber(
            newTx.fee,
            0
        );

        if (newFee <= oldFee) {
            return false;
        }

        const replacement = {
            ...newTx,
            timestamp: this.toNumber(
                newTx.timestamp,
                Date.now()
            )
        };

        replacement.priority =
            this.calculatePriority(replacement);

        const index = this.queue.indexOf(oldTx);

        if (index === -1) {
            return false;
        }

        this.queue[index] = replacement;

        this.reorder();

        this.incrementStat("replaced");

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

        this.incrementStat("evicted");

        return this.cloneTransaction(removed);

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

            const timestamp = this.toNumber(
                tx.timestamp,
                NaN
            );

            if (!Number.isFinite(timestamp)) {
                return false;
            }

            const age = now - timestamp;

            return age <= maxAge;

        });

        const removed =
            originalSize - this.queue.length;

        this.incrementStat("expired", removed);

        return removed;

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    find(hash) {

        const transaction = this.queue.find(
            tx => tx.hash === hash
        );

        return this.cloneTransaction(transaction);

    }

    findByNonce(address, nonce) {

        const transaction = this.queue.find(
            tx =>
                tx.from === address &&
                tx.nonce === nonce
        );

        return this.cloneTransaction(transaction);

    }

    /* =====================================================
       GET ALL
    ===================================================== */

    getAll() {

        return this.queue.map(
            tx => this.cloneTransaction(tx)
        );

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStats() {

        const totalFees = this.queue.reduce(
            (sum, tx) => {

                return sum + this.toNumber(
                    tx.fee,
                    0
                );

            },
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
                this.queue[
                    this.queue.length - 1
                ]?.priority ?? 0,

            ...this.stats

        };

    }

    /* =====================================================
       RESET STATS
    ===================================================== */

    resetStats() {

        for (const key of Object.keys(this.stats)) {

            this.stats[key] = 0;

        }

        return true;

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const stats = this.getStats();

        const capacity = Number(
            (
                stats.size /
                this.maxSize *
                100
            ).toFixed(2)
        );

        return {

            status:
                stats.size <= this.maxSize
                    ? "healthy"
                    : "degraded",

            size: stats.size,

            maxSize: this.maxSize,

            capacity,

            isFull:
                stats.size >= this.maxSize

        };

    }

}

/* =====================================================
   EXPORT
===================================================== */

module.exports = BXPriorityQueue;
