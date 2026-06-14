"use strict";

/*
=====================================================
BXS NETWORK
MEMPOOL EVICTION ENGINE
Version: 2.0.0
=====================================================
*/

class BXEvictionEngine {

    constructor(config = {}) {

        this.config = {

            maxPoolSize:
                config.maxPoolSize || 100000,

            maxMemoryMB:
                config.maxMemoryMB || 512,

            transactionTTL:
                config.transactionTTL || 86400000,

            lowFeeThreshold:
                config.lowFeeThreshold || 0.0001,

            cleanupBatch:
                config.cleanupBatch || 500

        };

    }

    /* =====================================================
       EXPIRED TRANSACTIONS
    ===================================================== */

    removeExpired(transactions) {

        const now = Date.now();

        return transactions.filter(tx => {

            const age =
                now - tx.timestamp;

            return age <
                this.config.transactionTTL;

        });

    }

    /* =====================================================
       LOW FEE EVICTION
    ===================================================== */

    removeLowFee(transactions) {

        return transactions.filter(tx =>

            Number(tx.fee || 0) >=
            this.config.lowFeeThreshold

        );

    }

    /* =====================================================
       INVALID TRANSACTIONS
    ===================================================== */

    removeInvalid(transactions) {

        return transactions.filter(tx =>

            tx.valid !== false

        );

    }

    /* =====================================================
       DUPLICATE HASHES
    ===================================================== */

    removeDuplicates(transactions) {

        const seen = new Set();

        return transactions.filter(tx => {

            if (seen.has(tx.hash)) {

                return false;

            }

            seen.add(tx.hash);

            return true;

        });

    }

    /* =====================================================
       MEMORY LIMIT
    ===================================================== */

    enforceMemoryLimit(transactions) {

        const usage =
            process.memoryUsage();

        const heapMB =

            usage.heapUsed /
            1024 /
            1024;

        if (

            heapMB <
            this.config.maxMemoryMB

        ) {

            return transactions;

        }

        return transactions
            .sort(

                (a, b) =>

                    Number(b.fee || 0) -
                    Number(a.fee || 0)

            )
            .slice(

                0,

                Math.floor(
                    transactions.length * 0.75
                )

            );

    }

    /* =====================================================
       POOL LIMIT
    ===================================================== */

    enforcePoolLimit(transactions) {

        if (

            transactions.length <=
            this.config.maxPoolSize

        ) {

            return transactions;

        }

        return transactions
            .sort(

                (a, b) =>

                    Number(b.priority || 0) -
                    Number(a.priority || 0)

            )
            .slice(
                0,
                this.config.maxPoolSize
            );

    }

    /* =====================================================
       FEE PRIORITY
    ===================================================== */

    feeEviction(transactions) {

        return transactions
            .sort(

                (a, b) =>

                    Number(b.fee || 0) -
                    Number(a.fee || 0)

            );

    }

    /* =====================================================
       SPAM REMOVAL
    ===================================================== */

    removeSpam(transactions) {

        return transactions.filter(tx =>

            !tx.spam

        );

    }

    /* =====================================================
       BLACKLIST REMOVAL
    ===================================================== */

    removeBlacklisted(

        transactions,

        blacklist = []

    ) {

        const blocked =
            new Set(blacklist);

        return transactions.filter(tx =>

            !blocked.has(tx.from)

        );

    }

    /* =====================================================
       FULL CLEANUP
    ===================================================== */

    cleanup(

        transactions,

        options = {}

    ) {

        let result = [...transactions];

        result =
            this.removeDuplicates(
                result
            );

        result =
            this.removeInvalid(
                result
            );

        result =
            this.removeSpam(
                result
            );

        result =
            this.removeExpired(
                result
            );

        result =
            this.removeLowFee(
                result
            );

        result =
            this.removeBlacklisted(

                result,

                options.blacklist || []

            );

        result =
            this.enforcePoolLimit(
                result
            );

        result =
            this.enforceMemoryLimit(
                result
            );

        return result;

    }

    /* =====================================================
       EVICTION REPORT
    ===================================================== */

    report(

        beforeCount,

        afterCount

    ) {

        return {

            before:
                beforeCount,

            after:
                afterCount,

            removed:
                beforeCount -
                afterCount,

            timestamp:
                Date.now()

        };

    }

    /* =====================================================
       STATS
    ===================================================== */

    statistics(transactions) {

        const fees =
            transactions.map(

                tx =>
                    Number(
                        tx.fee || 0
                    )

            );

        return {

            count:
                transactions.length,

            highestFee:
                Math.max(
                    ...fees,
                    0
                ),

            lowestFee:
                Math.min(
                    ...fees,
                    0
                ),

            averageFee:

                fees.length ?

                fees.reduce(
                    (a,b)=>a+b,
                    0
                ) / fees.length

                : 0

        };

    }

}

module.exports =
    new BXEvictionEngine();
