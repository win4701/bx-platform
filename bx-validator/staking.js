"use strict";

/**

* BXS NETWORK
* STAKING ENGINE
* Version: 4.2.0
* 
* Responsibilities:
* - Validator staking and unstaking
* - Delegation and undelegation
* - Unbonding period management
* - Voting power queries
* - Staking statistics
    */

const crypto = require("crypto");
const EventEmitter = require("events");

class StakingEngine extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Staking options must be an object");
    }

    if (!options.validators) {
        throw new Error("Validator storage is required");
    }

    this.accounts = options.accounts || null;
    this.validators = options.validators;
    this.config = options.config || {};

    this.delegations = new Map();
    this.unbondings = new Map();

    this.stats = {
        stakeOperations: 0,
        unstakeOperations: 0,
        delegationOperations: 0,
        undelegationOperations: 0,
        releasedUnbondings: 0
    };

    this.validateStorage();
    this.unbondingPeriod = this.getUnbondingPeriod();
}

/**
 * Validate the validator storage interface.
 */
validateStorage() {
    const requiredMethods = [
        "get",
        "addStake",
        "removeStake",
        "list"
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
 * Read and validate the configured unbonding period.
 */
getUnbondingPeriod() {
    const period =
        this.config?.VALIDATORS?.UNBONDING_PERIOD ??
        604800000;

    if (
        !Number.isSafeInteger(period) ||
        period < 0
    ) {
        throw new Error(
            "UNBONDING_PERIOD must be a non-negative integer in milliseconds"
        );
    }

    return period;
}

/**
 * Validate an account or validator address.
 */
validateAddress(address, field = "Address") {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError(`${field} must be a non-empty string`);
    }

    if (address.length > 256) {
        throw new Error(`${field} is too long`);
    }

    return address.trim();
}

/**
 * Convert an amount into a positive integer string.
 */
normalizeAmount(amount) {
    if (
        typeof amount === "number" &&
        !Number.isSafeInteger(amount)
    ) {
        throw new TypeError(
            "Numeric amounts must be safe integers; use strings or BigInt for large values"
        );
    }

    let value;

    try {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("Invalid amount type");
        }

        if (
            typeof amount === "string" &&
            !/^\d+$/.test(amount.trim())
        ) {
            throw new Error("Amount must be a positive integer");
        }

        value = BigInt(amount);
    } catch {
        throw new TypeError("Amount must be a valid integer");
    }

    if (value <= 0n) {
        throw new RangeError("Amount must be greater than zero");
    }

    return value;
}

/**
 * Get a validator and ensure it exists.
 */
getValidator(address) {
    const validator = this.validators.get(address);

    if (!validator) {
        throw new Error("Validator not found");
    }

    if (
        validator.jailed === true ||
        validator.status === "JAILED"
    ) {
        throw new Error("Validator is jailed");
    }

    return validator;
}

/**
 * Create an unbonding record.
 */
createUnbonding({
    owner,
    validator,
    amount,
    type
}) {
    const now = Date.now();

    const record = {
        id: crypto.randomUUID(),
        owner,
        validator,
        amount: amount.toString(),
        type,
        createdAt: now,
        unlockAt: now + this.unbondingPeriod,
        released: false
    };

    this.unbondings.set(record.id, record);

    this.emit("unbonding.created", {
        ...record
    });

    return {
        ...record
    };
}

/**
 * Add self-stake to a validator.
 */
async stake(validatorAddress, amount) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const value = this.normalizeAmount(amount);
    const validator = this.getValidator(validatorAddress);

    await this.validators.addStake(
        validatorAddress,
        value.toString()
    );

    this.stats.stakeOperations++;

    const updated = this.validators.get(validatorAddress);

    const result = updated || validator;

    this.emit("stake.created", {
        validator: validatorAddress,
        amount: value.toString(),
        totalStake: result.stake ?? null,
        timestamp: Date.now()
    });

    return result;
}

/**
 * Remove self-stake and create an unbonding record.
 *
 * The amount stops contributing to validator voting power
 * immediately and becomes releasable after the waiting period.
 */
async unstake(validatorAddress, amount) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const value = this.normalizeAmount(amount);

    this.getValidator(validatorAddress);

    await this.validators.removeStake(
        validatorAddress,
        value.toString()
    );

    const unbonding = this.createUnbonding({
        owner: validatorAddress,
        validator: validatorAddress,
        amount: value,
        type: "SELF_UNSTAKE"
    });

    this.stats.unstakeOperations++;

    this.emit("stake.removed", {
        validator: validatorAddress,
        amount: value.toString(),
        unbondingId: unbonding.id,
        unlockAt: unbonding.unlockAt,
        timestamp: Date.now()
    });

    return {
        success: true,
        unbonding
    };
}

/**
 * Delegate tokens to a validator.
 */
async delegate(delegator, validatorAddress, amount) {
    delegator = this.validateAddress(
        delegator,
        "Delegator address"
    );

    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const value = this.normalizeAmount(amount);

    this.getValidator(validatorAddress);

    const key = `${delegator}:${validatorAddress}`;

    const current = this.delegations.get(key) || {
        delegator,
        validator: validatorAddress,
        amount: "0",
        createdAt: Date.now()
    };

    const updatedAmount =
        BigInt(current.amount) + value;

    await this.validators.addStake(
        validatorAddress,
        value.toString()
    );

    current.amount = updatedAmount.toString();
    current.updatedAt = Date.now();

    this.delegations.set(key, current);

    this.stats.delegationOperations++;

    const result = {
        ...current
    };

    this.emit("delegation.created", result);

    return result;
}

/**
 * Remove delegated tokens and create an unbonding record.
 */
async undelegate(delegator, validatorAddress, amount) {
    delegator = this.validateAddress(
        delegator,
        "Delegator address"
    );

    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const value = this.normalizeAmount(amount);

    const key = `${delegator}:${validatorAddress}`;
    const delegation = this.delegations.get(key);

    if (!delegation) {
        throw new Error("Delegation not found");
    }

    const currentAmount = BigInt(delegation.amount);

    if (value > currentAmount) {
        throw new Error("Undelegation amount exceeds delegation");
    }

    this.getValidator(validatorAddress);

    await this.validators.removeStake(
        validatorAddress,
        value.toString()
    );

    const remaining = currentAmount - value;

    if (remaining === 0n) {
        this.delegations.delete(key);
    } else {
        delegation.amount = remaining.toString();
        delegation.updatedAt = Date.now();
        this.delegations.set(key, delegation);
    }

    const unbonding = this.createUnbonding({
        owner: delegator,
        validator: validatorAddress,
        amount: value,
        type: "DELEGATION"
    });

    this.stats.undelegationOperations++;

    const result = {
        delegator,
        validator: validatorAddress,
        amount: remaining.toString(),
        unbonding
    };

    this.emit("delegation.removed", result);

    return result;
}

/**
 * Return all delegations belonging to an account.
 */
delegationsOf(delegator) {
    delegator = this.validateAddress(
        delegator,
        "Delegator address"
    );

    return Array.from(this.delegations.values())
        .filter(item => item.delegator === delegator)
        .map(item => ({ ...item }));
}

/**
 * Return all delegations assigned to a validator.
 */
validatorDelegations(validatorAddress) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    return Array.from(this.delegations.values())
        .filter(item => item.validator === validatorAddress)
        .map(item => ({ ...item }));
}

/**
 * Get validator voting power.
 */
votingPower(validatorAddress) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const validator = this.validators.get(validatorAddress);

    if (!validator) {
        return "0";
    }

    const power =
        validator.votingPower ??
        validator.stake ??
        "0";

    try {
        const value = BigInt(power);

        if (value < 0n) {
            throw new Error("Negative voting power");
        }

        return value.toString();
    } catch {
        throw new Error("Validator has invalid voting power");
    }
}

/**
 * Return all pending unbonding records.
 */
pendingUnbondings() {
    return Array.from(this.unbondings.values())
        .filter(record => !record.released)
        .map(record => ({ ...record }));
}

/**
 * Return unbondings whose waiting period has elapsed.
 */
releasableUnbondings() {
    const now = Date.now();

    return this.pendingUnbondings()
        .filter(record => record.unlockAt <= now);
}

/**
 * Release an unbonding record after its waiting period.
 *
 * This updates the staking record only. Actual token transfer
 * must be handled by the account or ledger layer.
 */
releaseUnbonding(id) {
    if (typeof id !== "string" || !id.trim()) {
        throw new TypeError("Unbonding ID is required");
    }

    const record = this.unbondings.get(id);

    if (!record || record.released) {
        return null;
    }

    if (Date.now() < record.unlockAt) {
        throw new Error("Unbonding period has not elapsed");
    }

    record.released = true;
    record.releasedAt = Date.now();

    this.stats.releasedUnbondings++;

    const result = {
        ...record
    };

    this.emit("unbonding.released", result);

    return result;
}

/**
 * Return total validator stake.
 */
totalStaked() {
    const validators = this.validators.list();

    if (!Array.isArray(validators)) {
        throw new Error("Validator storage returned an invalid list");
    }

    let total = 0n;

    for (const validator of validators) {
        let amount;

        try {
            amount = BigInt(validator.stake ?? "0");
        } catch {
            throw new Error(
                `Invalid stake amount for validator ${validator.address}`
            );
        }

        if (amount < 0n) {
            throw new Error(
                `Negative stake amount for validator ${validator.address}`
            );
        }

        total += amount;
    }

    return total.toString();
}

/**
 * Return total amount currently being unbonded.
 */
totalUnbonding() {
    let total = 0n;

    for (const record of this.unbondings.values()) {
        if (!record.released) {
            total += BigInt(record.amount);
        }
    }

    return total.toString();
}

/**
 * Return staking statistics.
 */
statistics() {
    const validators = this.validators.list();

    return {
        validators: validators.length,
        delegations: this.delegations.size,
        unbondings: this.pendingUnbondings().length,
        releasableUnbondings: this.releasableUnbondings().length,
        totalStaked: this.totalStaked(),
        totalUnbonding: this.totalUnbonding(),
        ...this.stats
    };
}

/**
 * Return staking engine health.
 */
health() {
    return {
        online: true,
        totalStaked: this.totalStaked(),
        totalUnbonding: this.totalUnbonding(),
        delegations: this.delegations.size,
        pendingUnbondings: this.pendingUnbondings().length,
        timestamp: Date.now()
    };
}

}

StakingEngine.VERSION = "4.2.0";

module.exports = StakingEngine;
