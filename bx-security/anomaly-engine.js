"use strict";

/*
====================================================
BXS NETWORK
ANOMALY DETECTION ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Detect transaction volume spikes.
- Detect abnormal transfers.
- Detect validator anomalies.
- Detect bridge anomalies.
- Maintain anomaly history.
- Manage detection baselines.
- Emit security events.

====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class AnomalyEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        /*
        ==========================================
        CONFIGURATION
        ==========================================
        */

        this.config = config.ANOMALY || config;

        this.enabled =
            this.config.ENABLED ?? true;

        this.scoreThreshold =
            this.config.SCORE_THRESHOLD ?? 70;

        this.historyWindowHours =
            this.config.HISTORY_WINDOW_HOURS ?? 24;

        this.maxHistory =
            this.config.MAX_HISTORY ?? 10000;

        this.baselineMultiplier =
            this.config.BASELINE_MULTIPLIER ?? 3;

        /*
        ==========================================
        DETECTION THRESHOLDS
        ==========================================
        */

        this.thresholds = {

            transactionsPerMinute:
                this.config.thresholds?.transactionsPerMinute ?? 3,

            averageTransferAmount:
                this.config.thresholds?.averageTransferAmount ?? 10,

            validatorBlocksPerHour:
                this.config.thresholds?.validatorBlocksPerHour ?? 2,

            bridgeTransfersPerHour:
                this.config.thresholds?.bridgeTransfersPerHour ?? 3

        };

        /*
        ==========================================
        BASELINES
        ==========================================
        */

        this.baselines = {

            transactionsPerMinute:
                this.config.baselines?.transactionsPerMinute ?? 100,

            averageTransferAmount:
                this.config.baselines?.averageTransferAmount ?? 1000,

            validatorBlocksPerHour:
                this.config.baselines?.validatorBlocksPerHour ?? 300,

            bridgeTransfersPerHour:
                this.config.baselines?.bridgeTransfersPerHour ?? 500

        };

        /*
        ==========================================
        DETECTION SCORES
        ==========================================
        */

        this.scores = {

            VOLUME_SPIKE: 25,

            TRANSFER_ANOMALY: 20,

            VALIDATOR_ANOMALY: 35,

            BRIDGE_ANOMALY: 30

        };

        /*
        ==========================================
        HISTORY
        ==========================================
        */

        this.history = [];

        /*
        ==========================================
        STATISTICS
        ==========================================
        */

        this.statisticsData = {

            totalAnalyses: 0,

            detectedAnomalies: 0,

            volumeSpikes: 0,

            transferAnomalies: 0,

            validatorAnomalies: 0,

            bridgeAnomalies: 0,

            lastDetection: null

        };

        this.validateConfig();
    }

    /*
    ==========================================
    CONFIGURATION VALIDATION
    ==========================================
    */

    validateConfig() {

        if (typeof this.enabled !== "boolean") {
            throw new Error(
                "ANOMALY.ENABLED must be boolean"
            );
        }

        if (
            !Number.isFinite(this.scoreThreshold) ||
            this.scoreThreshold < 0 ||
            this.scoreThreshold > 100
        ) {
            throw new Error(
                "Invalid anomaly score threshold"
            );
        }

        if (
            !Number.isFinite(this.historyWindowHours) ||
            this.historyWindowHours <= 0
        ) {
            throw new Error(
                "Invalid history window"
            );
        }

        if (
            !Number.isInteger(this.maxHistory) ||
            this.maxHistory <= 0
        ) {
            throw new Error(
                "Invalid maximum history"
            );
        }

        if (
            !Number.isFinite(this.baselineMultiplier) ||
            this.baselineMultiplier <= 0
        ) {
            throw new Error(
                "Invalid baseline multiplier"
            );
        }

        for (const [key, value] of Object.entries(this.baselines)) {

            if (
                !Number.isFinite(value) ||
                value <= 0
            ) {
                throw new Error(
                    `Invalid baseline: ${key}`
                );
            }
        }

        for (const [key, value] of Object.entries(this.thresholds)) {

            if (
                !Number.isFinite(value) ||
                value <= 0
            ) {
                throw new Error(
                    `Invalid detection threshold: ${key}`
                );
            }
        }

        return true;
    }

    /*
    ==========================================
    INPUT VALIDATION
    ==========================================
    */

    isValidNumber(value) {

        return (
            typeof value === "number" &&
            Number.isFinite(value) &&
            value >= 0
        );
    }

    validateContext(context) {

        if (
            !context ||
            typeof context !== "object" ||
            Array.isArray(context)
        ) {
            throw new TypeError(
                "Invalid anomaly analysis context"
            );
        }

        return true;
    }

    /*
    ==========================================
    MAIN ANALYSIS
    ==========================================
    */

    async analyze(context = {}) {

        this.validateContext(context);

        if (!this.enabled) {

            return {

                detected: false,

                score: 0,

                severity: "NONE",

                findings: [],

                disabled: true,

                timestamp: Date.now()

            };
        }

        this.statisticsData.totalAnalyses++;

        this.cleanupHistory();

        const findings = [];

        let totalScore = 0;

        const checks = [

            this.detectVolumeSpike(context),

            this.detectTransferAnomaly(context),

            this.detectValidatorAnomaly(context),

            this.detectBridgeAnomaly(context)

        ];

        for (const result of checks) {

            if (!result.detected) {
                continue;
            }

            findings.push(result);

            totalScore += result.score;

            this.updateStatistics(result.type);
        }

        const score = Math.min(
            totalScore,
            100
        );

        const result = {

            id: findings.length > 0
                ? crypto.randomUUID()
                : null,

            detected: findings.length > 0,

            score,

            severity: this.getSeverity(score),

            shouldReview:
                score >= this.scoreThreshold,

            findings,

            timestamp: Date.now()

        };

        if (result.detected) {

            this.recordAnomaly(result);

            this.statisticsData.detectedAnomalies++;

            this.statisticsData.lastDetection =
                result.timestamp;

            this.emit(
                "anomaly.detected",
                result
            );

            if (result.shouldReview) {

                this.emit(
                    "anomaly.threshold.exceeded",
                    result
                );
            }
        }

        return result;
    }

    /*
    ==========================================
    VOLUME SPIKE DETECTION
    ==========================================
    */

    detectVolumeSpike(context = {}) {

        const value =
            context.transactionsPerMinute;

        if (!this.isValidNumber(value)) {
            return { detected: false };
        }

        const limit =
            this.baselines.transactionsPerMinute *
            this.thresholds.transactionsPerMinute;

        if (value > limit) {

            return {

                type: "VOLUME_SPIKE",

                detected: true,

                score: this.scores.VOLUME_SPIKE,

                details: {

                    actual: value,

                    baseline:
                        this.baselines.transactionsPerMinute,

                    multiplier:
                        this.thresholds.transactionsPerMinute,

                    threshold: limit

                }

            };
        }

        return { detected: false };
    }

    /*
    ==========================================
    TRANSFER ANOMALY DETECTION
    ==========================================
    */

    detectTransferAnomaly(context = {}) {

        const amount = context.amount;

        if (!this.isValidNumber(amount)) {
            return { detected: false };
        }

        const limit =
            this.baselines.averageTransferAmount *
            this.thresholds.averageTransferAmount;

        if (amount > limit) {

            return {

                type: "TRANSFER_ANOMALY",

                detected: true,

                score: this.scores.TRANSFER_ANOMALY,

                details: {

                    actual: amount,

                    baseline:
                        this.baselines.averageTransferAmount,

                    multiplier:
                        this.thresholds.averageTransferAmount,

                    threshold: limit

                }

            };
        }

        return { detected: false };
    }

    /*
    ==========================================
    VALIDATOR ANOMALY DETECTION
    ==========================================
    */

    detectValidatorAnomaly(context = {}) {

        const value = context.blocksProduced;

        if (!this.isValidNumber(value)) {
            return { detected: false };
        }

        const limit =
            this.baselines.validatorBlocksPerHour *
            this.thresholds.validatorBlocksPerHour;

        if (value > limit) {

            return {

                type: "VALIDATOR_ANOMALY",

                detected: true,

                score: this.scores.VALIDATOR_ANOMALY,

                details: {

                    actual: value,

                    baseline:
                        this.baselines.validatorBlocksPerHour,

                    multiplier:
                        this.thresholds.validatorBlocksPerHour,

                    threshold: limit

                }

            };
        }

        return { detected: false };
    }

    /*
    ==========================================
    BRIDGE ANOMALY DETECTION
    ==========================================
    */

    detectBridgeAnomaly(context = {}) {

        const value = context.bridgeTransfers;

        if (!this.isValidNumber(value)) {
            return { detected: false };
        }

        const limit =
            this.baselines.bridgeTransfersPerHour *
            this.thresholds.bridgeTransfersPerHour;

        if (value > limit) {

            return {

                type: "BRIDGE_ANOMALY",

                detected: true,

                score: this.scores.BRIDGE_ANOMALY,

                details: {

                    actual: value,

                    baseline:
                        this.baselines.bridgeTransfersPerHour,

                    multiplier:
                        this.thresholds.bridgeTransfersPerHour,

                    threshold: limit

                }

            };
        }

        return { detected: false };
    }

    /*
    ==========================================
    SEVERITY CLASSIFICATION
    ==========================================
    */

    getSeverity(score) {

        if (score >= 90) {
            return "CRITICAL";
        }

        if (score >= 70) {
            return "HIGH";
        }

        if (score >= 40) {
            return "MEDIUM";
        }

        if (score > 0) {
            return "LOW";
        }

        return "NONE";
    }

    /*
    ==========================================
    UPDATE STATISTICS
    ==========================================
    */

    updateStatistics(type) {

        const mapping = {

            VOLUME_SPIKE: "volumeSpikes",

            TRANSFER_ANOMALY: "transferAnomalies",

            VALIDATOR_ANOMALY: "validatorAnomalies",

            BRIDGE_ANOMALY: "bridgeAnomalies"

        };

        const field = mapping[type];

        if (field) {
            this.statisticsData[field]++;
        }
    }

    /*
    ==========================================
    RECORD ANOMALY
    ==========================================
    */

    recordAnomaly(anomaly) {

        const record = {

            ...anomaly,

            findings: anomaly.findings.map(
                finding => ({
                    ...finding,
                    details: finding.details
                        ? { ...finding.details }
                        : {}
                })
            ),

            recordedAt: Date.now()

        };

        this.history.push(record);

        this.trimHistory();

        return record;
    }

    /*
    ==========================================
    HISTORY LIMIT
    ==========================================
    */

    trimHistory() {

        if (this.history.length > this.maxHistory) {

            const excess =
                this.history.length - this.maxHistory;

            this.history.splice(0, excess);
        }

        return this.history.length;
    }

    /*
    ==========================================
    HISTORY CLEANUP
    ==========================================
    */

    cleanupHistory() {

        const cutoff =
            Date.now() -
            this.historyWindowHours * 60 * 60 * 1000;

        const previousLength =
            this.history.length;

        this.history = this.history.filter(
            item =>
                Number.isFinite(item.timestamp) &&
                item.timestamp >= cutoff
        );

        return previousLength - this.history.length;
    }

    /*
    ==========================================
    GET HISTORY
    ==========================================
    */

    getHistory(options = {}) {

        this.cleanupHistory();

        let records = this.history;

        if (typeof options.type === "string") {

            records = records.filter(
                item => item.findings.some(
                    finding => finding.type === options.type
                )
            );
        }

        if (options.limit !== undefined) {

            if (
                !Number.isInteger(options.limit) ||
                options.limit < 0
            ) {
                throw new Error(
                    "History limit must be a non-negative integer"
                );
            }

            records = options.limit === 0
                ? []
                : records.slice(-options.limit);
        }

        return records.map(item => ({

            ...item,

            findings: item.findings.map(
                finding => ({
                    ...finding,
                    details: finding.details
                        ? { ...finding.details }
                        : {}
                })
            )

        }));
    }

    /*
    ==========================================
    UPDATE BASELINE
    ==========================================
    */

    updateBaseline(key, value) {

        if (
            !Object.prototype.hasOwnProperty.call(
                this.baselines,
                key
            )
        ) {
            throw new Error(
                `Unknown baseline: ${key}`
            );
        }

        if (
            !Number.isFinite(value) ||
            value <= 0
        ) {
            throw new Error(
                "Baseline must be a positive number"
            );
        }

        const previousValue =
            this.baselines[key];

        this.baselines[key] = value;

        this.emit(
            "anomaly.baseline.updated",
            {
                key,
                previousValue,
                newValue: value,
                timestamp: Date.now()
            }
        );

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
    GET THRESHOLDS
    ==========================================
    */

    getThresholds() {

        return {
            ...this.thresholds
        };
    }

    /*
    ==========================================
    CLEAR HISTORY
    ==========================================
    */

    clearHistory() {

        const removed =
            this.history.length;

        this.history = [];

        this.emit(
            "anomaly.history.cleared",
            {
                removed,
                timestamp: Date.now()
            }
        );

        return true;
    }

    /*
    ==========================================
    RESET STATISTICS
    ==========================================
    */

    resetStatistics() {

        this.statisticsData = {

            totalAnalyses: 0,

            detectedAnomalies: 0,

            volumeSpikes: 0,

            transferAnomalies: 0,

            validatorAnomalies: 0,

            bridgeAnomalies: 0,

            lastDetection: null

        };

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this.cleanupHistory();

        return {

            ...this.statisticsData,

            storedAnomalies:
                this.history.length,

            maxHistory:
                this.maxHistory,

            historyWindowHours:
                this.historyWindowHours,

            baselines:
                this.getBaselines(),

            timestamp: Date.now()

        };
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    getConfig() {

        return {

            enabled: this.enabled,

            scoreThreshold: this.scoreThreshold,

            historyWindowHours: this.historyWindowHours,

            maxHistory: this.maxHistory,

            baselineMultiplier: this.baselineMultiplier

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        this.cleanupHistory();

        return {

            online: true,

            enabled: this.enabled,

            version: "4.2.0",

            storedAnomalies:
                this.history.length,

            maxHistory:
                this.maxHistory,

            scoreThreshold:
                this.scoreThreshold,

            timestamp: Date.now()

        };
    }

}

/*
====================================================
EXPORT
====================================================
*/

module.exports = AnomalyEngine;
