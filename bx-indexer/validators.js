
"use strict";

/*
====================================================
BXS NETWORK
VALIDATOR INDEX ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Validator indexing
- Stake tracking
- Reward tracking
- Block production statistics
- Missed block tracking
- Jail management
- Validator ranking
- Persistence and cache

Note:
This module indexes validator information.
It does NOT verify consensus signatures,
execute slashing, or enforce consensus rules.
====================================================
*/

class ValidatorsIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.validators = new Map();

        this.ranking = [];

        this.locks = new Map();

        this.destroyed = false;

        this.metrics = {
            indexed: 0,
            active: 0,
            jailed: 0,
            totalStake: 0n,
            totalRewards: 0n,
            totalBlocks: 0
        };

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    assertActive() {

        if (this.destroyed) {
            throw new Error(
                "ValidatorsIndex has been destroyed"
            );
        }

    }

    validateAddress(address) {

        if (
            typeof address !== "string" ||
            !address.trim()
        ) {
            throw new TypeError(
                "Invalid validator address"
            );
        }

        return address.trim();

    }

    toAmount(value, field = "amount") {

        try {

            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error(
                    "Unsafe numeric value"
                );
            }

            if (
                typeof value !== "string" &&
                typeof value !== "number" &&
                typeof value !== "bigint"
            ) {
                throw new Error(
                    "Unsupported amount type"
                );
            }

            const input = String(value);

            if (!/^\d+$/.test(input)) {
                throw new Error(
                    "Amount must be a non-negative integer"
                );
            }

            return BigInt(input).toString();

        } catch (error) {

            throw new TypeError(
                `Invalid ${field}: ${error.message}`
            );

        }

    }

    validateCounter(value, field) {

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new TypeError(
                `Invalid ${field}`
            );
        }

        return value;

    }

    validatePercentage(value, field) {

        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 100
        ) {
            throw new RangeError(
                `${field} must be between 0 and 100`
            );
        }

        return value;

    }

    clone(value) {

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        if (
            value === null ||
            typeof value !== "object"
        ) {
            return value;
        }

        if (Array.isArray(value)) {
            return value.map(
                item => this.clone(item)
            );
        }

        const result = {};

        for (const [key, item] of Object.entries(value)) {
            result[key] = this.clone(item);
        }

        return result;

    }

    /*
    ==========================================
    CONCURRENCY
    ==========================================
    */

    async withLock(key, operation) {

        const previous =
            this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {

            this.assertActive();

            return await operation();

        } finally {

            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }

        }

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    createValidator(address) {

        address = this.validateAddress(address);

        const now = Date.now();

        return {

            address,

            name: null,

            status: "ACTIVE",

            stake: "0",

            selfStake: "0",

            delegatedStake: "0",

            votingPower: "0",

            commission: 0,

            rewards: "0",

            producedBlocks: 0,

            missedBlocks: 0,

            slashes: 0,

            uptime: 100,

            jailed: false,

            lastBlock: null,

            createdAt: now,

            updatedAt: now

        };

    }

    /*
    ==========================================
    NORMALIZATION
    ==========================================
    */

    normalizeValidator(validator) {

        if (
            !validator ||
            typeof validator !== "object"
        ) {
            throw new TypeError(
                "Invalid validator"
            );
        }

        const address = this.validateAddress(
            validator.address
        );

        const record = {

            ...this.createValidator(address),

            ...this.clone(validator),

            address

        };

        record.stake = this.toAmount(
            record.stake,
            "stake"
        );

        record.selfStake = this.toAmount(
            record.selfStake,
            "selfStake"
        );

        record.delegatedStake = this.toAmount(
            record.delegatedStake,
            "delegatedStake"
        );

        record.rewards = this.toAmount(
            record.rewards,
            "rewards"
        );

        // Keep voting power exact.
        record.votingPower = this.toAmount(
            record.votingPower,
            "votingPower"
        );

        record.producedBlocks =
            this.validateCounter(
                record.producedBlocks,
                "producedBlocks"
            );

        record.missedBlocks =
            this.validateCounter(
                record.missedBlocks,
                "missedBlocks"
            );

        record.slashes =
            this.validateCounter(
                record.slashes,
                "slashes"
            );

        record.commission =
            this.validatePercentage(
                record.commission,
                "commission"
            );

        record.uptime =
            this.validatePercentage(
                record.uptime,
                "uptime"
            );

        if (typeof record.jailed !== "boolean") {
            throw new TypeError(
                "Validator jailed must be boolean"
            );
        }

        if (
            typeof record.status !== "string" ||
            !record.status.trim()
        ) {
            throw new TypeError(
                "Invalid validator status"
            );
        }

        if (
            record.name !== null &&
            typeof record.name !== "string"
        ) {
            throw new TypeError(
                "Invalid validator name"
            );
        }

        if (
            record.lastBlock !== null &&
            (
                !Number.isSafeInteger(record.lastBlock) ||
                record.lastBlock < 0
            )
        ) {
            throw new TypeError(
                "Invalid lastBlock"
            );
        }

        if (
            !Number.isSafeInteger(record.createdAt) ||
            record.createdAt < 0
        ) {
            throw new TypeError(
                "Invalid createdAt"
            );
        }

        if (
            !Number.isSafeInteger(record.updatedAt) ||
            record.updatedAt < 0
        ) {
            throw new TypeError(
                "Invalid updatedAt"
            );
        }

        return record;

    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    async index(address, block = null) {

        this.assertActive();

        address = this.validateAddress(address);

        return this.withLock(
            address,
            async () => {

                let validator =
                    this.validators.get(address);

                const isNew = !validator;

                if (!validator) {

                    validator =
                        this.createValidator(address);

                } else {

                    validator =
                        this.clone(validator);

                }

                if (block !== null) {
                    this.applyBlock(
                        validator,
                        block
                    );
                }

                validator.updatedAt = Date.now();

                validator = this.normalizeValidator(
                    validator
                );

                await this.persist(validator);

                this.validators.set(
                    address,
                    validator
                );

                if (isNew) {
                    this.metrics.indexed++;
                }

                this.recalculate();

                return this.clone(validator);

            }
        );

    }

    /*
    ==========================================
    APPLY BLOCK
    ==========================================
    */

    applyBlock(validator, block) {

        if (
            !block ||
            typeof block !== "object"
        ) {
            throw new TypeError(
                "Invalid block"
            );
        }

        if (
            !Number.isSafeInteger(block.height) ||
            block.height < 0
        ) {
            throw new TypeError(
                "Invalid block height"
            );
        }

        if (
            validator.lastBlock !== null &&
            block.height <= validator.lastBlock
        ) {
            throw new Error(
                "Block height must be greater than lastBlock"
            );
        }

        if (
            validator.producedBlocks >=
            Number.MAX_SAFE_INTEGER
        ) {
            throw new RangeError(
                "Produced block counter overflow"
            );
        }

        validator.producedBlocks++;

        validator.lastBlock = block.height;

        validator.updatedAt = Date.now();

        this.updateUptime(validator);

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    updateUptime(validator) {

        const total =
            validator.producedBlocks +
            validator.missedBlocks;

        validator.uptime = total === 0
            ? 100
            : Number(
                (
                    validator.producedBlocks *
                    100 /
                    total
                ).toFixed(2)
            );

    }

    /*
    ==========================================
    STAKE
    ==========================================
    */

    updateStake(address, amount) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        const stake = this.toAmount(
            amount,
            "stake"
        );

        validator.stake = stake;

        // Avoid Number conversion for large token values.
        validator.votingPower = stake;

        validator.updatedAt = Date.now();

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    addReward(address, reward) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        const amount = BigInt(
            this.toAmount(reward, "reward")
        );

        validator.rewards = (
            BigInt(validator.rewards) + amount
        ).toString();

        validator.updatedAt = Date.now();

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    MISSED BLOCK
    ==========================================
    */

    missedBlock(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        if (
            validator.missedBlocks >=
            Number.MAX_SAFE_INTEGER
        ) {
            throw new RangeError(
                "Missed block counter overflow"
            );
        }

        validator.missedBlocks++;

        validator.updatedAt = Date.now();

        this.updateUptime(validator);

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    slash(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        if (
            validator.slashes >=
            Number.MAX_SAFE_INTEGER
        ) {
            throw new RangeError(
                "Slash counter overflow"
            );
        }

        validator.slashes++;

        validator.updatedAt = Date.now();

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    JAIL
    ==========================================
    */

    jail(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        if (validator.jailed) {
            return true;
        }

        validator.jailed = true;
        validator.status = "JAILED";
        validator.updatedAt = Date.now();

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    UNJAIL
    ==========================================
    */

    unjail(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const validator =
            this.validators.get(address);

        if (!validator) {
            return false;
        }

        if (!validator.jailed) {
            return true;
        }

        validator.jailed = false;
        validator.status = "ACTIVE";
        validator.updatedAt = Date.now();

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(address) {

        this.assertActive();

        if (typeof address !== "string") {
            return null;
        }

        const validator =
            this.validators.get(address);

        return validator
            ? this.clone(validator)
            : null;

    }

    exists(address) {

        this.assertActive();

        return this.validators.has(address);

    }

    /*
    ==========================================
    RANKING
    ==========================================
    */

    async updateRanking() {

        this.assertActive();

        this.ranking = Array.from(
            this.validators.values()
        )
        .sort((a, b) => {

            const stakeA = BigInt(a.stake);
            const stakeB = BigInt(b.stake);

            if (stakeA > stakeB) {
                return -1;
            }

            if (stakeA < stakeB) {
                return 1;
            }

            return a.address.localeCompare(
                b.address
            );

        });

        return this.topValidators(
            this.ranking.length
        );

    }

    topValidators(limit = 100) {

        this.assertActive();

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                "Invalid ranking limit"
            );
        }

        return this.clone(
            this.ranking.slice(0, limit)
        );

    }

    activeValidators() {

        this.assertActive();

        return this.clone(
            Array.from(this.validators.values())
                .filter(
                    validator =>
                        !validator.jailed &&
                        validator.status === "ACTIVE"
                )
        );

    }

    /*
    ==========================================
    PERSISTENCE
    ==========================================
    */

    async persist(validator) {

        if (!this.storage) {
            return false;
        }

        if (
            typeof this.storage.set !== "function"
        ) {
            throw new TypeError(
                "Storage adapter must implement set()"
            );
        }

        await this.storage.set(
            `validator:${validator.address}`,
            this.clone(validator)
        );

        return true;

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        this.assertActive();

        if (!this.cache) {
            return false;
        }

        if (
            typeof this.cache.set !== "function"
        ) {
            throw new TypeError(
                "Cache adapter must implement set()"
            );
        }

        await this.updateRanking();

        await this.cache.set(
            "validators.top",
            this.topValidators()
        );

        await this.cache.set(
            "validators.active",
            this.activeValidators()
        );

        await this.cache.set(
            "validators.statistics",
            this.statistics()
        );

        return true;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        this.assertActive();

        if (typeof keyword !== "string") {
            throw new TypeError(
                "Search keyword must be a string"
            );
        }

        const term = keyword
            .trim()
            .toLowerCase();

        if (!term) {
            return [];
        }

        return this.clone(
            Array.from(this.validators.values())
                .filter(validator => {

                    return (
                        validator.address
                            .toLowerCase()
                            .includes(term)
                    ) || (
                        validator.name &&
                        validator.name
                            .toLowerCase()
                            .includes(term)
                    );

                })
        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const removed =
            this.validators.delete(address);

        if (!removed) {
            return false;
        }

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    recalculate() {

        let totalStake = 0n;
        let totalRewards = 0n;
        let totalBlocks = 0;

        let active = 0;
        let jailed = 0;

        for (const validator of this.validators.values()) {

            totalStake += BigInt(validator.stake);

            totalRewards += BigInt(validator.rewards);

            totalBlocks += validator.producedBlocks;

            if (validator.jailed) {
                jailed++;
            }

            if (
                !validator.jailed &&
                validator.status === "ACTIVE"
            ) {
                active++;
            }

        }

        this.metrics = {

            indexed: this.validators.size,

            active,

            jailed,

            totalStake,

            totalRewards,

            totalBlocks

        };

        this.ranking = Array.from(
            this.validators.values()
        )
        .sort((a, b) => {

            const stakeA = BigInt(a.stake);
            const stakeB = BigInt(b.stake);

            if (stakeA > stakeB) return -1;
            if (stakeA < stakeB) return 1;

            return a.address.localeCompare(
                b.address
            );

        });

        return this.metrics;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this.assertActive();

        this.recalculate();

        return {

            validators:
                this.validators.size,

            active:
                this.metrics.active,

            jailed:
                this.metrics.jailed,

            totalStake:
                this.metrics.totalStake.toString(),

            totalRewards:
                this.metrics.totalRewards.toString(),

            producedBlocks:
                this.metrics.totalBlocks

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        this.assertActive();

        this.recalculate();

        return {

            online: true,

            validators:
                this.validators.size,

            active:
                this.metrics.active,

            jailed:
                this.metrics.jailed,

            timestamp: Date.now()

        };

    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {

        if (this.destroyed) {
            return false;
        }

        while (this.locks.size > 0) {

            await Promise.all(
                Array.from(this.locks.values())
            );

        }

        this.validators.clear();
        this.ranking = [];
        this.locks.clear();

        this.recalculate();

        this.destroyed = true;

        return true;

    }

}

module.exports = ValidatorsIndex;
