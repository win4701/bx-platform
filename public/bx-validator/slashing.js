"use strict";

/**

* BXS NETWORK
* SLASHING ENGINE
* Version: 4.2.0
* 
* Responsibilities:
* - Validator violation tracking
* - Stake slashing
* - Validator jail and unjail
* - Automatic violation escalation
* - Violation history and statistics
    */

const crypto = require("crypto");
const EventEmitter = require("events");

class SlashingEngine extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Slashing options must be an object");
    }

    if (!options.validators) {
        throw new Error("Validator storage is required");
    }

    this.validators = options.validators;
    this.config = options.config || {};

    this.history = new Map();

    this.settings = {
        MAX_VIOLATIONS:
            this.config?.VALIDATORS?.MAX_VIOLATIONS ?? 10,

        MAX_HISTORY_PER_VALIDATOR:
            this.config?.VALIDATORS?.MAX_SLASHING_HISTORY ?? 1000,

        AUTO_JAIL:
            this.config?.VALIDATORS?.AUTO_JAIL ?? true
    };

    this.stats = {
        violations: 0,
        slashes: 0,
        jailed: 0,
        unjailed: 0,
        totalSlashed: "0"
    };

    this.validateConfig();
    this.validateStorage();
}

/**
 * Validate slashing configuration.
 */
validateConfig() {
    if (
        !Number.isSafeInteger(this.settings.MAX_VIOLATIONS) ||
        this.settings.MAX_VIOLATIONS < 1
    ) {
        throw new Error(
            "MAX_VIOLATIONS must be a positive integer"
        );
    }

    if (
        !Number.isSafeInteger(
            this.settings.MAX_HISTORY_PER_VALIDATOR
        ) ||
        this.settings.MAX_HISTORY_PER_VALIDATOR < 1
    ) {
        throw new Error(
            "MAX_HISTORY_PER_VALIDATOR must be a positive integer"
        );
    }

    if (typeof this.settings.AUTO_JAIL !== "boolean") {
        throw new TypeError("AUTO_JAIL must be a boolean");
    }
}

/**
 * Validate validator storage.
 */
validateStorage() {
    for (const method of ["get"]) {
        if (typeof this.validators[method] !== "function") {
            throw new Error(
                `Validator storage must implement ${method}()`
            );
        }
    }
}

/**
 * Validate an address.
 */
validateAddress(address) {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError(
            "Validator address must be a non-empty string"
        );
    }

    if (address.length > 256) {
        throw new Error("Validator address is too long");
    }

    return address.trim();
}

/**
 * Validate a percentage.
 */
validatePercentage(percentage) {
    if (
        typeof percentage !== "number" ||
        !Number.isSafeInteger(percentage) ||
        percentage < 1 ||
        percentage > 100
    ) {
        throw new RangeError(
            "Slash percentage must be an integer between 1 and 100"
        );
    }

    return percentage;
}

/**
 * Get a validator record.
 */
getValidator(address) {
    const validator = this.validators.get(address);

    if (!validator) {
        throw new Error("Validator not found");
    }

    return validator;
}

/**
 * Validate and normalize a stake amount.
 */
normalizeStake(value) {
    let amount;

    try {
        amount = BigInt(value ?? "0");
    } catch {
        throw new Error("Validator has an invalid stake amount");
    }

    if (amount < 0n) {
        throw new Error("Validator stake cannot be negative");
    }

    return amount;
}

/**
 * Persist an updated validator record when supported.
 *
 * The original storage implementation uses mutable records.
 * update() is optional for backward compatibility.
 */
async saveValidator(address, validator) {
    if (typeof this.validators.update === "function") {
        await this.validators.update(address, validator);
    }

    return validator;
}

/**
 * Record a validator violation.
 */
recordViolation(address, type, details = {}) {
    address = this.validateAddress(address);

    if (typeof type !== "string" || !type.trim()) {
        throw new TypeError("Violation type is required");
    }

    if (
        !details ||
        typeof details !== "object" ||
        Array.isArray(details)
    ) {
        throw new TypeError("Violation details must be an object");
    }

    const validator = this.getValidator(address);

    const record = {
        id: crypto.randomUUID(),
        validator: address,
        type: type.trim(),
        details: structuredClone(details),
        timestamp: Date.now()
    };

    if (!this.history.has(address)) {
        this.history.set(address, []);
    }

    const records = this.history.get(address);

    records.push(record);

    if (
        records.length >
        this.settings.MAX_HISTORY_PER_VALIDATOR
    ) {
        records.splice(
            0,
            records.length -
                this.settings.MAX_HISTORY_PER_VALIDATOR
        );
    }

    this.stats.violations++;

    this.emit("validator.violation", {
        ...record,
        details: structuredClone(record.details)
    });

    return {
        ...record,
        details: structuredClone(record.details)
    };
}

/**
 * Apply a stake penalty.
 *
 * This operation updates validator stake and voting power.
 */
async slash(address, reason, percentage = 1) {
    address = this.validateAddress(address);
    percentage = this.validatePercentage(percentage);

    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Slash reason is required");
    }

    const validator = this.getValidator(address);

    const currentStake = this.normalizeStake(
        validator.stake
    );

    const slashAmount =
        (currentStake * BigInt(percentage)) / 100n;

    const remainingStake =
        currentStake - slashAmount;

    const violation = this.recordViolation(
        address,
        reason.trim(),
        {
            percentage,
            amount: slashAmount.toString(),
            previousStake: currentStake.toString(),
            remainingStake: remainingStake.toString()
        }
    );

    validator.stake = remainingStake.toString();
    validator.votingPower = remainingStake.toString();
    validator.updatedAt = Date.now();

    await this.saveValidator(address, validator);

    this.stats.slashes++;

    this.stats.totalSlashed = (
        BigInt(this.stats.totalSlashed) + slashAmount
    ).toString();

    const result = {
        ...violation,
        amount: slashAmount.toString(),
        remainingStake: remainingStake.toString()
    };

    this.emit("validator.slashed", result);

    return result;
}

/**
 * Handle double signing.
 */
doubleSign(address) {
    return this.slash(
        address,
        "DOUBLE_SIGN",
        5
    );
}

/**
 * Handle invalid block production.
 */
invalidBlock(address) {
    return this.slash(
        address,
        "INVALID_BLOCK",
        3
    );
}

/**
 * Handle invalid voting.
 */
invalidVote(address) {
    return this.slash(
        address,
        "INVALID_VOTE",
        2
    );
}

/**
 * Handle validator downtime.
 */
downtime(address) {
    return this.slash(
        address,
        "DOWNTIME",
        1
    );
}

/**
 * Jail a validator.
 */
async jail(address, reason) {
    address = this.validateAddress(address);

    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Jail reason is required");
    }

    const validator = this.validators.get(address);

    if (!validator) {
        return false;
    }

    if (
        validator.jailed === true ||
        validator.status === "JAILED"
    ) {
        return false;
    }

    validator.jailed = true;
    validator.status = "JAILED";
    validator.jailReason = reason.trim();
    validator.jailedAt = Date.now();
    validator.updatedAt = Date.now();

    await this.saveValidator(address, validator);

    this.stats.jailed++;

    const result = {
        address,
        reason: validator.jailReason,
        timestamp: validator.jailedAt
    };

    this.emit("validator.jailed", result);

    return result;
}

/**
 * Unjail a validator.
 *
 * This method only changes validator status.
 * It does not restore previously slashed stake.
 */
async unjail(address) {
    address = this.validateAddress(address);

    const validator = this.validators.get(address);

    if (!validator) {
        return false;
    }

    if (
        validator.jailed !== true &&
        validator.status !== "JAILED"
    ) {
        return false;
    }

    validator.jailed = false;
    validator.status = "ACTIVE";

    delete validator.jailReason;
    delete validator.jailedAt;

    validator.updatedAt = Date.now();

    await this.saveValidator(address, validator);

    this.stats.unjailed++;

    const result = {
        address,
        timestamp: Date.now()
    };

    this.emit("validator.unjailed", result);

    return true;
}

/**
 * Get violation history for a validator.
 */
historyOf(address) {
    address = this.validateAddress(address);

    return (this.history.get(address) || [])
        .map(record => ({
            ...record,
            details: structuredClone(record.details)
        }));
}

/**
 * Count violations for a validator.
 */
violationsCount(address) {
    address = this.validateAddress(address);

    return (this.history.get(address) || []).length;
}

/**
 * Evaluate validator violations and apply automatic jail.
 */
async evaluate(address) {
    address = this.validateAddress(address);

    const count = this.violationsCount(address);

    if (
        this.settings.AUTO_JAIL &&
        count >= this.settings.MAX_VIOLATIONS
    ) {
        await this.jail(
            address,
            "EXCESSIVE_VIOLATIONS"
        );
    }

    return count;
}

/**
 * Clear violation history for a validator.
 */
clearHistory(address) {
    address = this.validateAddress(address);

    return this.history.delete(address);
}

/**
 * Return global slashing statistics.
 */
statistics() {
    let trackedValidators = 0;
    let totalViolations = 0;

    for (const records of this.history.values()) {
        trackedValidators++;
        totalViolations += records.length;
    }

    return {
        trackedValidators,
        violations: totalViolations,
        ...this.stats
    };
}

/**
 * Return engine health.
 */
health() {
    return {
        online: true,
        trackedValidators: this.history.size,
        violations: this.stats.violations,
        slashes: this.stats.slashes,
        jailed: this.stats.jailed,
        timestamp: Date.now()
    };
}

}

SlashingEngine.VERSION = "4.2.0";

module.exports = SlashingEngine;
