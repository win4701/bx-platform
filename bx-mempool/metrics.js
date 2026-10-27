'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL METRICS ENGINE
Version: 3.0.0
=====================================================

Responsibilities:
- Transaction metrics
- Acceptance and rejection rates
- Transaction throughput
- Fee statistics
- Memory and system load
- Mempool size monitoring
- Health scoring
- Event history
- Dashboard reporting

Compatibility:
- Preserves V2 public method names
- Preserves singleton CommonJS export

=====================================================
*/

const os = require('os');

class BXMempoolMetrics {

    constructor(options = {}) {

        this.config = {
            maxHistory: options.maxHistory ?? 1000,
            maxHealthPenalty: options.maxHealthPenalty ?? 100
        };

        this.startedAt = Date.now();

        this.metrics = {
            receivedTransactions: 0,
            acceptedTransactions: 0,
            rejectedTransactions: 0,

            spamDetected: 0,

            expiredTransactions: 0,
            evictedTransactions: 0,

            finalizedTransactions: 0,

            totalFees: 0,

            peakMempoolSize: 0
        };

        this.history = [];

        this.validateConfig();

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isSafeInteger(this.config.maxHistory) ||
            this.config.maxHistory < 0
        ) {
            throw new RangeError(
                'maxHistory must be a non-negative integer'
            );
        }

        if (
            typeof this.config.maxHealthPenalty !== 'number' ||
            !Number.isFinite(this.config.maxHealthPenalty) ||
            this.config.maxHealthPenalty < 0
        ) {
            throw new RangeError(
                'maxHealthPenalty must be non-negative'
            );
        }

    }

    /* =====================================================
       INTERNAL COUNTER
    ===================================================== */

    increment(metric, amount = 1) {

        if (
            !Object.prototype.hasOwnProperty.call(
                this.metrics,
                metric
            )
        ) {
            throw new Error(
                `Unknown metric: ${metric}`
            );
        }

        if (
            !Number.isSafeInteger(amount) ||
            amount < 0
        ) {
            throw new RangeError(
                'Counter increment must be a non-negative integer'
            );
        }

        this.metrics[metric] += amount;

        return this.metrics[metric];

    }

    /* =====================================================
       HISTORY
    ===================================================== */

    recordEvent(type, data = {}) {

        if (
            typeof type !== 'string' ||
            type.trim() === ''
        ) {
            throw new TypeError(
                'Event type is required'
            );
        }

        if (this.config.maxHistory === 0) {
            return false;
        }

        this.history.push({
            type,
            data: { ...data },
            timestamp: Date.now()
        });

        if (
            this.history.length >
            this.config.maxHistory
        ) {
            this.history.splice(
                0,
                this.history.length -
                this.config.maxHistory
            );
        }

        return true;

    }

    getHistory(limit = this.config.maxHistory) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                'History limit must be a non-negative integer'
            );
        }

        return this.history
            .slice(-limit)
            .map(event => ({
                ...event,
                data: { ...event.data }
            }));

    }

    /* =====================================================
       TRANSACTION EVENTS
    ===================================================== */

    transactionReceived() {

        this.increment('receivedTransactions');

        this.recordEvent('transaction:received');

    }

    transactionAccepted(fee = 0) {

        if (
            typeof fee !== 'number' ||
            !Number.isFinite(fee) ||
            fee < 0
        ) {
            throw new RangeError(
                'Transaction fee must be a non-negative finite number'
            );
        }

        this.increment('acceptedTransactions');

        this.metrics.totalFees += fee;

        this.recordEvent('transaction:accepted', {
            fee
        });

        return true;

    }

    transactionRejected(reason = 'UNKNOWN') {

        this.increment('rejectedTransactions');

        this.recordEvent('transaction:rejected', {
            reason: String(reason)
        });

    }

    transactionFinalized(count = 1) {

        this.increment(
            'finalizedTransactions',
            count
        );

        this.recordEvent('transaction:finalized', {
            count
        });

    }

    /* =====================================================
       SPAM
    ===================================================== */

    spamDetected(count = 1) {

        this.increment(
            'spamDetected',
            count
        );

        this.recordEvent('spam:detected', {
            count
        });

    }

    /* =====================================================
       EVICTION
    ===================================================== */

    transactionExpired(count = 1) {

        this.increment(
            'expiredTransactions',
            count
        );

        this.recordEvent('transaction:expired', {
            count
        });

    }

    transactionEvicted(count = 1) {

        this.increment(
            'evictedTransactions',
            count
        );

        this.recordEvent('transaction:evicted', {
            count
        });

    }

    /* =====================================================
       PEAK MEMPOOL SIZE
    ===================================================== */

    updatePeakSize(size) {

        if (
            !Number.isSafeInteger(size) ||
            size < 0
        ) {
            throw new RangeError(
                'Mempool size must be a non-negative integer'
            );
        }

        if (
            size >
            this.metrics.peakMempoolSize
        ) {

            this.metrics.peakMempoolSize = size;

            this.recordEvent('mempool:peak', {
                size
            });

        }

        return this.metrics.peakMempoolSize;

    }

    /* =====================================================
       TOTAL PROCESSED
    ===================================================== */

    totalProcessed() {

        return (
            this.metrics.acceptedTransactions +
            this.metrics.rejectedTransactions
        );

    }

    /* =====================================================
       TRANSACTIONS PER SECOND
    ===================================================== */

    transactionsPerSecond() {

        const uptime =
            (Date.now() - this.startedAt) / 1000;

        if (uptime <= 0) {
            return 0;
        }

        return Number(
            (
                this.metrics.acceptedTransactions /
                uptime
            ).toFixed(2)
        );

    }

    /* =====================================================
       SUCCESS RATE
    ===================================================== */

    successRate() {

        const total = this.totalProcessed();

        if (total === 0) {
            return 0;
        }

        return Number(
            (
                this.metrics.acceptedTransactions /
                total *
                100
            ).toFixed(2)
        );

    }

    /* =====================================================
       REJECTION RATE
    ===================================================== */

    rejectionRate() {

        const total = this.totalProcessed();

        if (total === 0) {
            return 0;
        }

        return Number(
            (
                this.metrics.rejectedTransactions /
                total *
                100
            ).toFixed(2)
        );

    }

    /* =====================================================
       MEMORY
    ===================================================== */

    memoryUsage() {

        const usage = process.memoryUsage();

        return {
            rssMB: Number(
                (usage.rss / 1024 / 1024).toFixed(2)
            ),

            heapUsedMB: Number(
                (usage.heapUsed / 1024 / 1024).toFixed(2)
            ),

            heapTotalMB: Number(
                (usage.heapTotal / 1024 / 1024).toFixed(2)
            ),

            externalMB: Number(
                (usage.external / 1024 / 1024).toFixed(2)
            ),

            arrayBuffersMB: Number(
                (usage.arrayBuffers / 1024 / 1024).toFixed(2)
            )
        };

    }

    /* =====================================================
       CPU LOAD
    ===================================================== */

    cpuUsage() {

        const load = os.loadavg();

        return {
            oneMinute: Number(load[0].toFixed(2)),
            fiveMinutes: Number(load[1].toFixed(2)),
            fifteenMinutes: Number(load[2].toFixed(2)),
            cpuCount: os.cpus().length
        };

    }

    /* =====================================================
       UPTIME
    ===================================================== */

    uptime() {

        return Math.max(
            0,
            Math.floor(
                (Date.now() - this.startedAt) / 1000
            )
        );

    }

    /* =====================================================
       FEE STATISTICS
    ===================================================== */

    feeStatistics() {

        const accepted =
            this.metrics.acceptedTransactions;

        return {
            totalCollectedFees: Number(
                this.metrics.totalFees.toFixed(8)
            ),

            averageFee: accepted > 0
                ? Number(
                    (
                        this.metrics.totalFees /
                        accepted
                    ).toFixed(8)
                )
                : 0,

            acceptedTransactions: accepted
        };

    }

    /* =====================================================
       REMOVAL STATISTICS
    ===================================================== */

    removalStatistics() {

        const expired =
            this.metrics.expiredTransactions;

        const evicted =
            this.metrics.evictedTransactions;

        return {
            expired,
            evicted,
            totalRemoved: expired + evicted
        };

    }

    /* =====================================================
       HEALTH SCORE
    ===================================================== */

    healthScore() {

        const rejectionPenalty =
            this.metrics.rejectedTransactions * 0.01;

        const spamPenalty =
            this.metrics.spamDetected * 0.1;

        const removalPenalty =
            this.metrics.expiredTransactions * 0.005 +
            this.metrics.evictedTransactions * 0.005;

        const totalPenalty = Math.min(
            this.config.maxHealthPenalty,
            rejectionPenalty +
            spamPenalty +
            removalPenalty
        );

        return Number(
            Math.max(
                0,
                100 - totalPenalty
            ).toFixed(2)
        );

    }

    /* =====================================================
       HEALTH STATUS
    ===================================================== */

    healthStatus() {

        const score = this.healthScore();

        if (score >= 90) {
            return 'HEALTHY';
        }

        if (score >= 70) {
            return 'DEGRADED';
        }

        if (score >= 40) {
            return 'WARNING';
        }

        return 'CRITICAL';

    }

    /* =====================================================
       DASHBOARD
    ===================================================== */

    dashboard(currentMempoolSize = 0) {

        this.updatePeakSize(currentMempoolSize);

        return {
            version: '3.0.0',

            uptime: this.uptime(),

            tps: this.transactionsPerSecond(),

            successRate: this.successRate(),

            rejectionRate: this.rejectionRate(),

            healthScore: this.healthScore(),

            healthStatus: this.healthStatus(),

            mempoolSize: currentMempoolSize,

            peakMempoolSize:
                this.metrics.peakMempoolSize,

            receivedTransactions:
                this.metrics.receivedTransactions,

            acceptedTransactions:
                this.metrics.acceptedTransactions,

            rejectedTransactions:
                this.metrics.rejectedTransactions,

            finalizedTransactions:
                this.metrics.finalizedTransactions,

            spamDetected:
                this.metrics.spamDetected,

            removals: this.removalStatistics(),

            memory: this.memoryUsage(),

            cpu: this.cpuUsage(),

            fees: this.feeStatistics()
        };

    }

    /* =====================================================
       EXPORT
    ===================================================== */

    export() {

        return {
            version: '3.0.0',

            ...this.metrics,

            uptime: this.uptime(),

            tps: this.transactionsPerSecond(),

            successRate: this.successRate(),

            rejectionRate: this.rejectionRate(),

            healthScore: this.healthScore(),

            healthStatus: this.healthStatus(),

            removals: this.removalStatistics(),

            fees: this.feeStatistics(),

            exportedAt: Date.now()
        };

    }

    /* =====================================================
       RESET
    ===================================================== */

    reset() {

        this.startedAt = Date.now();

        for (const key of Object.keys(this.metrics)) {
            this.metrics[key] = 0;
        }

        this.history = [];

        return true;

    }

}

/* =====================================================
   EXPORT
===================================================== */

const metrics = new BXMempoolMetrics();

module.exports = metrics;

module.exports.BXMempoolMetrics = BXMempoolMetrics;
