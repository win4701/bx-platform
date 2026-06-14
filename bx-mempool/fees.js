"use strict";

/*
=====================================================
BXS NETWORK
FEE ENGINE
Version: 2.0.0
=====================================================
*/

class BXFeeEngine {

    constructor(config = {}) {

        this.config = {

            minFee:
                config.minFee || 0.0001,

            maxFee:
                config.maxFee || 1000,

            baseFee:
                config.baseFee || 0.001,

            perByteFee:
                config.perByteFee || 0.00001,

            congestionMultiplier:
                config.congestionMultiplier || 2,

            treasuryShare:
                config.treasuryShare || 0.30,

            validatorShare:
                config.validatorShare || 0.70

        };

    }

    /* =====================================================
       TRANSACTION SIZE
    ===================================================== */

    getTransactionSize(tx) {

        return Buffer.byteLength(

            JSON.stringify(tx)

        );

    }

    /* =====================================================
       BASE FEE
    ===================================================== */

    calculateBaseFee(tx) {

        const size =
            this.getTransactionSize(tx);

        return (

            this.config.baseFee +

            (size *
             this.config.perByteFee)

        );

    }

    /* =====================================================
       NETWORK LOAD
    ===================================================== */

    calculateCongestionFee({

        pendingTransactions = 0,

        maxPoolSize = 100000

    }) {

        const load =

            pendingTransactions /
            maxPoolSize;

        if (load < 0.50)
            return 1;

        if (load < 0.75)
            return 1.5;

        if (load < 0.90)
            return 2;

        return this.config
            .congestionMultiplier;

    }

    /* =====================================================
       PRIORITY FEE
    ===================================================== */

    calculatePriorityFee(priority = "normal") {

        switch (priority) {

            case "low":
                return 0;

            case "normal":
                return 0.001;

            case "high":
                return 0.005;

            case "urgent":
                return 0.01;

            default:
                return 0.001;

        }

    }

    /* =====================================================
       FINAL FEE
    ===================================================== */

    calculateFee(

        tx,

        networkState = {}

    ) {

        const baseFee =
            this.calculateBaseFee(tx);

        const congestion =
            this.calculateCongestionFee(

                networkState

            );

        const priorityFee =
            this.calculatePriorityFee(

                tx.priority

            );

        let total =

            (baseFee * congestion) +

            priorityFee;

        total = Math.max(

            total,

            this.config.minFee

        );

        total = Math.min(

            total,

            this.config.maxFee

        );

        return Number(
            total.toFixed(8)
        );

    }

    /* =====================================================
       FEE VALIDATION
    ===================================================== */

    validateFee(tx, networkState = {}) {

        const requiredFee =
            this.calculateFee(

                tx,

                networkState

            );

        return {

            valid:

                Number(tx.fee) >=
                requiredFee,

            provided:
                Number(tx.fee),

            required:
                requiredFee

        };

    }

    /* =====================================================
       TREASURY SHARE
    ===================================================== */

    getTreasuryReward(totalFee) {

        return Number(

            (
                totalFee *
                this.config.treasuryShare
            ).toFixed(8)

        );

    }

    /* =====================================================
       VALIDATOR SHARE
    ===================================================== */

    getValidatorReward(totalFee) {

        return Number(

            (
                totalFee *
                this.config.validatorShare
            ).toFixed(8)

        );

    }

    /* =====================================================
       BRIDGE FEES
    ===================================================== */

    calculateBridgeFee({

        amount,

        percentage = 0.0025,

        min = 0.01

    }) {

        return Math.max(

            amount * percentage,

            min

        );

    }

    /* =====================================================
       WITHDRAWAL FEES
    ===================================================== */

    calculateWithdrawalFee({

        amount,

        network

    }) {

        const fees = {

            BX: 0.01,

            XBC: 0.01,

            BTC: 0.0001,

            DOGE: 1,

            ETH: 0.001,

            USDC: 0.5

        };

        return fees[network] || 0.01;

    }

    /* =====================================================
       ESTIMATE
    ===================================================== */

    estimate(tx, state = {}) {

        const fee =
            this.calculateFee(
                tx,
                state
            );

        return {

            estimatedFee: fee,

            treasuryReward:
                this.getTreasuryReward(
                    fee
                ),

            validatorReward:
                this.getValidatorReward(
                    fee
                )

        };

    }

    /* =====================================================
       NETWORK STATS
    ===================================================== */

    statistics(mempool = []) {

        if (!mempool.length) {

            return {

                averageFee: 0,

                highestFee: 0,

                lowestFee: 0

            };

        }

        const fees =
            mempool.map(

                tx =>
                    Number(
                        tx.fee || 0
                    )

            );

        return {

            averageFee:

                fees.reduce(
                    (a,b)=>a+b,
                    0
                ) / fees.length,

            highestFee:
                Math.max(...fees),

            lowestFee:
                Math.min(...fees)

        };

    }

}

/* =====================================================
   EXPORT
=====================================================
*/

module.exports =
    new BXFeeEngine();
