"use strict";

/*
==================================================
BXS NETWORK
EMERGENCY CONTROL ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXEmergency extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.audit = dependencies.audit;
        this.monitoring = dependencies.monitoring;
        this.validators = dependencies.validators;
        this.bridge = dependencies.bridge;
        this.treasury = dependencies.treasury;
        this.governance = dependencies.governance;

        this.state = {

            networkPaused: false,

            bridgePaused: false,

            treasuryLocked: false,

            validatorsRestricted: false,

            emergencyMode: false,

            lastIncident: null

        };

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async pauseNetwork(reason) {

        this.state.networkPaused = true;

        await this.auditLog(
            "NETWORK_PAUSED",
            { reason }
        );

        return true;

    }

    async resumeNetwork() {

        this.state.networkPaused = false;

        await this.auditLog(
            "NETWORK_RESUMED",
            {}
        );

        return true;

    }

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    async pauseBridge(reason) {

        if (this.bridge) {

            await this.bridge.pause();

        }

        this.state.bridgePaused = true;

        await this.auditLog(
            "BRIDGE_PAUSED",
            { reason }
        );

        return true;

    }

    async resumeBridge() {

        if (this.bridge) {

            await this.bridge.resume();

        }

        this.state.bridgePaused = false;

        await this.auditLog(
            "BRIDGE_RESUMED",
            {}
        );

        return true;

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async lockTreasury(reason) {

        if (this.treasury) {

            await this.treasury.lock();

        }

        this.state.treasuryLocked = true;

        await this.auditLog(
            "TREASURY_LOCKED",
            { reason }
        );

        return true;

    }

    async unlockTreasury() {

        if (this.treasury) {

            await this.treasury.unlock();

        }

        this.state.treasuryLocked = false;

        await this.auditLog(
            "TREASURY_UNLOCKED",
            {}
        );

        return true;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async restrictValidators(reason) {

        this.state.validatorsRestricted = true;

        await this.auditLog(
            "VALIDATORS_RESTRICTED",
            { reason }
        );

        return true;

    }

    async restoreValidators() {

        this.state.validatorsRestricted = false;

        await this.auditLog(
            "VALIDATORS_RESTORED",
            {}
        );

        return true;

    }

    /*
    ==========================================
    EMERGENCY MODE
    ==========================================
    */

    async enableEmergencyMode(reason) {

        this.state.emergencyMode = true;

        this.state.lastIncident = {

            id:
                crypto.randomUUID(),

            reason,

            activatedAt:
                Date.now()

        };

        await this.pauseBridge(reason);

        await this.lockTreasury(reason);

        await this.auditLog(
            "EMERGENCY_MODE_ENABLED",
            { reason }
        );

        this.emit(
            "emergency",
            this.state
        );

        return this.state;

    }

    async disableEmergencyMode() {

        this.state.emergencyMode = false;

        await this.resumeBridge();

        await this.unlockTreasury();

        await this.auditLog(
            "EMERGENCY_MODE_DISABLED",
            {}
        );

        return this.state;

    }

    /*
    ==========================================
    INCIDENTS
    ==========================================
    */

    async createIncident(payload) {

        const incident = {

            id:
                crypto.randomUUID(),

            type:
                payload.type,

            severity:
                payload.severity,

            description:
                payload.description,

            status:
                "OPEN",

            createdAt:
                Date.now()

        };

        await this.auditLog(
            "INCIDENT_CREATED",
            incident
        );

        return incident;

    }

    async resolveIncident(id) {

        await this.auditLog(
            "INCIDENT_RESOLVED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recoveryReport() {

        return {

            emergencyMode:
                this.state.emergencyMode,

            networkPaused:
                this.state.networkPaused,

            bridgePaused:
                this.state.bridgePaused,

            treasuryLocked:
                this.state.treasuryLocked,

            validatorsRestricted:
                this.state
                    .validatorsRestricted,

            lastIncident:
                this.state.lastIncident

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

            emergencyMode:
                this.state.emergencyMode,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "EMERGENCY",

            action,

            severity:
                "CRITICAL",

            metadata

        });

    }

}

module.exports = BXEmergency;
