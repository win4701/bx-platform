'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL EVICTION ENGINE
Version: 3.0.0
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
- Preserves V2 public method names
- Preserves singleton CommonJS export

IMPORTANT:
This module manages local mempool eviction.
Consensus and transaction validity must be verified
by their respective protocol components.
=====================================================
*/

const os = require('os');

class BXEvictionEngine {

    constructor(config = {}) {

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

            if (
                !Number.isSafeInteger(this.config[field]) ||
                this.config[field] <= 0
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
                'maxMemoryMB must be a positive number'
            );
        }

        if (
            typeof this.config.lowFeeThreshold !== 'number' ||
            !Number.isFinite(this.config.lowFeeThreshold) ||
            this.config.lowFeeThreshold < 0
        ) {
            throw new RangeError(
                'lowFeeThreshold must be a non-negative number'
            );
        }

        if (
            typeof this.config.memoryTargetRatio !== 'number' ||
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
                'protectedPriority must be a number'
            );
        }

    }

    /* =====================================================
       TRANSACTION HELPERS
    ===================================================== */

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

        return Number(tx?.timestamp);

    }

    isValidTransaction(tx) {

        return (
            tx !== null &&
            typeof tx === 'object' &&
            !Array.isArray(tx) &&
            tx.valid !== false
        );

    }

    /* =====================================================
       EXPIRED TRANSACTIONS
    ===================================================== */

    removeExpired(transactions, now = Date.now()) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return transactions.filter(tx => {

            const timestamp = this.getTimestamp(tx);

            if (
                !Number.isFinite(timestamp) ||
                timestamp < 0
            ) {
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

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return transactions.filter(tx => {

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

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return transactions.filter(tx =>
            this.isValidTransaction(tx)
        );

    }

    /* =====================================================
       DUPLICATE HASHES
    ===================================================== */

    removeDuplicates(transactions) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        const seen = new Set();

        return transactions.filter(tx => {

            const hash = tx?.hash;

            // Transactions without a hash are handled
            // by invalid transaction validation.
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

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return transactions.filter(tx =>
            tx.spam !== true
        );

    }

    /* =====================================================
       BLACKLIST REMOVAL
    ===================================================== */

    removeBlacklisted(transactions, blacklist = []) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        if (!Array.isArray(blacklist)) {
            throw new TypeError(
                'blacklist must be an array'
            );
        }

        const blocked = new Set(
            blacklist.map(address => String(address))
        );

        return transactions.filter(tx => {

            if (
                tx.from === undefined ||
                tx.from === null
            ) {
                return true;
            }

            return !blocked.has(String(tx.from));

        });

    }

    /* =====================================================
       EVICTION PRIORITY
    ===================================================== */

    comparePriority(a, b) {

        const priorityDifference =
            this.getPriority(b) -
            this.getPriority(a);

        if (priorityDifference !== 0) {
            return priorityDifference;
        }

        const feeDifference =
            this.getFee(b) -
            this.getFee(a);

        if (feeDifference !== 0) {
            return feeDifference;
        }

        return (
            this.getTimestamp(b) -
            this.getTimestamp(a)
        );

    }

    /* =====================================================
       FEE PRIORITY
    ===================================================== */

    feeEviction(transactions) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        return [...transactions].sort((a, b) => {

            const feeDifference =
                this.getFee(b) - this.getFee(a);

            if (feeDifference !== 0) {
                return feeDifference;
            }

            return this.getPriority(b) -
                this.getPriority(a);

        });

    }

    /* =====================================================
       POOL LIMIT
    ===================================================== */

    enforcePoolLimit(transactions) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

        if (
            transactions.length <=
            this.config.maxPoolSize
        ) {
            return [...transactions];
        }

        return [...transactions]
            .sort((a, b) =>
                this.comparePriority(a, b)
            )
            .slice(0, this.config.maxPoolSize);

    }

    /* =====================================================
       MEMORY USAGE
    ===================================================== */

    getMemoryUsageMB() {

        if (
            typeof process !== 'undefined' &&
            typeof process.memoryUsage === 'function'
        ) {

            return (
                process.memoryUsage().heapUsed /
                1024 /
                1024
            );

        }

        return 0;

    }

    /* =====================================================
       MEMORY LIMIT
    ===================================================== */

    enforceMemoryLimit(transactions, memoryUsageMB) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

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

        const targetCount = Math.max(
            0,
            Math.floor(
                transactions.length *
                this.config.memoryTargetRatio
            )
        );

        return [...transactions]
            .sort((a, b) =>
                this.comparePriority(a, b)
            )
            .slice(0, targetCount);

    }

    /* =====================================================
       CLEANUP PIPELINE
    ===================================================== */

    cleanup(transactions, options = {}) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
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

        // 1. Remove invalid records.
        applyFilter(
            this.removeInvalid(result),
            'invalid'
        );

        // 2. Remove duplicate hashes.
        applyFilter(
            this.removeDuplicates(result),
            'duplicate'
        );

        // 3. Remove spam.
        applyFilter(
            this.removeSpam(result),
            'spam'
        );

        // 4. Remove expired transactions.
        applyFilter(
            this.removeExpired(result, now),
            'expired'
        );

        // 5. Remove transactions below fee threshold.
        applyFilter(
            this.removeLowFee(result),
            'lowFee'
        );

        // 6. Apply sender blacklist.
        applyFilter(
            this.removeBlacklisted(
                result,
                options.blacklist ?? []
            ),
            'blacklisted'
        );

        // 7. Enforce maximum pool size.
        const beforePoolLimit = result.length;

        result = this.enforcePoolLimit(result);

        removed.poolLimit +=
            beforePoolLimit - result.length;

        // 8. Enforce memory threshold.
        const memoryUsageMB = options.memoryUsageMB;

        const beforeMemoryLimit = result.length;

        result = this.enforceMemoryLimit(
            result,
            memoryUsageMB
        );

        removed.memoryLimit +=
            beforeMemoryLimit - result.length;

        const afterCount = result.length;

        const totalRemoved = beforeCount - afterCount;

        this.updateStatistics(removed, totalRemoved);

        this.lastReport = {
            version: '3.0.0',
            before: beforeCount,
            after: afterCount,
            removed: totalRemoved,
            reasons: { ...removed },
            memoryUsageMB:
                memoryUsageMB === undefined
                    ? this.getMemoryUsageMB()
                    : memoryUsageMB,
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

        return {
            version: '3.0.0',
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

        return this.lastReport
            ? { ...this.lastReport,
                reasons: { ...this.lastReport.reasons }
              }
            : null;

    }

    /* =====================================================
       TRANSACTION STATISTICS
    ===================================================== */

    statistics(transactions) {

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                'transactions must be an array'
            );
        }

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
            version: '3.0.0',
            ...this.stats
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const memoryUsageMB = this.getMemoryUsageMB();

        return {
            version: '3.0.0',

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

/*
=====================================================
EXPORT
=====================================================
*/

const evictionEngine = new BXEvictionEngine();

module.exports = evictionEngine;

// Expose the constructor for controlled custom instances.
module.exports.BXEvictionEngine = BXEvictionEngine;
