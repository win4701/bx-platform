"use strict";

/*
====================================================
BXS NETWORK
ANOMALY ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class AnomalyEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        this.config = config;

        this.history = [];

        this.baselines = {

            transactionsPerMinute: 100,

            averageTransferAmount: 1000,

            validatorBlocksPerHour: 300,

            bridgeTransfersPerHour: 500

        };

    }

    /*
    ==========================================
    MAIN ANALYSIS
    ==========================================
    */

    async analyze(context = {}) {

        const findings = [];

        let score = 0;

        const volume =
            this.detectVolumeSpike(
                context
            );

        if (volume.detected) {

            findings.push(volume);

            score += volume.score;

        }

        const transfer =
            this.detectTransferAnomaly(
                context
            );

        if (transfer.detected) {

            findings.push(
                transfer
            );

            score += transfer.score;

        }

        const validator =
            this.detectValidatorAnomaly(
                context
            );

        if (validator.detected) {

            findings.push(
                validator
            );

            score += validator.score;

        }

        const bridge =
            this.detectBridgeAnomaly(
                context
            );

        if (bridge.detected) {

            findings.push(
                bridge
            );

            score += bridge.score;

        }

        const result = {

            detected:
                findings.length > 0,

            score,

            findings,

            timestamp:
                Date.now()

        };

        if (result.detected) {

            this.history.push(
                result
            );

            this.emit(

                "anomaly.detected",

                result

            );

        }

        return result;

    }

    /*
    ==========================================
    VOLUME SPIKE
    ==========================================
    */

    detectVolumeSpike(
        context
    ) {

        const limit =

            this.baselines
                .transactionsPerMinute * 3;

        if (

            context.transactionsPerMinute >
            limit

        ) {

            return {

                type:
                    "VOLUME_SPIKE",

                detected:
                    true,

                score: 25

            };

        }

        return {

            detected: false

        };

    }

    /*
    ==========================================
    TRANSFER ANOMALY
    ==========================================
    */

    detectTransferAnomaly(
        context
    ) {

        const limit =

            this.baselines
                .averageTransferAmount * 10;

        if (

            context.amount >
            limit

        ) {

            return {

                type:
                    "TRANSFER_ANOMALY",

                detected:
                    true,

                score: 20

            };

        }

        return {

            detected: false

        };

    }

    /*
    ==========================================
    VALIDATOR ANOMALY
    ==========================================
    */

    detectValidatorAnomaly(
        context
    ) {

        const limit =

            this.baselines
                .validatorBlocksPerHour * 2;

        if (

            context.blocksProduced >
            limit

        ) {

            return {

                type:
                    "VALIDATOR_ANOMALY",

                detected:
                    true,

                score: 35

            };

        }

        return {

            detected: false

        };

    }

    /*
    ==========================================
    BRIDGE ANOMALY
    ==========================================
    */

    detectBridgeAnomaly(
        context
    ) {

        const limit =

            this.baselines
                .bridgeTransfersPerHour * 3;

        if (

            context.bridgeTransfers >
            limit

        ) {

            return {

                type:
                    "BRIDGE_ANOMALY",

                detected:
                    true,

                score: 30

            };

        }

        return {

            detected: false

        };

    }

    /*
    ==========================================
    UPDATE BASELINE
    ==========================================
    */

    updateBaseline(
        key,
        value
    ) {

        this.baselines[key] =
            value;

        return true;

    }

    /*
    ==========================================
    GET BASELINES
    ==========================================
    */

    getBaselines() {

        return {

            ...this.baselines

        };

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    getHistory() {

        return this.history;

    }

    /*
    ==========================================
    CLEAR HISTORY
    ==========================================
    */

    clearHistory() {

        this.history = [];

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            anomalies:
                this.history.length,

            baselines:
                Object.keys(
                    this.baselines
                ).length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            anomalies:
                this.history.length,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    AnomalyEngine;
