"use strict";

/*

BXS NETWORK
THREAT ENGINE
Version: 1.0.0

*/

const EventEmitter = require("events");

class ThreatEngine extends EventEmitter {

constructor(config = {}) {

    super();

    this.config = config;

    this.threats = [];

    this.rules = {

        MAX_REQUEST_RATE:
            config.MAX_REQUEST_RATE || 100,

        MAX_TRANSFER_AMOUNT:
            config.MAX_TRANSFER_AMOUNT || 1000000,

        MAX_FAILED_ATTEMPTS:
            config.MAX_FAILED_ATTEMPTS || 10

    };

}

/*
==========================================
MAIN ANALYSIS
==========================================
*/

async analyze(context = {}) {

    let score = 0;

    const findings = [];

    const requestCheck =
        this.detectFlood(
            context
        );

    if (requestCheck.detected) {

        score +=
            requestCheck.score;

        findings.push(
            requestCheck
        );

    }

    const loginCheck =
        this.detectBruteforce(
            context
        );

    if (loginCheck.detected) {

        score +=
            loginCheck.score;

        findings.push(
            loginCheck
        );

    }

    const transferCheck =
        this.detectAbnormalTransfer(
            context
        );

    if (transferCheck.detected) {

        score +=
            transferCheck.score;

        findings.push(
            transferCheck
        );

    }

    const privilegeCheck =
        this.detectPrivilegeEscalation(
            context
        );

    if (privilegeCheck.detected) {

        score +=
            privilegeCheck.score;

        findings.push(
            privilegeCheck
        );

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

        this.threats.push(
            result
        );

        this.emit(
            "threat.detected",
            result
        );

    }

    return result;

}

/*
==========================================
DDOS / FLOOD
==========================================
*/

detectFlood(
    context
) {

    if (

        context.requestRate >

        this.rules.MAX_REQUEST_RATE

    ) {

        return {

            type:
                "FLOOD_ATTACK",

            detected:
                true,

            score: 40

        };

    }

    return {

        detected: false

    };

}

/*
==========================================
BRUTE FORCE
==========================================
*/

detectBruteforce(
    context
) {

    if (

        context.failedAttempts >

        this.rules.MAX_FAILED_ATTEMPTS

    ) {

        return {

            type:
                "BRUTE_FORCE",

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
ABNORMAL TRANSFER
==========================================
*/

detectAbnormalTransfer(
    context
) {

    if (

        context.amount >

        this.rules
            .MAX_TRANSFER_AMOUNT

    ) {

        return {

            type:
                "ABNORMAL_TRANSFER",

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
PRIVILEGE ESCALATION
==========================================
*/

detectPrivilegeEscalation(
    context
) {

    if (

        context.roleChange === true &&

        context.authorized !== true

    ) {

        return {

            type:
                "PRIVILEGE_ESCALATION",

            detected:
                true,

            score: 60

        };

    }

    return {

        detected: false

    };

}

/*
==========================================
CUSTOM THREAT
==========================================
*/

registerThreat(
    threat
) {

    this.threats.push(
        threat
    );

    return true;

}

/*
==========================================
THREAT HISTORY
==========================================
*/

history() {

    return this.threats;

}

/*
==========================================
CLEAR HISTORY
==========================================
*/

clear() {

    this.threats = [];

    return true;

}

/*
==========================================
THREAT STATISTICS
==========================================
*/

statistics() {

    return {

        totalThreats:
            this.threats.length,

        lastThreat:

            this.threats[
                this.threats.length - 1
            ] || null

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

        rules:
            Object.keys(
                this.rules
            ).length,

        detectedThreats:
            this.threats.length,

        timestamp:
            Date.now()

    };

}

}

module.exports =
ThreatEngine;
