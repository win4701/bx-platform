"use strict";

/*
====================================================
BXS NETWORK
THREAT DETECTION ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class ThreatEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        this.config = config;

        this.threats = [];

        this.rules = {

            MAX_REQUEST_RATE:
                config.MAX_REQUEST_RATE ??
                config.FLOOD?.MAX_REQUESTS_PER_MINUTE ??
                300,

            MAX_REQUESTS_PER_IP:
                config.MAX_REQUESTS_PER_IP ??
                config.FLOOD?.MAX_REQUESTS_PER_IP ??
                1000,

            MAX_TRANSFER_AMOUNT:
                config.MAX_TRANSFER_AMOUNT ??
                1000000,

            MAX_FAILED_ATTEMPTS:
                config.MAX_FAILED_ATTEMPTS ??
                config.AUTH?.MAX_FAILED_LOGINS ??
                5,

            MAX_RISK_SCORE:
                config.MAX_RISK_SCORE ??
                config.THREATS?.MAX_RISK_SCORE ??
                100,

            AUTO_BLOCK_THRESHOLD:
                config.AUTO_BLOCK_THRESHOLD ??
                config.THREATS?.AUTO_BLOCK_THRESHOLD ??
                80,

            CRITICAL_THRESHOLD:
                config.CRITICAL_THRESHOLD ??
                config.THREATS?.CRITICAL_THRESHOLD ??
                95,

            MAX_HISTORY:
                config.MAX_HISTORY ??
                config.THREATS?.MAX_HISTORY ??
                10000

        };

        this.statisticsData = {

            analyses: 0,

            detectedThreats: 0,

            floodAttacks: 0,

            bruteForceAttacks: 0,

            abnormalTransfers: 0,

            privilegeEscalations: 0,

            customThreats: 0

        };

        this.validateConfig();
    }

    /* =====================================================
       CONFIGURATION VALIDATION
    ===================================================== */

    validateConfig() {

        const positiveFields = [
            "MAX_REQUEST_RATE",
            "MAX_REQUESTS_PER_IP",
            "MAX_TRANSFER_AMOUNT",
            "MAX_FAILED_ATTEMPTS",
            "MAX_RISK_SCORE",
            "MAX_HISTORY"
        ];

        for (const field of positiveFields) {

            const value = this.rules[field];

            if (
                typeof value !== "number" ||
                !Number.isFinite(value) ||
                value <= 0
            ) {
                throw new Error(
                    `Invalid threat configuration: ${field}`
                );
            }
        }

        if (
            !Number.isFinite(this.rules.AUTO_BLOCK_THRESHOLD) ||
            this.rules.AUTO_BLOCK_THRESHOLD < 0 ||
            this.rules.AUTO_BLOCK_THRESHOLD > this.rules.MAX_RISK_SCORE
        ) {
            throw new Error(
                "Invalid AUTO_BLOCK_THRESHOLD"
            );
        }

        if (
            !Number.isFinite(this.rules.CRITICAL_THRESHOLD) ||
            this.rules.CRITICAL_THRESHOLD < 0 ||
            this.rules.CRITICAL_THRESHOLD > this.rules.MAX_RISK_SCORE
        ) {
            throw new Error(
                "Invalid CRITICAL_THRESHOLD"
            );
        }

        if (
            !Number.isInteger(this.rules.MAX_HISTORY)
        ) {
            throw new Error(
                "MAX_HISTORY must be an integer"
            );
        }

        return true;
    }

    /* =====================================================
       NUMERIC VALIDATION
    ===================================================== */

    isValidNumber(value) {

        return (
            typeof value === "number" &&
            Number.isFinite(value) &&
            value >= 0
        );
    }

    /* =====================================================
       MAIN ANALYSIS
    ===================================================== */

    async analyze(context = {}) {

        if (
            !context ||
            typeof context !== "object" ||
            Array.isArray(context)
        ) {
            throw new TypeError(
                "Threat analysis context must be an object"
            );
        }

        this.statisticsData.analyses++;

        const findings = [];

        let rawScore = 0;

        const checks = [

            {
                name: "flood",
                method: () => this.detectFlood(context)
            },

            {
                name: "bruteforce",
                method: () => this.detectBruteforce(context)
            },

            {
                name: "transfer",
                method: () => this.detectAbnormalTransfer(context)
            },

            {
                name: "privilege",
                method: () => this.detectPrivilegeEscalation(context)
            }

        ];

        for (const check of checks) {

            const result = check.method();

            if (result.detected) {

                findings.push(result);

                rawScore += result.score;

                this.updateDetectionStatistics(result.type);
            }
        }

        const score = Math.min(
            rawScore,
            this.rules.MAX_RISK_SCORE
        );

        const severity = this.getSeverity(score);

        const result = {

            detected: findings.length > 0,

            score,

            severity,

            shouldBlock:
                score >= this.rules.AUTO_BLOCK_THRESHOLD,

            critical:
                score >= this.rules.CRITICAL_THRESHOLD,

            findings,

            timestamp: Date.now()

        };

        if (result.detected) {

            this.recordThreat(result);

            this.emit(
                "threat.detected",
                result
            );

            if (result.shouldBlock) {

                this.emit(
                    "threat.block.recommended",
                    result
                );
            }

            if (result.critical) {

                this.emit(
                    "threat.critical",
                    result
                );
            }
        }

        return result;
    }

    /* =====================================================
       SEVERITY
    ===================================================== */

    getSeverity(score) {

        if (score >= this.rules.CRITICAL_THRESHOLD) {
            return "CRITICAL";
        }

        if (score >= this.rules.AUTO_BLOCK_THRESHOLD) {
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

    /* =====================================================
       FLOOD / DDOS DETECTION
    ===================================================== */

    detectFlood(context = {}) {

        const requestRate = context.requestRate;

        if (!this.isValidNumber(requestRate)) {
            return { detected: false };
        }

        if (requestRate > this.rules.MAX_REQUEST_RATE) {

            return {

                type: "FLOOD_ATTACK",

                detected: true,

                score: 40,

                details: {
                    requestRate,
                    threshold: this.rules.MAX_REQUEST_RATE
                }

            };
        }

        const ipRequestRate = context.ipRequestRate;

        if (
            this.isValidNumber(ipRequestRate) &&
            ipRequestRate > this.rules.MAX_REQUESTS_PER_IP
        ) {

            return {

                type: "IP_FLOOD_ATTACK",

                detected: true,

                score: 45,

                details: {
                    ipRequestRate,
                    threshold: this.rules.MAX_REQUESTS_PER_IP
                }

            };
        }

        return { detected: false };
    }

    /* =====================================================
       BRUTE FORCE DETECTION
    ===================================================== */

    detectBruteforce(context = {}) {

        const failedAttempts = context.failedAttempts;

        if (!this.isValidNumber(failedAttempts)) {
            return { detected: false };
        }

        if (failedAttempts > this.rules.MAX_FAILED_ATTEMPTS) {

            return {

                type: "BRUTE_FORCE",

                detected: true,

                score: 35,

                details: {
                    failedAttempts,
                    threshold: this.rules.MAX_FAILED_ATTEMPTS
                }

            };
        }

        return { detected: false };
    }

    /* =====================================================
       ABNORMAL TRANSFER DETECTION
    ===================================================== */

    detectAbnormalTransfer(context = {}) {

        const amount = context.amount;

        if (!this.isValidNumber(amount)) {
            return { detected: false };
        }

        if (amount > this.rules.MAX_TRANSFER_AMOUNT) {

            return {

                type: "ABNORMAL_TRANSFER",

                detected: true,

                score: 25,

                details: {
                    amount,
                    threshold: this.rules.MAX_TRANSFER_AMOUNT
                }

            };
        }

        return { detected: false };
    }

    /* =====================================================
       PRIVILEGE ESCALATION DETECTION
    ===================================================== */

    detectPrivilegeEscalation(context = {}) {

        if (
            context.roleChange === true &&
            context.authorized !== true
        ) {

            return {

                type: "PRIVILEGE_ESCALATION",

                detected: true,

                score: 60,

                details: {
                    roleChange: true,
                    authorized: false
                }

            };
        }

        return { detected: false };
    }

    /* =====================================================
       UPDATE STATISTICS
    ===================================================== */

    updateDetectionStatistics(type) {

        this.statisticsData.detectedThreats++;

        const mapping = {

            FLOOD_ATTACK: "floodAttacks",

            IP_FLOOD_ATTACK: "floodAttacks",

            BRUTE_FORCE: "bruteForceAttacks",

            ABNORMAL_TRANSFER: "abnormalTransfers",

            PRIVILEGE_ESCALATION: "privilegeEscalations"

        };

        const field = mapping[type];

        if (field) {
            this.statisticsData[field]++;
        }
    }

    /* =====================================================
       RECORD THREAT
    ===================================================== */

    recordThreat(threat) {

        const record = {

            ...threat,

            findings: Array.isArray(threat.findings)
                ? threat.findings.map(item => ({ ...item }))
                : [],

            recordedAt: Date.now()

        };

        this.threats.push(record);

        this.trimHistory();

        return record;
    }

    /* =====================================================
       CUSTOM THREAT
    ===================================================== */

    registerThreat(threat = {}) {

        if (
            !threat ||
            typeof threat !== "object" ||
            Array.isArray(threat)
        ) {
            throw new TypeError(
                "Threat must be an object"
            );
        }

        const score = threat.score ?? 0;

        if (
            !this.isValidNumber(score) ||
            score > this.rules.MAX_RISK_SCORE
        ) {
            throw new Error(
                "Invalid custom threat score"
            );
        }

        const record = {

            id: require("crypto").randomUUID(),

            type:
                typeof threat.type === "string" &&
                threat.type.length > 0
                    ? threat.type
                    : "CUSTOM_THREAT",

            detected: true,

            score,

            severity: this.getSeverity(score),

            details:
                threat.details &&
                typeof threat.details === "object"
                    ? { ...threat.details }
                    : {},

            timestamp: Date.now(),

            source: "CUSTOM"

        };

        this.threats.push(record);

        this.trimHistory();

        this.statisticsData.customThreats++;

        this.emit(
            "threat.detected",
            record
        );

        return record;
    }

    /* =====================================================
       HISTORY LIMIT
    ===================================================== */

    trimHistory() {

        if (this.threats.length > this.rules.MAX_HISTORY) {

            const excess =
                this.threats.length - this.rules.MAX_HISTORY;

            this.threats.splice(0, excess);
        }

        return this.threats.length;
    }

    /* =====================================================
       THREAT HISTORY
    ===================================================== */

    history(options = {}) {

        const limit = options.limit;

        let records = this.threats;

        if (
            Number.isInteger(limit) &&
            limit >= 0
        ) {
            records = records.slice(-limit);
        }

        return records.map(threat => ({

            ...threat,

            findings: Array.isArray(threat.findings)
                ? threat.findings.map(item => ({ ...item }))
                : [],

            details: threat.details
                ? { ...threat.details }
                : {}

        }));
    }

    /* =====================================================
       GET THREAT BY TYPE
    ===================================================== */

    getByType(type) {

        if (typeof type !== "string") {
            return [];
        }

        return this.history().filter(
            threat => threat.type === type
        );
    }

    /* =====================================================
       CLEAR HISTORY
    ===================================================== */

    clear() {

        const removed = this.threats.length;

        this.threats = [];

        this.emit(
            "threat.history.cleared",
            { removed, timestamp: Date.now() }
        );

        return true;
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics() {

        return {

            ...this.statisticsData,

            totalThreats: this.threats.length,

            maxHistory: this.rules.MAX_HISTORY,

            lastThreat:
                this.threats.length > 0
                    ? { ...this.threats[this.threats.length - 1] }
                    : null,

            timestamp: Date.now()

        };
    }

    /* =====================================================
       RULES
    ===================================================== */

    getRules() {

        return {
            ...this.rules
        };
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {

            online: true,

            version: "3.0.0",

            rules: Object.keys(this.rules).length,

            detectedThreats:
                this.statisticsData.detectedThreats,

            storedThreats:
                this.threats.length,

            maxHistory:
                this.rules.MAX_HISTORY,

            timestamp: Date.now()

        };
    }

    /* =====================================================
       RESET STATISTICS
    ===================================================== */

    resetStatistics() {

        for (const key of Object.keys(this.statisticsData)) {
            this.statisticsData[key] = 0;
        }

        return true;
    }

}

/* =====================================================
   EXPORT
===================================================== */

module.exports = ThreatEngine;
