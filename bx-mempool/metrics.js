
'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL METRICS ENGINE
Version: 4.2.0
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
- Preserves public method names
- Preserves singleton CommonJS export

=====================================================
*/

const os = require('os');

class BXMempoolMetrics {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== 'object' ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                'INVALID_METRICS_OPTIONS'
            );
        }

        this.config = {
            maxHistory: options.maxHistory ?? 1000,
            maxHealthPenalty:
                options.maxHealthPenalty ?? 100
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

        return true;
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

        const nextValue =
            this.metrics[metric] + amount;

        if (!Number.isSafeInteger(nextValue)) {
            throw new RangeError(
                `Metric counter overflow: ${metric}`
            );
        }

        this.metrics[metric] = nextValue;

        return nextValue;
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

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                'Event data must be an object'
            );
        }

        if (this.config.maxHistory === 0) {
            return false;
        }

        const event = {
            type,
            data: { ...data },
            timestamp: Date.now()
        };

        this.history.push(event);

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

        if (limit === 0) {
            return [];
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

        this.recordEvent(
            'transaction:received'
        );

        return true;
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

        const nextTotal =
            this.metrics.totalFees + fee;

        if (!Number.isFinite(nextTotal)) {
            throw new RangeError(
                'Total fee counter overflow'
            );
        }

        // Validate the counter before changing fee totals.
        this.increment('acceptedTransactions');

        this.metrics.totalFees = nextTotal;

        this.recordEvent(
            'transaction:accepted',
            { fee }
        );

        return true;
    }

    transactionRejected(reason = 'UNKNOWN') {

        this.increment('rejectedTransactions');

        this.recordEvent(
            'transaction:rejected',
            {
                reason: String(reason)
            }
        );

        return true;
    }

    transactionFinalized(count = 1) {

        this.increment(
            'finalizedTransactions',
            count
        );

        this.recordEvent(
            'transaction:finalized',
            { count }
        );

        return true;
    }

    /* =====================================================
       SPAM
    ===================================================== */

    spamDetected(count = 1) {

        this.increment(
            'spamDetected',
            count
        );

        this.recordEvent(
            'spam:detected',
            { count }
        );

        return true;
    }

    /* =====================================================
       EVICTION
    ===================================================== */

    transactionExpired(count = 1) {

        this.increment(
            'expiredTransactions',
            count
        );

        this.recordEvent(
            'transaction:expired',
            { count }
        );

        return true;
    }

    transactionEvicted(count = 1) {

        this.increment(
            'evictedTransactions',
            count
        );

        this.recordEvent(
            'transaction:evicted',
            { count }
        );

        return true;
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

            this.recordEvent(
                'mempool:peak',
                { size }
            );
        }

        return this.metrics.peakMempoolSize;
    }

    /* =====================================================
       TOTAL PROCESSED
    ===================================================== */

    totalProcessed() {

        const total =
            this.metrics.acceptedTransactions +
            this.metrics.rejectedTransactions;

        if (!Number.isSafeInteger(total)) {
            throw new RangeError(
                'Processed transaction counter overflow'
            );
        }

        return total;
    }

    /* =====================================================
       TRANSACTIONS PER SECOND
    ===================================================== */

    transactionsPerSecond() {

        const uptime =
            (Date.now() - this.startedAt) / 1000;

        if (
            !Number.isFinite(uptime) ||
            uptime <= 0
        ) {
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

        if (
            typeof process === 'undefined' ||
            typeof process.memoryUsage !== 'function'
        ) {
            return null;
        }

        const usage = process.memoryUsage();

        const toMB = value =>
            Number(
                (value / 1024 / 1024).toFixed(2)
            );

        return {
            rssMB: toMB(usage.rss),

            heapUsedMB: toMB(usage.heapUsed),

            heapTotalMB: toMB(usage.heapTotal),

            externalMB: toMB(usage.external ?? 0),

            arrayBuffersMB: toMB(
                usage.arrayBuffers ?? 0
            )
        };
    }

    /* =====================================================
       CPU LOAD
    ===================================================== */

    cpuUsage() {

        const load = os.loadavg();

        const cpus = os.cpus();

        return {
            oneMinute: Number(
                (load[0] ?? 0).toFixed(2)
            ),

            fiveMinutes: Number(
                (load[1] ?? 0).toFixed(2)
            ),

            fifteenMinutes: Number(
                (load[2] ?? 0).toFixed(2)
            ),

            cpuCount: Array.isArray(cpus)
                ? cpus.length
                : 0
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
            version: '4.2.0',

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
            version: '4.2.0',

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

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {
            version: '4.2.0',

            healthy: true,

            uptime: this.uptime(),

            historySize: this.history.length,

            maxHistory: this.config.maxHistory,

            healthScore: this.healthScore(),

            healthStatus: this.healthStatus(),

            receivedTransactions:
                this.metrics.receivedTransactions,

            acceptedTransactions:
                this.metrics.acceptedTransactions,

            rejectedTransactions:
                this.metrics.rejectedTransactions
        };
    }

}

/* =====================================================
   EXPORT
===================================================== */

const metrics = new BXMempoolMetrics();

module.exports = metrics;

module.exports.BXMempoolMetrics = BXMempoolMetrics;
