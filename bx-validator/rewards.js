"use strict";

/**

* BXS NETWORK
* REWARDS ENGINE
* Version: 4.2.0
* 
* Responsibilities:
* - Block reward calculation
* - Validator reward distribution
* - Delegator reward distribution
* - Treasury reward distribution
* - Epoch reward distribution
* - Reward history and statistics
    */

const EventEmitter = require("events");

class RewardsEngine extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Rewards options must be an object");
    }

    this.validators = options.validators || null;
    this.staking = options.staking || null;
    this.treasury = options.treasury || null;
    this.accounts = options.accounts || null;
    this.config = options.config || {};

    this.history = new Map();

    this.stats = {
        distributed: 0,
        validatorPayments: 0,
        delegatorPayments: 0,
        treasuryPayments: 0,
        epochDistributions: 0,
        failedDistributions: 0
    };

    this.validateDependencies();
    this.validateConfig();
}

/**
 * Return reward configuration.
 */
rewardConfig() {
    const defaults = {
        BLOCK_REWARD: "100000000000",
        VALIDATOR_SHARE: 85,
        DELEGATOR_SHARE: 10,
        TREASURY_SHARE: 5,
        MAX_HISTORY: 100000
    };

    return {
        ...defaults,
        ...(this.config?.REWARDS || {})
    };
}

/**
 * Validate required dependencies.
 */
validateDependencies() {
    if (
        !this.validators ||
        typeof this.validators.get !== "function"
    ) {
        throw new Error(
            "Validator storage with get() is required"
        );
    }

    if (
        !this.accounts ||
        typeof this.accounts.credit !== "function"
    ) {
        throw new Error(
            "Accounts module with credit() is required"
        );
    }

    if (
        !this.staking ||
        typeof this.staking.validatorDelegations !== "function"
    ) {
        throw new Error(
            "Staking module with validatorDelegations() is required"
        );
    }
}

/**
 * Validate reward configuration.
 */
validateConfig() {
    const config = this.rewardConfig();

    this.normalizeAmount(config.BLOCK_REWARD, "BLOCK_REWARD");

    const shares = [
        config.VALIDATOR_SHARE,
        config.DELEGATOR_SHARE,
        config.TREASURY_SHARE
    ];

    for (const share of shares) {
        if (
            typeof share !== "number" ||
            !Number.isSafeInteger(share) ||
            share < 0 ||
            share > 100
        ) {
            throw new RangeError(
                "Reward shares must be integers between 0 and 100"
            );
        }
    }

    const totalShare = shares.reduce(
        (total, share) => total + share,
        0
    );

    if (totalShare !== 100) {
        throw new Error(
            "Validator, delegator and treasury shares must total 100%"
        );
    }

    if (
        !Number.isSafeInteger(config.MAX_HISTORY) ||
        config.MAX_HISTORY < 1
    ) {
        throw new Error(
            "MAX_HISTORY must be a positive integer"
        );
    }

    if (
        config.TREASURY_SHARE > 0 &&
        (
            !this.treasury ||
            typeof this.treasury.credit !== "function"
        )
    ) {
        throw new Error(
            "Treasury credit() is required when TREASURY_SHARE is greater than zero"
        );
    }
}

/**
 * Normalize a non-negative integer amount.
 */
normalizeAmount(value, field = "Amount") {
    let amount;

    try {
        if (
            typeof value === "number" &&
            !Number.isSafeInteger(value)
        ) {
            throw new Error("Unsafe numeric amount");
        }

        if (
            typeof value !== "string" &&
            typeof value !== "number" &&
            typeof value !== "bigint"
        ) {
            throw new Error("Invalid amount type");
        }

        if (
            typeof value === "string" &&
            !/^\d+$/.test(value.trim())
        ) {
            throw new Error("Invalid integer string");
        }

        amount = BigInt(value);
    } catch {
        throw new TypeError(
            `${field} must be a valid non-negative integer`
        );
    }

    if (amount < 0n) {
        throw new RangeError(
            `${field} cannot be negative`
        );
    }

    return amount;
}

/**
 * Validate an account or validator address.
 */
validateAddress(address, field = "Address") {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError(
            `${field} must be a non-empty string`
        );
    }

    if (address.length > 256) {
        throw new Error(`${field} is too long`);
    }

    return address.trim();
}

/**
 * Validate a block object and its height.
 */
validateBlock(block) {
    if (
        !block ||
        typeof block !== "object" ||
        Array.isArray(block)
    ) {
        throw new TypeError("Block must be an object");
    }

    const height = block.height;

    if (
        !(
            typeof height === "string" &&
            /^\d+$/.test(height)
        ) &&
        !(
            typeof height === "number" &&
            Number.isSafeInteger(height) &&
            height >= 0
        ) &&
        !(
            typeof height === "bigint" &&
            height >= 0n
        )
    ) {
        throw new TypeError(
            "Block height must be a non-negative integer"
        );
    }

    return String(height);
}

/**
 * Calculate the configured block reward.
 */
calculateBlockReward() {
    return this.normalizeAmount(
        this.rewardConfig().BLOCK_REWARD,
        "BLOCK_REWARD"
    );
}

/**
 * Calculate reward shares using integer arithmetic.
 */
calculateShares(reward) {
    reward = this.normalizeAmount(reward);

    const config = this.rewardConfig();

    const validatorPart =
        reward * BigInt(config.VALIDATOR_SHARE) / 100n;

    const delegatorPart =
        reward * BigInt(config.DELEGATOR_SHARE) / 100n;

    const treasuryPart =
        reward * BigInt(config.TREASURY_SHARE) / 100n;

    return {
        validatorPart,
        delegatorPart,
        treasuryPart
    };
}

/**
 * Distribute a block reward.
 */
async distribute(validatorAddress, block) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    const height = this.validateBlock(block);
    const key = `BLOCK:${height}`;

    if (this.history.has(key)) {
        throw new Error(
            `Rewards for block ${height} have already been distributed`
        );
    }

    const validator = this.validators.get(validatorAddress);

    if (!validator) {
        throw new Error("Validator not found");
    }

    if (
        validator.jailed === true ||
        validator.status === "JAILED"
    ) {
        throw new Error(
            "Jailed validators cannot receive block rewards"
        );
    }

    const reward = this.calculateBlockReward();

    const shares = this.calculateShares(reward);

    try {
        await this.rewardValidator(
            validatorAddress,
            shares.validatorPart
        );

        await this.rewardDelegators(
            validatorAddress,
            shares.delegatorPart
        );

        await this.rewardTreasury(
            shares.treasuryPart
        );

        const entry = {
            id: key,
            type: "BLOCK",
            validator: validatorAddress,
            blockHeight: height,
            reward: reward.toString(),
            validatorReward: shares.validatorPart.toString(),
            delegatorReward: shares.delegatorPart.toString(),
            treasuryReward: shares.treasuryPart.toString(),
            timestamp: Date.now()
        };

        this.record(entry);

        this.stats.distributed++;

        this.emit(
            "reward.distributed",
            { ...entry }
        );

        return { ...entry };
    } catch (error) {
        this.stats.failedDistributions++;

        this.emit("reward.failed", {
            validator: validatorAddress,
            blockHeight: height,
            error: error.message,
            timestamp: Date.now()
        });

        throw error;
    }
}

/**
 * Credit a validator reward.
 */
async rewardValidator(address, amount) {
    address = this.validateAddress(address);

    amount = this.normalizeAmount(amount);

    if (amount === 0n) {
        return false;
    }

    const validator = this.validators.get(address);

    if (!validator) {
        throw new Error("Validator not found");
    }

    await this.accounts.credit(
        address,
        amount.toString()
    );

    this.stats.validatorPayments++;

    this.emit("reward.validator", {
        validator: address,
        amount: amount.toString(),
        timestamp: Date.now()
    });

    return true;
}

/**
 * Distribute rewards among delegators proportionally.
 */
async rewardDelegators(validatorAddress, amount) {
    validatorAddress = this.validateAddress(
        validatorAddress,
        "Validator address"
    );

    amount = this.normalizeAmount(amount);

    if (amount === 0n) {
        return false;
    }

    const delegations = await this.staking.validatorDelegations(
        validatorAddress
    );

    if (!Array.isArray(delegations)) {
        throw new Error(
            "Staking returned an invalid delegation list"
        );
    }

    if (delegations.length === 0) {
        // No delegators: redirect their share to the treasury.
        await this.rewardTreasury(amount);
        return false;
    }

    const validDelegations = [];
    let totalStake = 0n;

    for (const delegation of delegations) {
        if (!delegation || typeof delegation !== "object") {
            throw new Error("Invalid delegation record");
        }

        const delegator = this.validateAddress(
            delegation.delegator,
            "Delegator address"
        );

        const stake = this.normalizeAmount(
            delegation.amount,
            "Delegation amount"
        );

        if (stake === 0n) {
            continue;
        }

        validDelegations.push({
            delegator,
            stake
        });

        totalStake += stake;
    }

    if (totalStake === 0n) {
        await this.rewardTreasury(amount);
        return false;
    }

    let distributed = 0n;

    for (let index = 0; index < validDelegations.length; index++) {
        const delegation = validDelegations[index];

        let share;

        if (index === validDelegations.length - 1) {
            // Assign rounding remainder to the final delegator.
            share = amount - distributed;
        } else {
            share =
                delegation.stake * amount / totalStake;
        }

        if (share > 0n) {
            await this.accounts.credit(
                delegation.delegator,
                share.toString()
            );

            distributed += share;

            this.stats.delegatorPayments++;

            this.emit("reward.delegator", {
                validator: validatorAddress,
                delegator: delegation.delegator,
                amount: share.toString(),
                timestamp: Date.now()
            });
        }
    }

    return true;
}

/**
 * Credit treasury rewards.
 */
async rewardTreasury(amount) {
    amount = this.normalizeAmount(amount);

    if (amount === 0n) {
        return false;
    }

    if (
        !this.treasury ||
        typeof this.treasury.credit !== "function"
    ) {
        throw new Error("Treasury credit() is unavailable");
    }

    await this.treasury.credit(
        "TREASURY_REWARDS",
        amount.toString()
    );

    this.stats.treasuryPayments++;

    this.emit("reward.treasury", {
        amount: amount.toString(),
        timestamp: Date.now()
    });

    return true;
}

/**
 * Distribute epoch rewards to a list of validators.
 *
 * Each validator receives the full configured block reward,
 * matching the original V1 behavior.
 */
async distributeEpoch(validators) {
    if (!Array.isArray(validators)) {
        throw new TypeError(
            "Epoch validators must be an array"
        );
    }

    const results = [];

    for (const validator of validators) {
        if (!validator || typeof validator !== "object") {
            throw new TypeError(
                "Invalid validator in epoch list"
            );
        }

        const address = this.validateAddress(
            validator.address,
            "Validator address"
        );

        const result = await this.rewardValidator(
            address,
            this.calculateBlockReward()
        );

        results.push({
            validator: address,
            rewarded: result
        });
    }

    this.stats.epochDistributions++;

    this.emit("reward.epoch.distributed", {
        count: results.length,
        timestamp: Date.now()
    });

    return results;
}

/**
 * Record a reward history entry.
 */
record(reward) {
    if (
        !reward ||
        typeof reward !== "object" ||
        typeof reward.id !== "string"
    ) {
        throw new TypeError("Invalid reward history entry");
    }

    if (this.history.has(reward.id)) {
        throw new Error("Duplicate reward history entry");
    }

    const maxHistory = this.rewardConfig().MAX_HISTORY;

    if (this.history.size >= maxHistory) {
        const oldestKey = this.history.keys().next().value;
        this.history.delete(oldestKey);
    }

    const entry = structuredClone(reward);

    this.history.set(entry.id, entry);

    return structuredClone(entry);
}

/**
 * Get a reward by block height.
 */
rewardByHeight(height) {
    if (height === undefined || height === null) {
        throw new TypeError("Block height is required");
    }

    return this.history.get(`BLOCK:${String(height)}`) || null;
}

/**
 * Return complete reward history.
 */
rewardsHistory() {
    return Array.from(this.history.values()).map(
        reward => structuredClone(reward)
    );
}

/**
 * Calculate total rewards distributed.
 */
totalDistributed() {
    let total = 0n;

    for (const reward of this.history.values()) {
        total += BigInt(reward.reward);
    }

    return total.toString();
}

/**
 * Return reward statistics.
 */
statistics() {
    return {
        rewards: this.history.size,
        totalDistributed: this.totalDistributed(),
        ...this.stats
    };
}

/**
 * Return engine health.
 */
health() {
    return {
        online: true,
        distributed: this.totalDistributed(),
        rewards: this.history.size,
        failedDistributions: this.stats.failedDistributions,
        timestamp: Date.now()
    };
}

}

RewardsEngine.VERSION = "4.2.0";

module.exports = RewardsEngine;
