"use strict";

/*

BXS NETWORK
SECURITY CORE
Version: 1.0.0

*/

const EventEmitter = require("events");

class SecurityCore extends EventEmitter {

constructor(options = {}) {

    super();

    this.config =
        options.config;

    this.threatEngine =
        options.threatEngine;

    this.anomalyEngine =
        options.anomalyEngine;

    this.incidentManager =
        options.incidentManager;

    this.keyManager =
        options.keyManager;

    this.status = {

        enabled: true,

        threatLevel: "LOW",

        incidents: 0,

        lastIncident: null

    };

}

/*
==========================================
MAIN SECURITY CHECK
==========================================
*/

async inspect(context = {}) {

    if (!this.status.enabled) {

        return {
            allowed: true
        };

    }

    const threatResult =

        await this.threatEngine
            .analyze(context);

    const anomalyResult =

        await this.anomalyEngine
            .analyze(context);

    const riskScore =

        (threatResult.score || 0) +

        (anomalyResult.score || 0);

    if (

        riskScore >=
        this.config.MAX_RISK_SCORE

    ) {

        await this.raiseIncident({

            type:
                "SECURITY_RISK",

            score:
                riskScore,

            context

        });

        return {

            allowed: false,

            riskScore

        };

    }

    return {

        allowed: true,

        riskScore

    };

}

/*
==========================================
THREAT LEVEL
==========================================
*/

setThreatLevel(level) {

    this.status.threatLevel =
        level;

    this.emit(

        "security.threat",

        level

    );

    return true;

}

getThreatLevel() {

    return this.status
        .threatLevel;

}

/*
==========================================
INCIDENTS
==========================================
*/

async raiseIncident(
    incident
) {

    this.status.incidents++;

    this.status.lastIncident =
        Date.now();

    await this.incidentManager
        .createIncident(
            incident
        );

    this.emit(

        "security.incident",

        incident

    );

    return true;

}

/*
==========================================
EMERGENCY MODE
==========================================
*/

async emergencyMode(
    reason
) {

    this.status.enabled =
        false;

    await this.raiseIncident({

        type:
            "EMERGENCY_MODE",

        reason

    });

    this.emit(

        "security.emergency",

        reason

    );

    return true;

}

async restore() {

    this.status.enabled =
        true;

    this.emit(
        "security.restore"
    );

    return true;

}

/*
==========================================
MODULE SECURITY
==========================================
*/

async validateModule(
    moduleName,
    payload
) {

    return this.inspect({

        module:
            moduleName,

        payload

    });

}

/*
==========================================
KEYS
==========================================
*/

async verifyKey(
    keyId
) {

    return this.keyManager
        .exists(
            keyId
        );

}

async rotateKey(
    keyId
) {

    return this.keyManager
        .rotate(
            keyId
        );

}

/*
==========================================
NETWORK LOCK
==========================================
*/

async lockNetwork(
    reason
) {

    await this.raiseIncident({

        type:
            "NETWORK_LOCK",

        reason

    });

    this.status.enabled =
        false;

    return true;

}

async unlockNetwork() {

    this.status.enabled =
        true;

    return true;

}

/*
==========================================
HEALTH
==========================================
*/

health() {

    return {

        online: true,

        enabled:
            this.status.enabled,

        threatLevel:
            this.status
                .threatLevel,

        incidents:
            this.status
                .incidents,

        lastIncident:
            this.status
                .lastIncident,

        timestamp:
            Date.now()

    };

}

/*
==========================================
SECURITY STATUS
==========================================
*/

statusReport() {

    return {

        ...this.status,

        timestamp:
            Date.now()

    };

}

}

module.exports =
SecurityCore;
