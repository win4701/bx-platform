
'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL ENGINE
Version: 4.2.0
=====================================================

Responsibilities:
- Transaction admission
- Duplicate protection
- Priority-based transaction ordering
- Per-address transaction limits
- Pool capacity enforcement
- Transaction expiration
- Low-priority eviction
- Block transaction selection
- Event notifications
- Statistics and health monitoring

Compatibility:
- Preserves public method names
- Preserves singleton CommonJS export
- Exposes BXMempool constructor

=====================================================
*/

const crypto = require('crypto');
const EventEmitter = require('events');

class BXMempool extends EventEmitter {

    constructor(options = {}) {

        super();

        if (
            !options ||
            typeof options !== 'object' ||
            Array.isArray(options)
        ) {
            throw new TypeError('INVALID_MEMPOOL_OPTIONS');
        }

        this.config = {
            maxSize: options.maxSize ?? 50000,
            maxAge: options.maxAge ?? 3600000,
            maxPerAddress: options.maxPerAddress ?? 500,
            evictionBatchRatio:
                options.evictionBatchRatio ?? 0.05,
            minFee: options.minFee ?? 0,
            maxTransactionSize:
                options.maxTransactionSize ?? 1024 * 1024
        };

        this.transactions = new Map();

        this.stats = {
            totalTransactions: 0,
            accepted: 0,
            rejected: 0,
            removed: 0,
            expired: 0,
            evicted: 0,
            duplicates: 0,
            spamRejected: 0,
            capacityRejected: 0,
            cleanupRuns: 0
        };

        this.createdAt = Date.now();

        this.lastEventError = null;

        this.validateConfig();
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const positiveIntegers = [
            'maxSize',
            'maxAge',
            'maxPerAddress',
            'maxTransactionSize'
        ];

        for (const field of positiveIntegers) {

            const value = this.config[field];

            if (
                !Number.isSafeInteger(value) ||
                value <= 0
            ) {
                throw new RangeError(
                    `${field} must be a positive safe integer`
                );
            }
        }

        if (
            typeof this.config.evictionBatchRatio !== 'number' ||
            !Number.isFinite(this.config.evictionBatchRatio) ||
            this.config.evictionBatchRatio <= 0 ||
            this.config.evictionBatchRatio > 1
        ) {
            throw new RangeError(
                'evictionBatchRatio must be between 0 and 1'
            );
        }

        if (
            typeof this.config.minFee !== 'number' ||
            !Number.isFinite(this.config.minFee) ||
            this.config.minFee < 0
        ) {
            throw new RangeError(
                'minFee must be a non-negative number'
            );
        }

        return true;
    }

    /* =====================================================
       SAFE EVENT EMISSION
    ===================================================== */

    emitSafe(event, payload) {

        try {

            return super.emit(event, payload);

        } catch (error) {

            this.lastEventError = {
                event,
                message: error?.message || 'EVENT_LISTENER_ERROR',
                timestamp: Date.now()
            };

            return false;
        }
    }

    /* =====================================================
       TRANSACTION SERIALIZATION
    ===================================================== */

    serializeTransaction(tx) {

        if (
            !tx ||
            typeof tx !== 'object' ||
            Array.isArray(tx)
        ) {
            throw new TypeError(
                'Invalid transaction'
            );
        }

        let serialized;

        try {

            serialized = JSON.stringify(tx);

        } catch (error) {

            throw new TypeError(
                `Transaction serialization failed: ${error.message}`
            );
        }

        if (typeof serialized !== 'string') {
            throw new TypeError(
                'Transaction cannot be serialized'
            );
        }

        return serialized;
    }

    /* =====================================================
       TRANSACTION SIZE
    ===================================================== */

    getTransactionSize(tx) {

        const serialized =
            this.serializeTransaction(tx);

        return Buffer.byteLength(
            serialized,
            'utf8'
        );
    }

    /* =====================================================
       VALIDATE TRANSACTION
    ===================================================== */

    validateTransaction(tx) {

        if (
            !tx ||
            typeof tx !== 'object' ||
            Array.isArray(tx)
        ) {
            throw new TypeError(
                'Invalid transaction'
            );
        }

        if (
            typeof tx.hash !== 'string' ||
            tx.hash.trim() === ''
        ) {
            throw new Error(
                'Transaction hash is required'
            );
        }

        if (tx.hash.length > 256) {
            throw new Error(
                'Transaction hash is too long'
            );
        }

        if (
            tx.fee !== undefined &&
            (
                typeof tx.fee !== 'number' ||
                !Number.isFinite(tx.fee) ||
                tx.fee < this.config.minFee
            )
        ) {
            throw new Error(
                'Invalid transaction fee'
            );
        }

        if (
            tx.timestamp !== undefined &&
            (
                !Number.isSafeInteger(tx.timestamp) ||
                tx.timestamp < 0
            )
        ) {
            throw new Error(
                'Invalid transaction timestamp'
            );
        }

        if (
            tx.from !== undefined &&
            tx.from !== null &&
            typeof tx.from !== 'string'
        ) {
            throw new Error(
                'Invalid transaction sender'
            );
        }

        if (
            tx.priority !== undefined &&
            (
                typeof tx.priority !== 'number' ||
                !Number.isFinite(tx.priority)
            )
        ) {
            throw new Error(
                'Invalid transaction priority'
            );
        }

        const size = this.getTransactionSize(tx);

        if (
            size > this.config.maxTransactionSize
        ) {
            throw new Error(
                'Transaction exceeds maximum size'
            );
        }

        return true;
    }

    /* =====================================================
       TRANSACTION PRIORITY
    ===================================================== */

    calculatePriority(tx) {

        if (
            !tx ||
            typeof tx !== 'object'
        ) {
            return 0;
        }

        const fee = Number(tx.fee ?? 0);

        const explicitPriority =
            Number(tx.priority ?? 0);

        const safeFee =
            Number.isFinite(fee) && fee >= 0
                ? fee
                : 0;

        const safePriority =
            Number.isFinite(explicitPriority)
                ? explicitPriority
                : 0;

        const result = safeFee + safePriority;

        return Number.isFinite(result)
            ? result
            : 0;
    }

    /* =====================================================
       TRANSACTION AGE
    ===================================================== */

    getTransactionAge(tx, now = Date.now()) {

        if (
            !Number.isFinite(now) ||
            now < 0
        ) {
            throw new RangeError(
                'Invalid current timestamp'
            );
        }

        const timestamp = Number(tx?.timestamp);

        if (
            !Number.isFinite(timestamp) ||
            timestamp < 0
        ) {
            return Infinity;
        }

        return Math.max(
            0,
            now - timestamp
        );
    }

    /* =====================================================
       TRANSACTION COMPARATOR
    ===================================================== */

    comparePriority(a, b) {

        const difference =
            this.calculatePriority(b) -
            this.calculatePriority(a);

        if (
            Number.isFinite(difference) &&
            difference !== 0
        ) {
            return difference;
        }

        const timestampA =
            Number(a?.timestamp ?? 0);

        const timestampB =
            Number(b?.timestamp ?? 0);

        // Older transactions come first when priorities tie.
        return timestampA - timestampB;
    }

    /* =====================================================
       ADDRESS TRANSACTION COUNT
    ===================================================== */

    countByAddress(address) {

        if (
            address === undefined ||
            address === null
        ) {
            return 0;
        }

        let count = 0;

        for (const tx of this.transactions.values()) {

            if (tx.from === address) {
                count++;
            }
        }

        return count;
    }

    /* =====================================================
       SPAM CHECK
    ===================================================== */

    isSpam(address) {

        if (
            address === undefined ||
            address === null
        ) {
            return false;
        }

        return (
            this.countByAddress(address) >=
            this.config.maxPerAddress
        );
    }

    /* =====================================================
       REJECTION HANDLER
    ===================================================== */

    rejectTransaction(hash, reason, category = null) {

        this.stats.rejected++;

        if (category === 'duplicate') {
            this.stats.duplicates++;
        }

        if (category === 'spam') {
            this.stats.spamRejected++;
        }

        if (category === 'capacity') {
            this.stats.capacityRejected++;
        }

        this.emitSafe('transaction:rejected', {
            hash: hash ?? null,
            reason
        });

        return false;
    }

    /* =====================================================
       ADD TRANSACTION
    ===================================================== */

    add(tx) {

        let transaction;

        try {

            this.validateTransaction(tx);

            if (this.transactions.has(tx.hash)) {

                return this.rejectTransaction(
                    tx.hash,
                    'DUPLICATE_TRANSACTION',
                    'duplicate'
                );
            }

            if (
                tx.from !== undefined &&
                tx.from !== null &&
                this.isSpam(tx.from)
            ) {

                return this.rejectTransaction(
                    tx.hash,
                    'ADDRESS_LIMIT_REACHED',
                    'spam'
                );
            }

            const now = Date.now();

            transaction = {
                ...tx,
                timestamp: tx.timestamp ?? now
            };

            transaction.priority =
                this.calculatePriority(transaction);

            if (
                !Number.isFinite(transaction.priority)
            ) {
                throw new Error(
                    'INVALID_TRANSACTION_PRIORITY'
                );
            }

            // Do not evict existing transactions until the
            // incoming transaction has been evaluated.
            if (
                this.transactions.size >=
                this.config.maxSize
            ) {

                const candidates = [
                    ...this.transactions.values(),
                    transaction
                ];

                const retained = this.selectHighestPriority(
                    candidates,
                    this.config.maxSize
                );

                const retainedHashes = new Set(
                    retained.map(item => item.hash)
                );

                if (!retainedHashes.has(transaction.hash)) {

                    return this.rejectTransaction(
                        transaction.hash,
                        'MEMPOOL_FULL',
                        'capacity'
                    );
                }

                for (const existing of this.transactions.values()) {

                    if (
                        !retainedHashes.has(existing.hash)
                    ) {
                        this.transactions.delete(existing.hash);

                        this.stats.removed++;
                        this.stats.evicted++;

                        this.emitSafe(
                            'transaction:removed',
                            {
                                transaction: { ...existing },
                                reason: 'LOW_PRIORITY_EVICTION'
                            }
                        );
                    }
                }
            }

            this.transactions.set(
                transaction.hash,
                transaction
            );

            this.stats.accepted++;
            this.stats.totalTransactions++;

            this.emitSafe(
                'transaction:added',
                { ...transaction }
            );

            return true;

        } catch (error) {

            return this.rejectTransaction(
                tx?.hash,
                error.message
            );
        }
    }

    /* =====================================================
       REMOVE TRANSACTION
    ===================================================== */

    remove(hash, reason = 'MANUAL') {

        if (
            typeof hash !== 'string' ||
            hash.trim() === ''
        ) {
            return false;
        }

        const tx = this.transactions.get(hash);

        if (!tx) {
            return false;
        }

        this.transactions.delete(hash);

        this.stats.removed++;

        this.emitSafe('transaction:removed', {
            transaction: { ...tx },
            reason
        });

        return true;
    }

    /* =====================================================
       GET TRANSACTION
    ===================================================== */

    get(hash) {

        const tx = this.transactions.get(hash);

        return tx
            ? { ...tx }
            : undefined;
    }

    /* =====================================================
       CHECK TRANSACTION
    ===================================================== */

    has(hash) {

        return this.transactions.has(hash);
    }

    /* =====================================================
       SELECT HIGHEST PRIORITY
    ===================================================== */

    selectHighestPriority(transactions, limit) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                'Invalid transaction limit'
            );
        }

        return [...transactions]
            .sort((a, b) =>
                this.comparePriority(a, b)
            )
            .slice(0, limit);
    }

    /* =====================================================
       PENDING TRANSACTIONS
    ===================================================== */

    getPending(limit = 1000) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                'limit must be a non-negative integer'
            );
        }

        return this.selectHighestPriority(
            [...this.transactions.values()],
            limit
        ).map(tx => ({ ...tx }));
    }

    /* =====================================================
       BLOCK SELECTION
    ===================================================== */

    selectForBlock(maxTx = 1000) {

        if (
            !Number.isSafeInteger(maxTx) ||
            maxTx < 0
        ) {
            throw new RangeError(
                'maxTx must be a non-negative integer'
            );
        }

        return this.getPending(maxTx);
    }

    /* =====================================================
       CLEANUP EXPIRED TRANSACTIONS
    ===================================================== */

    cleanup(now = Date.now()) {

        if (
            !Number.isFinite(now) ||
            now < 0
        ) {
            throw new RangeError(
                'Invalid cleanup timestamp'
            );
        }

        let removed = 0;

        this.stats.cleanupRuns++;

        for (const [hash, tx] of this.transactions) {

            const age = this.getTransactionAge(
                tx,
                now
            );

            if (age > this.config.maxAge) {

                this.transactions.delete(hash);

                removed++;

                this.stats.removed++;
                this.stats.expired++;

                this.emitSafe('transaction:removed', {
                    transaction: { ...tx },
                    reason: 'EXPIRED'
                });
            }
        }

        this.emitSafe('cleanup:completed', {
            removed,
            remaining: this.transactions.size,
            timestamp: now
        });

        return removed;
    }

    /* =====================================================
       EVICT LOW PRIORITY
    ===================================================== */

    evictLowPriority() {

        if (!this.transactions.size) {
            return 0;
        }

        const transactions = [
            ...this.transactions.values()
        ].sort((a, b) =>
            this.comparePriority(a, b)
        );

        const removeCount = Math.max(
            1,
            Math.ceil(
                this.config.maxSize *
                this.config.evictionBatchRatio
            )
        );

        const candidates = transactions.slice(
            -Math.min(
                removeCount,
                transactions.length
            )
        );

        let removed = 0;

        for (const tx of candidates) {

            if (this.transactions.delete(tx.hash)) {

                removed++;

                this.stats.removed++;
                this.stats.evicted++;

                this.emitSafe('transaction:removed', {
                    transaction: { ...tx },
                    reason: 'LOW_PRIORITY_EVICTION'
                });
            }
        }

        this.emitSafe('eviction:completed', {
            removed,
            remaining: this.transactions.size
        });

        return removed;
    }

    /* =====================================================
       GET ALL TRANSACTIONS
    ===================================================== */

    getAll() {

        return [...this.transactions.values()]
            .map(tx => ({ ...tx }));
    }

    /* =====================================================
       GET STATISTICS
    ===================================================== */

    getStats() {

        let memory = null;

        if (
            typeof process !== 'undefined' &&
            typeof process.memoryUsage === 'function'
        ) {
            memory = process.memoryUsage();
        }

        return {
            version: '4.2.0',

            size: this.transactions.size,

            maxSize: this.config.maxSize,

            pending: this.transactions.size,

            accepted: this.stats.accepted,

            rejected: this.stats.rejected,

            removed: this.stats.removed,

            expired: this.stats.expired,

            evicted: this.stats.evicted,

            duplicates: this.stats.duplicates,

            spamRejected: this.stats.spamRejected,

            capacityRejected:
                this.stats.capacityRejected,

            cleanupRuns: this.stats.cleanupRuns,

            totalTransactions:
                this.stats.totalTransactions,

            memory,

            lastEventError: this.lastEventError
                ? { ...this.lastEventError }
                : null
        };
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const size = this.transactions.size;

        const usage = (
            size / this.config.maxSize
        ) * 100;

        return {
            version: '4.2.0',

            healthy: size <= this.config.maxSize,

            size,

            maxSize: this.config.maxSize,

            usagePercent: Number(
                usage.toFixed(2)
            ),

            remainingCapacity: Math.max(
                0,
                this.config.maxSize - size
            ),

            eventListenerError: Boolean(
                this.lastEventError
            )
        };
    }

    /* =====================================================
       CLEAR MEMPOOL
    ===================================================== */

    clear() {

        const removed = this.transactions.size;

        this.transactions.clear();

        this.stats.removed += removed;

        this.emitSafe('mempool:cleared', {
            removed,
            timestamp: Date.now()
        });

        return removed;
    }

    /* =====================================================
       RESET STATISTICS
    ===================================================== */

    resetStats() {

        for (const key of Object.keys(this.stats)) {
            this.stats[key] = 0;
        }

        this.lastEventError = null;

        return true;
    }

    /* =====================================================
       GENERATE HASH
    ===================================================== */

    generateHash(data) {

        if (data === undefined) {
            throw new TypeError(
                'Hash input is required'
            );
        }

        const serialized = JSON.stringify(data);

        if (typeof serialized !== 'string') {
            throw new TypeError(
                'Data cannot be serialized'
            );
        }

        return crypto
            .createHash('sha256')
            .update(serialized, 'utf8')
            .digest('hex');
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    getConfig() {

        return {
            ...this.config
        };
    }

    /* =====================================================
       SHUTDOWN
    ===================================================== */

    shutdown() {

        this.clear();

        this.removeAllListeners();

        return true;
    }
}

/* =====================================================
   EXPORT
===================================================== */

const mempool = new BXMempool();

module.exports = mempool;

module.exports.BXMempool = BXMempool;
