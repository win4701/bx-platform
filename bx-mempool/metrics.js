"use strict";

/*
=====================================================
BXS NETWORK
MEMPOOL METRICS ENGINE
Version: 2.0.0
=====================================================
*/

const os = require("os");

class BXMempoolMetrics {

    constructor() {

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

    }

    /* =====================================================
       TRANSACTION EVENTS
    =====================================================
    */

    transactionReceived() {

        this.metrics.receivedTransactions++;

    }

    transactionAccepted(fee = 0) {

        this.metrics.acceptedTransactions++;

        this.metrics.totalFees +=
            Number(fee);

    }

    transactionRejected() {

        this.metrics.rejectedTransactions++;

    }

    transactionFinalized() {

        this.metrics.finalizedTransactions++;

    }

    /* =====================================================
       SPAM
    =====================================================
    */

    spamDetected() {

        this.metrics.spamDetected++;

    }

    /* =====================================================
       EVICTION
    =====================================================
    */

    transactionExpired() {

        this.metrics.expiredTransactions++;

    }

    transactionEvicted() {

        this.metrics.evictedTransactions++;

    }

    /* =====================================================
       PEAK SIZE
    =====================================================
    */

    updatePeakSize(size) {

        if (

            size >
            this.metrics.peakMempoolSize

        ) {

            this.metrics.peakMempoolSize =
                size;

        }

    }

    /* =====================================================
       TPS
    =====================================================
    */

    transactionsPerSecond() {

        const uptime =

            (Date.now() -
             this.startedAt) / 1000;

        if (uptime <= 0)
            return 0;

        return Number(

            (
                this.metrics
                    .acceptedTransactions /

                uptime

            ).toFixed(2)

        );

    }

    /* =====================================================
       SUCCESS RATE
    =====================================================
    */

    successRate() {

        const total =

            this.metrics
                .acceptedTransactions +

            this.metrics
                .rejectedTransactions;

        if (total === 0)
            return 0;

        return Number(

            (

                this.metrics
                    .acceptedTransactions

                / total

            * 100)

            .toFixed(2)

        );

    }

    /* =====================================================
       REJECTION RATE
    =====================================================
    */

    rejectionRate() {

        const total =

            this.metrics
                .acceptedTransactions +

            this.metrics
                .rejectedTransactions;

        if (total === 0)
            return 0;

        return Number(

            (

                this.metrics
                    .rejectedTransactions

                / total

            * 100)

            .toFixed(2)

        );

    }

    /* =====================================================
       MEMORY
    =====================================================
    */

    memoryUsage() {

        const usage =
            process.memoryUsage();

        return {

            rssMB:

                (
                    usage.rss /
                    1024 /
                    1024
                ).toFixed(2),

            heapUsedMB:

                (
                    usage.heapUsed /
                    1024 /
                    1024
                ).toFixed(2),

            heapTotalMB:

                (
                    usage.heapTotal /
                    1024 /
                    1024
                ).toFixed(2)

        };

    }

    /* =====================================================
       CPU
    =====================================================
    */

    cpuUsage() {

        const load =
            os.loadavg();

        return {

            oneMinute:
                load[0],

            fiveMinutes:
                load[1],

            fifteenMinutes:
                load[2]

        };

    }

    /* =====================================================
       UPTIME
    =====================================================
    */

    uptime() {

        return Math.floor(

            (Date.now() -
             this.startedAt)

            / 1000

        );

    }

    /* =====================================================
       FEES
    =====================================================
    */

    feeStatistics() {

        return {

            totalCollectedFees:

                Number(

                    this.metrics
                        .totalFees

                ).toFixed(8)

        };

    }

    /* =====================================================
       HEALTH SCORE
    =====================================================
    */

    healthScore() {

        let score = 100;

        score -=
            this.metrics.spamDetected
            * 0.1;

        score -=
            this.metrics.rejectedTransactions
            * 0.01;

        if (score < 0)
            score = 0;

        return Number(
            score.toFixed(2)
        );

    }

    /* =====================================================
       DASHBOARD
    =====================================================
    */

    dashboard(currentMempoolSize = 0) {

        this.updatePeakSize(
            currentMempoolSize
        );

        return {

            uptime:
                this.uptime(),

            tps:
                this.transactionsPerSecond(),

            successRate:
                this.successRate(),

            rejectionRate:
                this.rejectionRate(),

            healthScore:
                this.healthScore(),

            mempoolSize:
                currentMempoolSize,

            peakMempoolSize:
                this.metrics
                    .peakMempoolSize,

            memory:
                this.memoryUsage(),

            cpu:
                this.cpuUsage(),

            fees:
                this.feeStatistics()

        };

    }

    /* =====================================================
       EXPORT
    =====================================================
    */

    export() {

        return {

            ...this.metrics,

            uptime:
                this.uptime(),

            tps:
                this.transactionsPerSecond(),

            successRate:
                this.successRate(),

            rejectionRate:
                this.rejectionRate(),

            healthScore:
                this.healthScore()

        };

    }

    /* =====================================================
       RESET
    =====================================================
    */

    reset() {

        this.startedAt =
            Date.now();

        Object.keys(
            this.metrics
        ).forEach(key => {

            this.metrics[key] = 0;

        });

    }

}

module.exports =
    new BXMempoolMetrics();
