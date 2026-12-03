"use strict";

/**

* BXS NETWORK
* VALIDATOR ENGINE
* Version: 4.2.0
* 
* Main validator coordinator.
  */

const EventEmitter = require("events");

class ValidatorEngine extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Validator options must be an object");
    }

    this.registry = options.registry || null;
    this.staking = options.staking || null;
    this.slashing = options.slashing || null;
    this.rewards = options.rewards || null;
    this.performance = options.performance || null;
    this.consensus = options.consensus || null;

    this.config = options.config || {};

    this.running = false;
    this.startedAt = null;

    this.stats = {
        registrations: 0,
        removals: 0,
        proposals: 0,
        votes: 0,
        slashes: 0,
        errors: 0
    };
}

/**
 * Validate a required module and its methods.
 */
requireModule(name, methods = []) {
    const module = this[name];

    if (!module) {
        throw new Error(`${name} module is unavailable`);
    }

    for (const method of methods) {
        if (typeof module[method] !== "function") {
            throw new Error(
                `${name}.${method}() is not available`
            );
        }
    }

    return module;
}

/**
 * Validate an address.
 */
validateAddress(address) {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError("A valid validator address is required");
    }

    return address.trim();
}

/**
 * Validate a positive integer amount represented as a string,
 * number, or bigint.
 */
validateAmount(amount) {
    let value;

    try {
        value = BigInt(amount);
    } catch {
        throw new TypeError("Invalid staking amount");
    }

    if (value <= 0n) {
        throw new RangeError("Amount must be greater than zero");
    }

    return value.toString();
}

/**
 * Start validator engine.
 */
async start() {
    if (this.running) {
        return true;
    }

    this.running = true;
    this.startedAt = Date.now();

    this.emit("validator.started", {
        timestamp: this.startedAt
    });

    return true;
}

/**
 * Stop validator engine.
 */
async stop() {
    if (!this.running) {
        return true;
    }

    this.running = false;

    this.emit("validator.stopped", {
        timestamp: Date.now()
    });

    return true;
}

/**
 * Check running state.
 */
isRunning() {
    return this.running;
}

/**
 * Register a validator.
 */
async register(validator) {
    const registry = this.requireModule(
        "registry",
        ["register"]
    );

    if (!validator || typeof validator !== "object") {
        throw new TypeError("Validator data must be an object");
    }

    this.validateAddress(validator.address);

    try {
        const result = await registry.register(validator);

        this.stats.registrations++;

        this.emit("validator.registered", result);

        return result;
    } catch (error) {
        this.stats.errors++;
        throw error;
    }
}

/**
 * Remove a validator.
 */
async remove(address) {
    address = this.validateAddress(address);

    const registry = this.requireModule(
        "registry",
        ["remove"]
    );

    try {
        const result = await registry.remove(address);

        if (result) {
            this.stats.removals++;

            this.emit("validator.removed", {
                address,
                timestamp: Date.now()
            });
        }

        return result;
    } catch (error) {
        this.stats.errors++;
        throw error;
    }
}

/**
 * Get validator information.
 */
async get(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "registry",
        ["get"]
    ).get(address);
}

/**
 * List validators.
 */
async list() {
    return this.requireModule(
        "registry",
        ["list"]
    ).list();
}

/**
 * Stake tokens for a validator.
 */
async stake(address, amount) {
    address = this.validateAddress(address);
    amount = this.validateAmount(amount);

    return this.requireModule(
        "staking",
        ["stake"]
    ).stake(address, amount);
}

/**
 * Request unstaking.
 */
async unstake(address, amount) {
    address = this.validateAddress(address);
    amount = this.validateAmount(amount);

    return this.requireModule(
        "staking",
        ["unstake"]
    ).unstake(address, amount);
}

/**
 * Delegate tokens to a validator.
 */
async delegation(delegator, validator, amount) {
    delegator = this.validateAddress(delegator);
    validator = this.validateAddress(validator);
    amount = this.validateAmount(amount);

    return this.requireModule(
        "staking",
        ["delegate"]
    ).delegate(delegator, validator, amount);
}

/**
 * Undelegate tokens.
 */
async undelegation(delegator, validator, amount) {
    delegator = this.validateAddress(delegator);
    validator = this.validateAddress(validator);
    amount = this.validateAmount(amount);

    return this.requireModule(
        "staking",
        ["undelegate"]
    ).undelegate(delegator, validator, amount);
}

/**
 * Read delegations belonging to an account.
 */
async delegationsOf(delegator) {
    delegator = this.validateAddress(delegator);

    return this.requireModule(
        "staking",
        ["delegationsOf"]
    ).delegationsOf(delegator);
}

/**
 * Read delegations assigned to a validator.
 */
async validatorDelegations(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "staking",
        ["validatorDelegations"]
    ).validatorDelegations(address);
}

/**
 * Read validator voting power.
 */
async votingPower(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "staking",
        ["votingPower"]
    ).votingPower(address);
}

/**
 * Propose a block.
 */
async proposeBlock(validator, block) {
    if (!this.running) {
        throw new Error("Validator engine is stopped");
    }

    validator = this.validateAddress(validator);

    if (!block || typeof block !== "object") {
        throw new TypeError("Block data is required");
    }

    try {
        const result = await this.requireModule(
            "consensus",
            ["proposeBlock"]
        ).proposeBlock(validator, block);

        this.stats.proposals++;

        this.emit("validator.block.proposed", {
            validator,
            block,
            result
        });

        return result;
    } catch (error) {
        this.stats.errors++;
        throw error;
    }
}

/**
 * Vote on a block proposal.
 */
async vote(validator, proposal) {
    validator = this.validateAddress(validator);

    if (!proposal || typeof proposal !== "object") {
        throw new TypeError("Proposal data is required");
    }

    try {
        const result = await this.requireModule(
            "consensus",
            ["vote"]
        ).vote(validator, proposal);

        this.stats.votes++;

        this.emit("validator.vote", {
            validator,
            result
        });

        return result;
    } catch (error) {
        this.stats.errors++;
        throw error;
    }
}

/**
 * Record a successfully produced block.
 */
async recordProducedBlock(address, block = {}) {
    address = this.validateAddress(address);

    return this.requireModule(
        "performance",
        ["recordProducedBlock"]
    ).recordProducedBlock(address, block);
}

/**
 * Record a missed block.
 */
async recordMissedBlock(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "performance",
        ["recordMissedBlock"]
    ).recordMissedBlock(address);
}

/**
 * Record a validator vote result.
 */
async recordVote(address, success = true) {
    address = this.validateAddress(address);

    if (typeof success !== "boolean") {
        throw new TypeError("Vote success must be a boolean");
    }

    return this.requireModule(
        "performance",
        ["recordVote"]
    ).recordVote(address, success);
}

/**
 * Record validator network latency.
 */
async recordLatency(address, latency) {
    address = this.validateAddress(address);

    if (
        typeof latency !== "number" ||
        !Number.isFinite(latency) ||
        latency < 0
    ) {
        throw new TypeError("Latency must be a non-negative number");
    }

    return this.requireModule(
        "performance",
        ["recordLatency"]
    ).recordLatency(address, latency);
}

/**
 * Get validator performance score.
 */
async score(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "performance",
        ["score"]
    ).score(address);
}

/**
 * Distribute block rewards.
 *
 * V3 interface aligns with RewardsEngine.distribute(
 * validatorAddress, block
 * ).
 */
async distributeRewards(validatorAddress, block) {
    validatorAddress = this.validateAddress(validatorAddress);

    if (!block || typeof block !== "object") {
        throw new TypeError("Block data is required");
    }

    return this.requireModule(
        "rewards",
        ["distribute"]
    ).distribute(validatorAddress, block);
}

/**
 * Distribute epoch rewards.
 */
async distributeEpochRewards(validators) {
    if (!Array.isArray(validators)) {
        throw new TypeError("Validators must be an array");
    }

    return this.requireModule(
        "rewards",
        ["distributeEpoch"]
    ).distributeEpoch(validators);
}

/**
 * Get validator reward information.
 *
 * The current RewardsEngine does not expose a per-validator
 * reward query. This method therefore returns matching history.
 */
async validatorReward(address) {
    address = this.validateAddress(address);

    const rewards = this.requireModule(
        "rewards",
        ["rewardsHistory"]
    );

    return rewards.rewardsHistory().filter(
        entry => entry.validator === address
    );
}

/**
 * Slash validator stake.
 */
async slash(address, reason, percentage = 1) {
    address = this.validateAddress(address);

    if (
        typeof percentage !== "number" ||
        !Number.isInteger(percentage) ||
        percentage < 1 ||
        percentage > 100
    ) {
        throw new RangeError(
            "Slash percentage must be an integer between 1 and 100"
        );
    }

    try {
        const result = this.requireModule(
            "slashing",
            ["slash"]
        ).slash(address, reason, percentage);

        this.stats.slashes++;

        this.emit("validator.slashed", result);

        return result;
    } catch (error) {
        this.stats.errors++;
        throw error;
    }
}

/**
 * Jail a validator.
 */
async jail(address, reason) {
    address = this.validateAddress(address);

    if (typeof reason !== "string" || !reason.trim()) {
        throw new TypeError("Jail reason is required");
    }

    return this.requireModule(
        "slashing",
        ["jail"]
    ).jail(address, reason.trim());
}

/**
 * Unjail a validator.
 */
async unjail(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "slashing",
        ["unjail"]
    ).unjail(address);
}

/**
 * Read validator violation history.
 */
async violationHistory(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "slashing",
        ["historyOf"]
    ).historyOf(address);
}

/**
 * Evaluate validator violations.
 */
async evaluateViolations(address) {
    address = this.validateAddress(address);

    return this.requireModule(
        "slashing",
        ["evaluate"]
    ).evaluate(address);
}

/**
 * Return active validators.
 */
async activeValidators() {
    return this.requireModule(
        "registry",
        ["activeValidators"]
    ).activeValidators();
}

/**
 * Return top validators.
 */
async topValidators(limit) {
    const registry = this.requireModule(
        "registry",
        ["topValidators"]
    );

    if (limit === undefined) {
        limit =
            this.config?.CONSENSUS?.MAX_VALIDATORS ?? 101;
    }

    if (
        !Number.isSafeInteger(limit) ||
        limit < 1
    ) {
        throw new RangeError("Validator limit must be a positive integer");
    }

    return registry.topValidators(limit);
}

/**
 * Return validator count.
 */
async count() {
    return this.requireModule(
        "registry",
        ["count"]
    ).count();
}

/**
 * Return staking statistics.
 */
async stakingStatistics() {
    return this.requireModule(
        "staking",
        ["statistics"]
    ).statistics();
}

/**
 * Return complete component health.
 */
async health() {
    const registry = this.requireModule(
        "registry",
        ["count", "activeValidators"]
    );

    const [validators, active] = await Promise.all([
        registry.count(),
        registry.activeValidators()
    ]);

    return {
        online: this.running,
        validators,
        active: active.length,
        startedAt: this.startedAt,
        timestamp: Date.now()
    };
}

/**
 * Collect statistics from all available engines.
 */
async statistics() {
    const result = {};

    const modules = [
        ["registry", "registry"],
        ["staking", "staking"],
        ["rewards", "rewards"],
        ["slashing", "slashing"],
        ["performance", "performance"]
    ];

    for (const [name, property] of modules) {
        const module = this[property];

        if (module && typeof module.statistics === "function") {
            result[name] = await module.statistics();
        } else {
            result[name] = null;
        }
    }

    result.engine = {
        running: this.running,
        startedAt: this.startedAt,
        ...this.stats
    };

    return result;
}

}

ValidatorEngine.VERSION = "4.2.0";

module.exports = ValidatorEngine;
