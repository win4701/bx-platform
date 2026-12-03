"use strict";

/**

* BXS NETWORK
* SECURITY CORE
* Version: 4.2.0
* 
* Central security coordinator.
* 
* Responsibilities:
* - Threat and anomaly inspection
* - Risk scoring and threat classification
* - Incident creation and emergency handling
* - Key verification and rotation
* - Network security state management
    */

const EventEmitter = require("events");

class SecurityCore extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("SecurityCore options must be an object");
    }

    this.config = {
        MAX_RISK_SCORE: 70,
        FAIL_CLOSED: true,
        AUTO_UPDATE_THREAT_LEVEL: true,
        ...(
            options.config && typeof options.config === "object"
                ? options.config
                : {}
        )
    };

    this.validateConfig();

    this.threatEngine = options.threatEngine || null;
    this.anomalyEngine = options.anomalyEngine || null;
    this.incidentManager = options.incidentManager || null;
    this.keyManager = options.keyManager || null;

    this.status = {
        enabled: true,
        threatLevel: "LOW",
        incidents: 0,
        lastIncident: null,
        lastInspection: null,
        lastRiskScore: 0,
        emergencyReason: null
    };

    this.stats = {
        inspections: 0,
        allowed: 0,
        blocked: 0,
        inspectionErrors: 0,
        keyVerifications: 0,
        keyRotations: 0
    };
}

/**
 * Validate security configuration.
 */
validateConfig() {
    if (
        typeof this.config.MAX_RISK_SCORE !== "number" ||
        !Number.isFinite(this.config.MAX_RISK_SCORE) ||
        this.config.MAX_RISK_SCORE < 0 ||
        this.config.MAX_RISK_SCORE > 100
    ) {
        throw new Error(
            "MAX_RISK_SCORE must be a number between 0 and 100"
        );
    }

    if (typeof this.config.FAIL_CLOSED !== "boolean") {
        throw new TypeError("FAIL_CLOSED must be a boolean");
    }

    if (typeof this.config.AUTO_UPDATE_THREAT_LEVEL !== "boolean") {
        throw new TypeError(
            "AUTO_UPDATE_THREAT_LEVEL must be a boolean"
        );
    }
}

/**
 * Validate a numeric score.
 */
normalizeScore(value) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return 0;
    }

    return Math.max(0, Math.min(100, value));
}

/**
 * Calculate combined risk score.
 *
 * Individual scores are limited to 0-100.
 * The combined score is also capped at 100.
 */
calculateRiskScore(threatResult = {}, anomalyResult = {}) {
    const threatScore = this.normalizeScore(
        threatResult.score
    );

    const anomalyScore = this.normalizeScore(
        anomalyResult.score
    );

    return {
        threatScore,
        anomalyScore,
        riskScore: Math.min(
            100,
            threatScore + anomalyScore
        )
    };
}

/**
 * Determine threat level from a risk score.
 */
getThreatLevel(score) {
    if (score >= 90) return "CRITICAL";
    if (score >= 70) return "HIGH";
    if (score >= 40) return "MEDIUM";
    return "LOW";
}

/**
 * Update current threat level.
 */
setThreatLevel(level) {
    const allowedLevels = [
        "LOW",
        "MEDIUM",
        "HIGH",
        "CRITICAL"
    ];

    if (!allowedLevels.includes(level)) {
        throw new Error("Invalid threat level");
    }

    const previousLevel = this.status.threatLevel;

    this.status.threatLevel = level;

    if (previousLevel !== level) {
        this.emit("security.threat", {
            previousLevel,
            threatLevel: level,
            timestamp: Date.now()
        });
    }

    return true;
}

/**
 * Read current threat level.
 */
getThreatLevelValue() {
    return this.status.threatLevel;
}

/**
 * Check whether required security engines are available.
 */
validateEngines() {
    if (
        !this.threatEngine ||
        typeof this.threatEngine.analyze !== "function"
    ) {
        throw new Error("Threat engine is unavailable");
    }

    if (
        !this.anomalyEngine ||
        typeof this.anomalyEngine.analyze !== "function"
    ) {
        throw new Error("Anomaly engine is unavailable");
    }
}

/**
 * Main security inspection.
 */
async inspect(context = {}) {
    if (!this.status.enabled) {
        return {
            allowed: false,
            reason: "SECURITY_DISABLED",
            riskScore: 100,
            threatLevel: this.status.threatLevel
        };
    }

    if (
        !context ||
        typeof context !== "object" ||
        Array.isArray(context)
    ) {
        throw new TypeError("Inspection context must be an object");
    }

    this.stats.inspections++;
    this.status.lastInspection = Date.now();

    try {
        this.validateEngines();

        const [
            threatResult,
            anomalyResult
        ] = await Promise.all([
            this.threatEngine.analyze(context),
            this.anomalyEngine.analyze(context)
        ]);

        if (
            !threatResult ||
            typeof threatResult !== "object" ||
            !anomalyResult ||
            typeof anomalyResult !== "object"
        ) {
            throw new Error("Security engine returned an invalid result");
        }

        const scores = this.calculateRiskScore(
            threatResult,
            anomalyResult
        );

        const riskScore = scores.riskScore;
        const threatLevel = this.getThreatLevel(riskScore);

        this.status.lastRiskScore = riskScore;

        if (this.config.AUTO_UPDATE_THREAT_LEVEL) {
            this.setThreatLevel(threatLevel);
        }

        const allowed =
            riskScore < this.config.MAX_RISK_SCORE;

        const result = {
            allowed,
            riskScore,
            threatScore: scores.threatScore,
            anomalyScore: scores.anomalyScore,
            threatLevel,
            threshold: this.config.MAX_RISK_SCORE,
            timestamp: Date.now()
        };

        if (!allowed) {
            this.stats.blocked++;

            await this.raiseIncident({
                type: "SECURITY_RISK",
                severity: threatLevel,
                score: riskScore,
                threatScore: scores.threatScore,
                anomalyScore: scores.anomalyScore,
                context
            });

            this.emit("security.blocked", result);
        } else {
            this.stats.allowed++;
            this.emit("security.allowed", result);
        }

        this.emit("security.inspected", result);

        return result;
    } catch (error) {
        this.stats.inspectionErrors++;

        this.emit("security.error", {
            operation: "inspect",
            message: error.message,
            timestamp: Date.now()
        });

        if (this.config.FAIL_CLOSED) {
            this.stats.blocked++;

            return {
                allowed: false,
                reason: "SECURITY_INSPECTION_FAILED",
                error: error.message,
                riskScore: 100,
                threatLevel: "CRITICAL",
                timestamp: Date.now()
            };
        }

        this.stats.allowed++;

        return {
            allowed: true,
            reason: "SECURITY_INSPECTION_FAILED",
            warning: error.message,
            timestamp: Date.now()
        };
    }
}

/**
 * Create and register a security incident.
 */
async raiseIncident(incident = {}) {
    if (
        !incident ||
        typeof incident !== "object" ||
        Array.isArray(incident)
    ) {
        throw new TypeError("Incident must be an object");
    }

    if (
        !this.incidentManager ||
        typeof this.incidentManager.createIncident !== "function"
    ) {
        throw new Error("Incident manager is unavailable");
    }

    const payload = {
        ...incident,
        createdAt: Date.now()
    };

    const created = await this.incidentManager.createIncident(payload);

    this.status.incidents++;
    this.status.lastIncident = Date.now();

    this.emit("security.incident", {
        incident: payload,
        result: created,
        timestamp: Date.now()
    });

    return created;
}

/**
 * Enable emergency mode.
 *
 * The incident is created before disabling security inspection.
 */
async emergencyMode(reason) {
    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Emergency reason is required");
    }

    const incident = await this.raiseIncident({
        type: "EMERGENCY_MODE",
        severity: "CRITICAL",
        reason: reason.trim()
    });

    this.status.enabled = false;
    this.status.threatLevel = "CRITICAL";
    this.status.emergencyReason = reason.trim();

    this.emit("security.emergency", {
        reason: reason.trim(),
        incident,
        timestamp: Date.now()
    });

    return true;
}

/**
 * Restore normal security inspection.
 */
async restore(reason = "Security restored") {
    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Restore reason must be a non-empty string");
    }

    this.status.enabled = true;
    this.status.emergencyReason = null;

    this.emit("security.restore", {
        reason: reason.trim(),
        timestamp: Date.now()
    });

    return true;
}

/**
 * Validate a module payload through the security engines.
 */
async validateModule(moduleName, payload) {
    if (
        typeof moduleName !== "string" ||
        !moduleName.trim()
    ) {
        throw new TypeError("Module name is required");
    }

    return this.inspect({
        module: moduleName.trim(),
        payload
    });
}

/**
 * Verify that a key exists and is active.
 */
async verifyKey(keyId) {
    if (
        typeof keyId !== "string" ||
        !keyId.trim()
    ) {
        return false;
    }

    if (
        !this.keyManager ||
        typeof this.keyManager.exists !== "function"
    ) {
        throw new Error("Key manager is unavailable");
    }

    this.stats.keyVerifications++;

    return this.keyManager.exists(keyId);
}

/**
 * Rotate an active key.
 */
async rotateKey(keyId) {
    if (
        typeof keyId !== "string" ||
        !keyId.trim()
    ) {
        throw new TypeError("Key ID is required");
    }

    if (
        !this.keyManager ||
        typeof this.keyManager.rotate !== "function"
    ) {
        throw new Error("Key manager is unavailable");
    }

    const active = await this.verifyKey(keyId);

    if (!active) {
        return null;
    }

    const result = await this.keyManager.rotate(keyId);

    if (!result) {
        return null;
    }

    this.stats.keyRotations++;

    this.emit("security.key.rotated", {
        keyId,
        timestamp: Date.now()
    });

    return result;
}

/**
 * Lock network operations through the security state.
 */
async lockNetwork(reason) {
    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Network lock reason is required");
    }

    await this.raiseIncident({
        type: "NETWORK_LOCK",
        severity: "CRITICAL",
        reason: reason.trim()
    });

    this.status.enabled = false;
    this.status.threatLevel = "CRITICAL";
    this.status.emergencyReason = reason.trim();

    this.emit("security.network.locked", {
        reason: reason.trim(),
        timestamp: Date.now()
    });

    return true;
}

/**
 * Unlock network operations.
 */
async unlockNetwork(reason = "Network unlocked") {
    return this.restore(reason);
}

/**
 * Get a security status report.
 */
statusReport() {
    return {
        ...this.status,
        statistics: { ...this.stats },
        timestamp: Date.now()
    };
}

/**
 * Get component health information.
 */
health() {
    return {
        version: "4.2.0",
        online: true,
        enabled: this.status.enabled,
        threatLevel: this.status.threatLevel,
        riskScore: this.status.lastRiskScore,
        incidents: this.status.incidents,
        lastIncident: this.status.lastIncident,
        components: {
            threatEngine: Boolean(
                this.threatEngine &&
                typeof this.threatEngine.analyze === "function"
            ),
            anomalyEngine: Boolean(
                this.anomalyEngine &&
                typeof this.anomalyEngine.analyze === "function"
            ),
            incidentManager: Boolean(
                this.incidentManager &&
                typeof this.incidentManager.createIncident === "function"
            ),
            keyManager: Boolean(
                this.keyManager &&
                typeof this.keyManager.exists === "function" &&
                typeof this.keyManager.rotate === "function"
            )
        },
        timestamp: Date.now()
    };
}

/**
 * Return operational statistics.
 */
statistics() {
    return {
        ...this.stats,
        incidents: this.status.incidents,
        enabled: this.status.enabled,
        threatLevel: this.status.threatLevel,
        lastRiskScore: this.status.lastRiskScore
    };
}

}

module.exports = SecurityCore;
