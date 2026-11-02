
'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL EVICTION ENGINE
Version: 4.2.0
=====================================================

Responsibilities:
- Expired transaction removal
- Low-fee transaction removal
- Invalid transaction removal
- Duplicate transaction removal
- Spam and blacklist filtering
- Memory and pool limit enforcement
- Priority-based eviction
- Cleanup reports and statistics

Compatibility:
- Preserves public method names
- Preserves singleton CommonJS export

IMPORTANT:
This module manages local mempool eviction.
Consensus and transaction validity must be verified
by their respective protocol components.
=====================================================
*/

class BXEvictionEngine {

    constructor(config = {}) {

        if (
            !config ||
            typeof config !== 'object' ||
            Array.isArray(config)
        ) {
            throw new TypeError('INVALID_EVICTION_CONFIG');
        }

        this.config = {
            maxPoolSize: config.maxPoolSize ?? 100000,
            maxMemoryMB: config.maxMemoryMB ?? 512,
            transactionTTL: config.transactionTTL ?? 86400000,
            lowFeeThreshold: config.lowFeeThreshold ?? 0.0001,
            cleanupBatch: config.cleanupBatch ?? 500,
            memoryTargetRatio: config.memoryTargetRatio ?? 0.85,
            protectedPriority: config.protectedPriority ?? Infinity
        };

        this.stats = {
            cleanupRuns: 0,
            totalRemoved: 0,
            expiredRemoved: 0,
            lowFeeRemoved: 0,
            invalidRemoved: 0,
            duplicateRemoved: 0,
            spamRemoved: 0,
            blacklistedRemoved: 0,
            poolLimitRemoved: 0,
            memoryLimitRemoved: 0
        };

        this.lastReport = null;

        this.validateConfig();
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const positiveIntegerFields = [
            'maxPoolSize',
            'cleanupBatch',
            'transactionTTL'
        ];

        for (const field of positiveIntegerFields) {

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
            typeof this.config.maxMemoryMB !== 'number' ||
            !Number.isFinite(this.config.maxMemoryMB) ||
            this.config.maxMemoryMB <= 0
        ) {
            throw new RangeError(
                'maxMemoryMB must be a positive finite number'
            );
        }

        if (
            typeof this.config.lowFeeThreshold !== 'number' ||
            !Number.isFinite(this.config.lowFeeThreshold) ||
            this.config.lowFeeThreshold < 0
        ) {
            throw new RangeError(
                'lowFeeThreshold must be non-negative'
            );
        }

        if (
            typeof this.config.memoryTargetRatio !== 'number' ||
            !Number.isFinite(this.config.memoryTargetRatio) ||
            this.config.memoryTargetRatio <= 0 ||
            this.config.memoryTargetRatio > 1
        ) {
            throw new RangeError(
                'memoryTargetRatio must be between 0 and 1'
            );
        }

        if (
            typeof this.config.protectedPriority !== 'number' ||
            Number.isNaN(this.config.protectedPriority)
        ) {
            throw new RangeError(
                'protectedPriority must be a valid number'
            );
        }

        return true;
    }

    /* =====================================================
       INPUT HELPERS
    ===================================================== */

    validateTransactions(transactions) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return true;
    }

    getFee(tx) {

        const fee = Number(tx?.fee ?? 0);

        return Number.isFinite(fee) && fee >= 0
            ? fee
            : 0;
    }

    getPriority(tx) {

        const priority = Number(tx?.priority ?? 0);

        return Number.isFinite(priority)
            ? priority
            : 0;
    }

    getTimestamp(tx) {

        const timestamp = Number(tx?.timestamp);

        return Number.isFinite(timestamp) && timestamp >= 0
            ? timestamp
            : NaN;
    }

    isValidTransaction(tx) {

        return (
            tx !== null &&
            typeof tx === 'object' &&
            !Array.isArray(tx) &&
            tx.valid !== false &&
            typeof tx.hash === 'string' &&
            tx.hash.trim() !== ''
        );
    }

    isProtected(tx) {

        return (
            this.getPriority(tx) >=
            this.config.protectedPriority
        );
    }

    /* =====================================================
       EXPIRED TRANSACTIONS
    ===================================================== */

    removeExpired(transactions, now = Date.now()) {

        this.validateTransactions(transactions);

        if (
            !Number.isFinite(now) ||
            now < 0
        ) {
            throw new RangeError(
                'Invalid cleanup timestamp'
            );
        }

        return transactions.filter(tx => {

            const timestamp = this.getTimestamp(tx);

            if (!Number.isFinite(timestamp)) {
                return false;
            }

            const age = now - timestamp;

            return (
                age >= 0 &&
                age < this.config.transactionTTL
            );
        });
    }

    /* =====================================================
       LOW FEE EVICTION
    ===================================================== */

    removeLowFee(transactions) {

        this.validateTransactions(transactions);

        return transactions.filter(tx => {

            if (this.isProtected(tx)) {
                return true;
            }

            return (
                this.getFee(tx) >=
                this.config.lowFeeThreshold
            );
        });
    }

    /* =====================================================
       INVALID TRANSACTIONS
    ===================================================== */

    removeInvalid(transactions) {

        this.validateTransactions(transactions);

        return transactions.filter(tx =>
            this.isValidTransaction(tx)
        );
    }

    /* =====================================================
       DUPLICATE HASHES
    ===================================================== */

    removeDuplicates(transactions) {

        this.validateTransactions(transactions);

        const seen = new Set();

        return transactions.filter(tx => {

            const hash = tx?.hash;

            if (
                typeof hash !== 'string' ||
                hash.trim() === ''
            ) {
                return false;
            }

            if (seen.has(hash)) {
                return false;
            }

            seen.add(hash);

            return true;
        });
    }

    /* =====================================================
       SPAM REMOVAL
    ===================================================== */

    removeSpam(transactions) {

        this.validateTransactions(transactions);

        return transactions.filter(tx =>
            tx.spam !== true
        );
    }

    /* =====================================================
       BLACKLIST REMOVAL
    ===================================================== */

    removeBlacklisted(transactions, blacklist = []) {

        this.validateTransactions(transactions);

        if (!Array.isArray(blacklist)) {
            throw new TypeError(
                'blacklist must be an array'
            );
        }

        const blocked = new Set(
            blacklist
                .filter(address =>
                    typeof address === 'string'
                )
                .map(address => address.trim())
                .filter(Boolean)
        );

        return transactions.filter(tx => {

            if (
                tx.from === undefined ||
                tx.from === null
            ) {
                return true;
            }

            return !blocked.has(String(tx.from).trim());
        });
    }

    /* =====================================================
       EVICTION PRIORITY
    ===================================================== */

    comparePriority(a, b) {

        const priorityDifference =
            this.getPriority(b) -
            this.getPriority(a);

        if (
            Number.isFinite(priorityDifference) &&
            priorityDifference !== 0
        ) {
            return priorityDifference;
        }

        const feeDifference =
            this.getFee(b) -
            this.getFee(a);

        if (feeDifference !== 0) {
            return feeDifference;
        }

        const timestampA = this.getTimestamp(a);
        const timestampB = this.getTimestamp(b);

        if (!Number.isFinite(timestampA)) {
            return 1;
        }

        if (!Number.isFinite(timestampB)) {
            return -1;
        }

        return timestampB - timestampA;
    }

    /* =====================================================
       FEE PRIORITY
    ===================================================== */

    feeEviction(transactions) {

        this.validateTransactions(transactions);

        return [...transactions].sort((a, b) => {

            const feeDifference =
                this.getFee(b) - this.getFee(a);

            if (feeDifference !== 0) {
                return feeDifference;
            }

            return (
                this.getPriority(b) -
                this.getPriority(a)
            );
        });
    }

    /* =====================================================
       PRIORITY-BASED LIMIT
    ===================================================== */

    selectByPriority(transactions, limit) {

        this.validateTransactions(transactions);

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                'Invalid transaction limit'
            );
        }

        if (transactions.length <= limit) {
            return [...transactions];
        }

        const sorted = [...transactions].sort(
            (a, b) => this.comparePriority(a, b)
        );

        const protectedTransactions = sorted.filter(
            tx => this.isProtected(tx)
        );

        const normalTransactions = sorted.filter(
            tx => !this.isProtected(tx)
        );

        if (protectedTransactions.length >= limit) {
            return protectedTransactions;
        }

        return [
            ...protectedTransactions,
            ...normalTransactions.slice(
                0,
                limit - protectedTransactions.length
            )
        ];
    }

    /* =====================================================
       POOL LIMIT
    ===================================================== */

    enforcePoolLimit(transactions) {

        this.validateTransactions(transactions);

        return this.selectByPriority(
            transactions,
            this.config.maxPoolSize
        );
    }

    /* =====================================================
       MEMORY USAGE
    ===================================================== */

    getMemoryUsageMB() {

        if (
            typeof process !== 'undefined' &&
            typeof process.memoryUsage === 'function'
        ) {
            const usage = process.memoryUsage();

            return usage.heapUsed / 1024 / 1024;
        }

        return 0;
    }

    /* =====================================================
       MEMORY LIMIT
    ===================================================== */

    enforceMemoryLimit(transactions, memoryUsageMB) {

        this.validateTransactions(transactions);

        const usage = memoryUsageMB === undefined
            ? this.getMemoryUsageMB()
            : Number(memoryUsageMB);

        if (
            !Number.isFinite(usage) ||
            usage < 0
        ) {
            throw new RangeError(
                'Invalid memory usage'
            );
        }

        if (usage < this.config.maxMemoryMB) {
            return [...transactions];
        }

        const targetCount = Math.floor(
            transactions.length *
            this.config.memoryTargetRatio
        );

        return this.selectByPriority(
            transactions,
            targetCount
        );
    }

    /* =====================================================
       CLEANUP PIPELINE
    ===================================================== */

    cleanup(transactions, options = {}) {

        this.validateTransactions(transactions);

        if (
            !options ||
            typeof options !== 'object' ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                'Invalid cleanup options'
            );
        }

        const now = options.now ?? Date.now();

        if (
            !Number.isFinite(now) ||
            now < 0
        ) {
            throw new RangeError(
                'Invalid cleanup timestamp'
            );
        }

        const beforeCount = transactions.length;

        const removed = {
            invalid: 0,
            duplicate: 0,
            spam: 0,
            expired: 0,
            lowFee: 0,
            blacklisted: 0,
            poolLimit: 0,
            memoryLimit: 0
        };

        let result = [...transactions];

        const applyFilter = (next, reason) => {

            removed[reason] +=
                result.length - next.length;

            result = next;
        };

        // 1. Invalid records.
        applyFilter(
            this.removeInvalid(result),
            'invalid'
        );

        // 2. Duplicate transaction hashes.
        applyFilter(
            this.removeDuplicates(result),
            'duplicate'
        );

        // 3. Spam records.
        applyFilter(
            this.removeSpam(result),
            'spam'
        );

        // 4. Expired records.
        applyFilter(
            this.removeExpired(result, now),
            'expired'
        );

        // 5. Low-fee records.
        applyFilter(
            this.removeLowFee(result),
            'lowFee'
        );

        // 6. Blacklisted senders.
        applyFilter(
            this.removeBlacklisted(
                result,
                options.blacklist ?? []
            ),
            'blacklisted'
        );

        // 7. Pool capacity.
        const beforePoolLimit = result.length;

        result = this.enforcePoolLimit(result);

        removed.poolLimit +=
            beforePoolLimit - result.length;

        // 8. Memory pressure.
        const memoryUsageMB = options.memoryUsageMB;

        const beforeMemoryLimit = result.length;

        result = this.enforceMemoryLimit(
            result,
            memoryUsageMB
        );

        removed.memoryLimit +=
            beforeMemoryLimit - result.length;

        // 9. Bounded cleanup batch.
        const totalRemoved = beforeCount - result.length;

        const batchLimit = this.config.cleanupBatch;

        if (totalRemoved > batchLimit) {

            // Retain the highest-priority records when the
            // cleanup batch limit is exceeded.
            const removedCount = totalRemoved - batchLimit;

            const restored = [...transactions]
                .filter(tx =>
                    !result.some(item =>
                        item?.hash === tx?.hash
                    )
                )
                .sort((a, b) =>
                    this.comparePriority(b, a)
                )
                .slice(0, removedCount);

            result = [
                ...result,
                ...restored
            ];

            result.sort((a, b) =>
                this.comparePriority(a, b)
            );
        }

        const afterCount = result.length;

        const actualRemoved = beforeCount - afterCount;

        // Recalculate report categories if batch limiting
        // retained transactions.
        if (actualRemoved !== totalRemoved) {

            const difference = totalRemoved - actualRemoved;

            removed.memoryLimit = Math.max(
                0,
                removed.memoryLimit - difference
            );
        }

        this.updateStatistics(
            removed,
            actualRemoved
        );

        const measuredMemory = memoryUsageMB === undefined
            ? this.getMemoryUsageMB()
            : memoryUsageMB;

        this.lastReport = {
            version: '4.2.0',
            before: beforeCount,
            after: afterCount,
            removed: actualRemoved,
            reasons: { ...removed },
            memoryUsageMB: measuredMemory,
            timestamp: now
        };

        return result;
    }

    /* =====================================================
       STATISTICS UPDATE
    ===================================================== */

    updateStatistics(removed, totalRemoved) {

        this.stats.cleanupRuns++;

        this.stats.totalRemoved += totalRemoved;

        this.stats.invalidRemoved += removed.invalid;

        this.stats.duplicateRemoved += removed.duplicate;

        this.stats.spamRemoved += removed.spam;

        this.stats.expiredRemoved += removed.expired;

        this.stats.lowFeeRemoved += removed.lowFee;

        this.stats.blacklistedRemoved +=
            removed.blacklisted;

        this.stats.poolLimitRemoved +=
            removed.poolLimit;

        this.stats.memoryLimitRemoved +=
            removed.memoryLimit;

        return true;
    }

    /* =====================================================
       EVICTION REPORT
    ===================================================== */

    report(beforeCount, afterCount, reasons = {}) {

        if (
            !Number.isSafeInteger(beforeCount) ||
            !Number.isSafeInteger(afterCount) ||
            beforeCount < 0 ||
            afterCount < 0 ||
            afterCount > beforeCount
        ) {
            throw new RangeError(
                'Invalid report counts'
            );
        }

        if (
            !reasons ||
            typeof reasons !== 'object' ||
            Array.isArray(reasons)
        ) {
            throw new TypeError(
                'Invalid report reasons'
            );
        }

        return {
            version: '4.2.0',
            before: beforeCount,
            after: afterCount,
            removed: beforeCount - afterCount,
            reasons: { ...reasons },
            timestamp: Date.now()
        };
    }

    /* =====================================================
       LAST REPORT
    ===================================================== */

    getLastReport() {

        if (!this.lastReport) {
            return null;
        }

        return {
            ...this.lastReport,
            reasons: {
                ...this.lastReport.reasons
            }
        };
    }

    /* =====================================================
       TRANSACTION STATISTICS
    ===================================================== */

    statistics(transactions) {

        this.validateTransactions(transactions);

        const fees = transactions.map(tx =>
            this.getFee(tx)
        );

        const totalFee = fees.reduce(
            (sum, fee) => sum + fee,
            0
        );

        return {
            count: transactions.length,

            highestFee: fees.length
                ? Math.max(...fees)
                : 0,

            lowestFee: fees.length
                ? Math.min(...fees)
                : 0,

            averageFee: fees.length
                ? totalFee / fees.length
                : 0,

            totalFees: totalFee
        };
    }

    /* =====================================================
       ENGINE STATISTICS
    ===================================================== */

    getStats() {

        return {
            version: '4.2.0',
            ...this.stats
        };
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const memoryUsageMB = this.getMemoryUsageMB();

        return {
            version: '4.2.0',

            healthy:
                memoryUsageMB < this.config.maxMemoryMB,

            memoryUsageMB,

            maxMemoryMB: this.config.maxMemoryMB,

            memoryUsagePercent:
                memoryUsageMB > 0
                    ? (
                        memoryUsageMB /
                        this.config.maxMemoryMB
                    ) * 100
                    : 0,

            maxPoolSize: this.config.maxPoolSize,

            cleanupBatch: this.config.cleanupBatch,

            cleanupRuns: this.stats.cleanupRuns,

            totalRemoved: this.stats.totalRemoved
        };
    }

    /* =====================================================
       RESET STATISTICS
    ===================================================== */

    resetStatistics() {

        for (const key of Object.keys(this.stats)) {
            this.stats[key] = 0;
        }

        this.lastReport = null;

        return true;
    }
}

/* =====================================================
   SINGLETON EXPORT
===================================================== */

const evictionEngine = new BXEvictionEngine();

module.exports = evictionEngine;
module.exports.BXEvictionEngine = BXEvictionEngine;
