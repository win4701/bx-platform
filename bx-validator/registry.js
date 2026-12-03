"use strict";

/**

* BXS NETWORK
* VALIDATOR REGISTRY
* Version: 4.2.0
* 
* Responsibilities:
* - Validator registration and removal
* - Validator lookup and filtering
* - Active validator selection
* - Voting power calculations
* - Nakamoto coefficient
    */

const EventEmitter = require("events");

class ValidatorRegistry extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Registry options must be an object");
    }

    if (!options.validators) {
        throw new Error("Validator storage is required");
    }

    this.validators = options.validators;
    this.config = options.config || {};

    this.stats = {
        registered: 0,
        removed: 0
    };

    this.validateStorage();
}

/**
 * Validate the underlying validator storage API.
 */
validateStorage() {
    const requiredMethods = [
        "exists",
        "register",
        "get",
        "list",
        "active"
    ];

    for (const method of requiredMethods) {
        if (typeof this.validators[method] !== "function") {
            throw new Error(
                `Validator storage must implement ${method}()`
            );
        }
    }
}

/**
 * Validate a validator address.
 */
validateAddress(address) {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError("Validator address is required");
    }

    return address.trim();
}

/**
 * Convert a value into a valid non-negative integer string.
 */
normalizeAmount(value, fieldName = "amount") {
    let amount;

    try {
        amount = BigInt(value);
    } catch {
        throw new TypeError(`${fieldName} must be an integer`);
    }

    if (amount < 0n) {
        throw new RangeError(`${fieldName} cannot be negative`);
    }

    return amount.toString();
}

/**
 * Validate validator registration data.
 */
validateValidator(validator) {
    if (
        !validator ||
        typeof validator !== "object" ||
        Array.isArray(validator)
    ) {
        throw new TypeError("Validator must be an object");
    }

    const address = this.validateAddress(validator.address);

    const stake = this.normalizeAmount(
        validator.stake ?? "0",
        "Validator stake"
    );

    const votingPower = this.normalizeAmount(
        validator.votingPower ?? stake,
        "Validator voting power"
    );

    const status = validator.status ?? "ACTIVE";

    const allowedStatuses = [
        "ACTIVE",
        "INACTIVE",
        "JAILED",
        "PENDING"
    ];

    if (!allowedStatuses.includes(status)) {
        throw new Error("Invalid validator status");
    }

    if (
        validator.jailed !== undefined &&
        typeof validator.jailed !== "boolean"
    ) {
        throw new TypeError("Validator jailed flag must be boolean");
    }

    return {
        ...validator,
        address,
        stake,
        votingPower,
        status,
        jailed: validator.jailed ?? false,
        createdAt: validator.createdAt ?? Date.now(),
        updatedAt: Date.now()
    };
}

/**
 * Register a new validator.
 */
async register(validator) {
    const record = this.validateValidator(validator);

    if (this.validators.exists(record.address)) {
        throw new Error("Validator already exists");
    }

    const result = await this.validators.register(
        record.address,
        record
    );

    this.stats.registered++;

    this.emit("validator.registered", {
        validator: result,
        timestamp: Date.now()
    });

    return result;
}

/**
 * Remove a validator.
 *
 * Validators with non-zero stake cannot be removed.
 */
async remove(address) {
    address = this.validateAddress(address);

    const validator = this.validators.get(address);

    if (!validator) {
        return false;
    }

    const stake = this.normalizeAmount(
        validator.stake ?? "0",
        "Validator stake"
    );

    if (BigInt(stake) > 0n) {
        throw new Error(
            "Cannot remove a validator with remaining stake"
        );
    }

    if (typeof this.validators.remove === "function") {
        await this.validators.remove(address);
    } else if (
        this.validators.validators &&
        typeof this.validators.validators.delete === "function"
    ) {
        this.validators.validators.delete(address);
    } else {
        throw new Error(
            "Validator storage does not support removal"
        );
    }

    this.stats.removed++;

    this.emit("validator.removed", {
        address,
        timestamp: Date.now()
    });

    return true;
}

/**
 * Get a validator by address.
 */
get(address) {
    address = this.validateAddress(address);

    return this.validators.get(address) || null;
}

/**
 * Check whether a validator exists.
 */
exists(address) {
    address = this.validateAddress(address);

    return this.validators.exists(address);
}

/**
 * Return all validators.
 */
list() {
    const records = this.validators.list();

    if (!Array.isArray(records)) {
        throw new Error("Validator storage returned an invalid list");
    }

    return records;
}

/**
 * Return validators that are active according to storage.
 */
activeValidators() {
    const records = this.validators.active();

    if (!Array.isArray(records)) {
        throw new Error("Validator storage returned an invalid active list");
    }

    return records.filter(
        validator =>
            validator &&
            validator.status === "ACTIVE" &&
            validator.jailed !== true
    );
}

/**
 * Sort validators by voting power using exact BigInt comparison.
 */
sortByVotingPower(validators) {
    return [...validators].sort((a, b) => {
        const powerA = BigInt(
            this.normalizeAmount(
                a.votingPower ?? a.stake ?? "0",
                "Voting power"
            )
        );

        const powerB = BigInt(
            this.normalizeAmount(
                b.votingPower ?? b.stake ?? "0",
                "Voting power"
            )
        );

        if (powerA > powerB) return -1;
        if (powerA < powerB) return 1;

        return String(a.address).localeCompare(String(b.address));
    });
}

/**
 * Return the top validators by voting power.
 */
topValidators(limit = undefined) {
    if (limit === undefined) {
        limit =
            this.config?.CONSENSUS?.MAX_VALIDATORS ?? 101;
    }

    if (
        !Number.isSafeInteger(limit) ||
        limit < 0
    ) {
        throw new RangeError(
            "Validator limit must be a non-negative integer"
        );
    }

    if (limit === 0) {
        return [];
    }

    return this.sortByVotingPower(
        this.activeValidators()
    ).slice(0, limit);
}

/**
 * Get validator status.
 */
status(address) {
    const validator = this.get(address);

    return validator
        ? validator.status
        : null;
}

/**
 * Return the active consensus set.
 */
activeSet() {
    return this.topValidators();
}

/**
 * Calculate total voting power of the active set.
 */
totalVotingPower() {
    let total = 0n;

    for (const validator of this.activeSet()) {
        total += BigInt(
            this.normalizeAmount(
                validator.votingPower ?? validator.stake ?? "0",
                "Voting power"
            )
        );
    }

    return total.toString();
}

/**
 * Find validators by status.
 */
byStatus(status) {
    if (typeof status !== "string" || !status.trim()) {
        throw new TypeError("Validator status is required");
    }

    return this.list().filter(
        validator => validator.status === status.trim()
    );
}

/**
 * Return jailed validators.
 */
jailed() {
    return this.list().filter(
        validator =>
            validator.jailed === true ||
            validator.status === "JAILED"
    );
}

/**
 * Return total registered validator count.
 */
count() {
    return this.list().length;
}

/**
 * Calculate the Nakamoto coefficient.
 *
 * Returns the minimum number of validators required
 * to control at least one-third of active voting power.
 */
nakamotoCoefficient() {
    const validators = this.sortByVotingPower(
        this.activeSet()
    );

    const total = BigInt(this.totalVotingPower());

    if (total === 0n) {
        return 0;
    }

    let accumulated = 0n;
    let count = 0;

    for (const validator of validators) {
        accumulated += BigInt(
            this.normalizeAmount(
                validator.votingPower ?? validator.stake ?? "0",
                "Voting power"
            )
        );

        count++;

        if (accumulated * 3n >= total) {
            return count;
        }
    }

    return count;
}

/**
 * Return registry statistics.
 */
statistics() {
    return {
        validators: this.count(),
        active: this.activeValidators().length,
        jailed: this.jailed().length,
        votingPower: this.totalVotingPower(),
        nakamoto: this.nakamotoCoefficient(),
        registered: this.stats.registered,
        removed: this.stats.removed
    };
}

/**
 * Return registry health.
 */
health() {
    return {
        online: true,
        validators: this.count(),
        active: this.activeValidators().length,
        timestamp: Date.now()
    };
}

}

ValidatorRegistry.VERSION = "4.2.0";

module.exports = ValidatorRegistry;
