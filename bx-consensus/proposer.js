
"use strict";

/*
=====================================================
BXS NETWORK
BLOCK PROPOSER ENGINE
Version: 4.2.0
=====================================================

Responsibilities:
- Validator eligibility
- Deterministic proposer ranking
- BigInt stake handling
- Performance weighting
- Missed block penalties
- Successful block rewards
- Validator statistics
- Bounded proposer history

Security notes:
- Stake ownership must be verified externally.
- Validator snapshots must be identical across nodes.
- Epoch, round, seed and proposer configuration must
  be identical across nodes.
- Local selection history does not affect selection.
- Floating-point score calculation is retained for
  compatibility; it is not a consensus-grade fixed-point
  specification.
=====================================================
*/

const crypto = require("crypto");

const VERSION = "4.2.1";
const HASH_DOMAIN = "BXS-PROPOSER-V4";

const DEFAULT_CONFIG = Object.freeze({
    minimumStake: "10000",

    uptimeWeight: 0.30,
    stakeWeight: 0.40,
    reputationWeight: 0.20,

    // Legacy configuration name.
    // This is a constant baseline contribution,
    // not history-based proposer rotation.
    rotationWeight: 0.10,

    historyLimit: 100
});

class BXProposerEngine {

    constructor(config = {}) {

        this.config = {
            ...DEFAULT_CONFIG
        };

        this.lastProposers = [];

        this.configure(config);
    }

    get VERSION() {
        return VERSION;
    }

    /* =====================================================
       BASIC VALIDATION
    ===================================================== */

    isPlainObject(value) {

        if (
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            return false;
        }

        const prototype = Object.getPrototypeOf(value);

        return (
            prototype === Object.prototype ||
            prototype === null
        );
    }

    normalizeId(value) {

        if (
            typeof value !== "string" &&
            typeof value !== "number" &&
            typeof value !== "bigint"
        ) {
            return null;
        }

        const id = String(value).trim();

        if (!id || id.length > 256) {
            return null;
        }

        return id;
    }

    /* =====================================================
       INTEGER UTILITIES
    ===================================================== */

    toBigInt(value) {

        if (typeof value === "bigint") {
            return value;
        }

        if (
            typeof value === "number" &&
            Number.isSafeInteger(value)
        ) {
            return BigInt(value);
        }

        if (
            typeof value === "string" &&
            /^\d+$/.test(value.trim())
        ) {
            try {
                return BigInt(value.trim());
            } catch (_) {
                return null;
            }
        }

        return null;
    }

    toCounter(value, name) {

        if (value === undefined || value === null) {
            return 0;
        }

        const number = this.toBigInt(value);

        if (
            number === null ||
            number < 0n ||
            number > BigInt(Number.MAX_SAFE_INTEGER)
        ) {
            throw new RangeError(
                `Invalid ${name} counter`
            );
        }

        return Number(number);
    }

    validateRound(epoch, round) {

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0
        ) {
            throw new RangeError(
                "Epoch must be a non-negative safe integer"
            );
        }

        if (
            !Number.isSafeInteger(round) ||
            round < 0
        ) {
            throw new RangeError(
                "Round must be a non-negative safe integer"
            );
        }

        return true;
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    configure(config = {}) {

        if (!this.isPlainObject(config)) {
            throw new TypeError(
                "Proposer configuration must be a plain object"
            );
        }

        const next = {
            ...this.config,
            ...config
        };

        const minimumStake = this.toBigInt(
            next.minimumStake
        );

        if (
            minimumStake === null ||
            minimumStake < 0n
        ) {
            throw new RangeError(
                "minimumStake must be a non-negative integer"
            );
        }

        next.minimumStake = minimumStake.toString();

        const weightNames = [
            "uptimeWeight",
            "stakeWeight",
            "reputationWeight",
            "rotationWeight"
        ];

        for (const name of weightNames) {

            const weight = next[name];

            if (
                typeof weight !== "number" ||
                !Number.isFinite(weight) ||
                weight < 0 ||
                weight > 1
            ) {
                throw new RangeError(
                    `${name} must be a finite number between 0 and 1`
                );
            }
        }

        if (
            weightNames.every(name => next[name] === 0)
        ) {
            throw new RangeError(
                "At least one proposer weight must be positive"
            );
        }

        if (
            !Number.isSafeInteger(next.historyLimit) ||
            next.historyLimit < 1 ||
            next.historyLimit > 100000
        ) {
            throw new RangeError(
                "historyLimit must be between 1 and 100000"
            );
        }

        // Apply configuration only after all validation succeeds.
        this.config = next;

        while (
            this.lastProposers.length >
            this.config.historyLimit
        ) {
            this.lastProposers.shift();
        }

        return this.getConfig();
    }

    getConfig() {

        return {
            ...this.config
        };
    }

    validateConfig() {

        this.configure({});

        return true;
    }

    /* =====================================================
       VALIDATOR DATA
    ===================================================== */

    validateValidator(validator) {

        if (!this.isPlainObject(validator)) {
            return false;
        }

        const id = this.normalizeId(validator.id);

        if (id === null) {
            return false;
        }

        if (typeof validator.active !== "boolean") {
            return false;
        }

        const stake = this.toBigInt(validator.stake);

        if (
            stake === null ||
            stake < 0n
        ) {
            return false;
        }

        if (
            validator.slashed !== undefined &&
            typeof validator.slashed !== "boolean"
        ) {
            return false;
        }

        return true;
    }

    /* =====================================================
       ELIGIBLE VALIDATORS
    ===================================================== */

    getEligibleValidators(validators = []) {

        if (!Array.isArray(validators)) {
            throw new TypeError(
                "Validators must be an array"
            );
        }

        const seen = new Set();
        const eligible = [];

        const minimum = BigInt(
            this.config.minimumStake
        );

        for (const validator of validators) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = this.normalizeId(validator.id);

            if (seen.has(id)) {
                throw new Error(
                    `Duplicate validator ID: ${id}`
                );
            }

            seen.add(id);

            if (
                validator.active !== true ||
                validator.slashed === true
            ) {
                continue;
            }

            const stake = this.toBigInt(
                validator.stake
            );

            if (stake < minimum) {
                continue;
            }

            eligible.push({
                ...validator,
                id,
                stakeRaw: stake.toString()
            });
        }

        return eligible;
    }

    /* =====================================================
       NORMALIZE METRICS
    ===================================================== */

    normalizeMetric(value, fallback = 0) {

        if (
            value === undefined ||
            value === null
        ) {
            return fallback;
        }

        let number;

        if (typeof value === "number") {
            number = value;
        } else if (
            typeof value === "string" &&
            value.trim() !== "" &&
            /^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())
        ) {
            number = Number(value.trim());
        } else {
            return fallback;
        }

        if (!Number.isFinite(number)) {
            return fallback;
        }

        return Math.max(
            0,
            Math.min(100, number)
        );
    }

    /* =====================================================
       VALIDATOR WEIGHT
    ===================================================== */

    calculateWeight(validator, maxStake) {

        if (!this.validateValidator(validator)) {
            return 0;
        }

        const stake = this.toBigInt(
            validator.stake
        );

        const maximum = this.toBigInt(
            maxStake
        );

        if (
            stake === null ||
            maximum === null ||
            stake <= 0n ||
            maximum <= 0n
        ) {
            return 0;
        }

        /*
         * Bounded stake ratio.
         * Large token amounts are never converted directly
         * to JavaScript Number.
         */

        const precision = 1000000000000n;

        const ratioInteger =
            (stake * precision) / maximum;

        const stakeRatio =
            Number(ratioInteger) / Number(precision);

        const uptimeScore =
            this.normalizeMetric(validator.uptime) / 100;

        const reputationScore =
            this.normalizeMetric(validator.reputation) / 100;

        const weight =
            stakeRatio * this.config.stakeWeight +
            uptimeScore * this.config.uptimeWeight +
            reputationScore * this.config.reputationWeight +
            this.config.rotationWeight;

        return Number.isFinite(weight) && weight > 0
            ? weight
            : 0;
    }

    /* =====================================================
       DETERMINISTIC HASH
    ===================================================== */

    hashValue(value) {

        return crypto
            .createHash("sha256")
            .update(String(value), "utf8")
            .digest("hex");
    }

    /* =====================================================
       DETERMINISTIC RANDOM VALUE
    ===================================================== */

    deterministicValue(
        epoch,
        round,
        validatorId,
        seed = ""
    ) {

        this.validateRound(epoch, round);

        const id = this.normalizeId(validatorId);

        if (id === null) {
            throw new TypeError(
                "A valid validator ID is required"
            );
        }

        if (
            typeof seed !== "string" ||
            seed.length > 4096
        ) {
            throw new TypeError(
                "Seed must be a string no longer than 4096 characters"
            );
        }

        /*
         * JSON encoding avoids ambiguity caused by
         * delimiter characters inside IDs or seeds.
         */

        const payload = JSON.stringify([
            HASH_DOMAIN,
            epoch,
            round,
            id,
            seed
        ]);

        const hash = this.hashValue(payload);

        // Extract exactly 52 bits.
        const integer = BigInt(
            `0x${hash.slice(0, 13)}`
        );

        const maximum = (1n << 52n) - 1n;

        return (
            Number(integer) + 1
        ) / (
            Number(maximum) + 1
        );
    }

    /* =====================================================
       PROPOSER SCORE
    ===================================================== */

    calculateScore(
        validator,
        round = 0,
        options = {}
    ) {

        if (!this.validateValidator(validator)) {
            return Infinity;
        }

        if (!this.isPlainObject(options)) {
            throw new TypeError(
                "Selection options must be a plain object"
            );
        }

        const epoch = options.epoch ?? 1;
        const seed = options.seed ?? "";

        this.validateRound(epoch, round);

        const maxStake = this.toBigInt(
            options.maxStake ?? validator.stake
        );

        if (
            maxStake === null ||
            maxStake <= 0n
        ) {
            return Infinity;
        }

        const weight = this.calculateWeight(
            validator,
            maxStake
        );

        if (weight <= 0) {
            return Infinity;
        }

        const randomValue = this.deterministicValue(
            epoch,
            round,
            validator.id,
            seed
        );

        /*
         * Weighted deterministic exponential-race score.
         * Lower score means higher selection priority.
         */

        const score = -Math.log(randomValue) / weight;

        return Number.isFinite(score)
            ? score
            : Infinity;
    }

    /* =====================================================
       RANK VALIDATORS
    ===================================================== */

    rankValidators(
        validators = [],
        round = 0,
        options = {}
    ) {

        if (!this.isPlainObject(options)) {
            throw new TypeError(
                "Selection options must be a plain object"
            );
        }

        const epoch = options.epoch ?? 1;
        const seed = options.seed ?? "";

        this.validateRound(epoch, round);

        if (
            typeof seed !== "string" ||
            seed.length > 4096
        ) {
            throw new TypeError(
                "Seed must be a string no longer than 4096 characters"
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            return [];
        }

        const maxStake = eligible.reduce(
            (maximum, validator) => {

                const stake = this.toBigInt(
                    validator.stake
                );

                return stake > maximum
                    ? stake
                    : maximum;

            },
            0n
        );

        const ranked = eligible.map(validator => {

            const proposerScore = this.calculateScore(
                validator,
                round,
                {
                    epoch,
                    seed,
                    maxStake
                }
            );

            return {
                ...validator,
                proposerScore
            };

        });

        ranked.sort((a, b) => {

            if (a.proposerScore < b.proposerScore) {
                return -1;
            }

            if (a.proposerScore > b.proposerScore) {
                return 1;
            }

            return a.id.localeCompare(b.id);
        });

        return ranked;
    }

    /* =====================================================
       SELECT PROPOSER
    ===================================================== */

    async select(
        validators = [],
        round = 0,
        options = {}
    ) {

        const ranked = this.rankValidators(
            validators,
            round,
            options
        );

        if (!ranked.length) {
            throw new Error(
                "No eligible validators"
            );
        }

        const selected = ranked[0];

        this.recordSelection(selected.id);

        return {
            ...selected
        };
    }

    /* =====================================================
       RECORD SELECTION
    ===================================================== */

    recordSelection(id) {

        const normalizedId = this.normalizeId(id);

        if (normalizedId === null) {
            throw new TypeError(
                "A valid validator ID is required"
            );
        }

        this.lastProposers.push(normalizedId);

        while (
            this.lastProposers.length >
            this.config.historyLimit
        ) {
            this.lastProposers.shift();
        }

        return true;
    }

    /* =====================================================
       ROTATION HISTORY
    ===================================================== */

    getSelectionHistory() {

        return [
            ...this.lastProposers
        ];
    }

    clearSelectionHistory() {

        this.lastProposers = [];

        return true;
    }

    /* =====================================================
       FALLBACK
    ===================================================== */

    fallback(
        validators = [],
        round = 0,
        options = {}
    ) {

        try {

            const ranked = this.rankValidators(
                validators,
                round,
                options
            );

            return ranked.length
                ? { ...ranked[0] }
                : null;

        } catch (_) {
            return null;
        }
    }

    /* =====================================================
       MISSED BLOCKS
    ===================================================== */

    penalizeMissedBlock(
        validator,
        penalty = 5
    ) {

        if (!this.isPlainObject(validator)) {
            throw new TypeError(
                "A valid validator object is required"
            );
        }

        if (
            typeof penalty !== "number" ||
            !Number.isFinite(penalty) ||
            penalty < 0 ||
            penalty > 100
        ) {
            throw new RangeError(
                "Penalty must be between 0 and 100"
            );
        }

        const missed = this.toCounter(
            validator.missedBlocks,
            "missedBlocks"
        );

        if (missed === Number.MAX_SAFE_INTEGER) {
            throw new RangeError(
                "missedBlocks counter limit reached"
            );
        }

        const reputation = this.normalizeMetric(
            validator.reputation
        );

        // Calculate first, then mutate.
        const nextReputation = Math.max(
            0,
            reputation - penalty
        );

        validator.missedBlocks = missed + 1;
        validator.reputation = nextReputation;

        return validator;
    }

    /* =====================================================
       SUCCESSFUL BLOCK
    ===================================================== */

    rewardBlock(
        validator,
        reward = 1
    ) {

        if (!this.isPlainObject(validator)) {
            throw new TypeError(
                "A valid validator object is required"
            );
        }

        if (
            typeof reward !== "number" ||
            !Number.isFinite(reward) ||
            reward < 0 ||
            reward > 100
        ) {
            throw new RangeError(
                "Reward must be between 0 and 100"
            );
        }

        const produced = this.toCounter(
            validator.producedBlocks,
            "producedBlocks"
        );

        if (produced === Number.MAX_SAFE_INTEGER) {
            throw new RangeError(
                "producedBlocks counter limit reached"
            );
        }

        const reputation = this.normalizeMetric(
            validator.reputation
        );

        const nextReputation = Math.min(
            100,
            reputation + reward
        );

        validator.producedBlocks = produced + 1;
        validator.reputation = nextReputation;

        return validator;
    }

    /* =====================================================
       CURRENT LEADER
    ===================================================== */

    getLeader(
        validators = [],
        round = 0,
        options = {}
    ) {

        const ranked = this.rankValidators(
            validators,
            round,
            options
        );

        return ranked.length
            ? { ...ranked[0] }
            : null;
    }

    /* =====================================================
       TOP VALIDATORS
    ===================================================== */

    topValidators(
        validators = [],
        limit = 10,
        round = 0,
        options = {}
    ) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100000
        ) {
            throw new RangeError(
                "Limit must be between 1 and 100000"
            );
        }

        return this.rankValidators(
            validators,
            round,
            options
        )
            .slice(0, limit)
            .map(validator => ({
                ...validator
            }));
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health(validators = []) {

        if (!Array.isArray(validators)) {
            throw new TypeError(
                "Validators must be an array"
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        const active = validators.filter(
            validator =>
                validator &&
                validator.active === true
        ).length;

        return {
            version: VERSION,

            validators: validators.length,

            active,

            eligible: eligible.length,

            inactive: validators.length - active,

            selectionHistory: this.lastProposers.length,

            healthy: eligible.length > 0
        };
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics(validators = []) {

        if (!Array.isArray(validators)) {
            throw new TypeError(
                "Validators must be an array"
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        const totalStake = validators.reduce(
            (sum, validator) => {

                const stake = this.toBigInt(
                    validator?.stake
                );

                return stake === null
                    ? sum
                    : sum + stake;

            },
            0n
        );

        const activeValidators = validators.filter(
            validator =>
                validator &&
                validator.active === true
        ).length;

        return {
            version: VERSION,

            totalValidators: validators.length,

            activeValidators,

            eligibleValidators: eligible.length,

            totalStake: totalStake.toString(),

            selectionHistory: this.lastProposers.length
        };
    }

    /* =====================================================
       RESET
    ===================================================== */

    reset() {

        this.lastProposers = [];

        return true;
    }
}

/* =====================================================
   EXPORTS
===================================================== */

const proposer = new BXProposerEngine();

module.exports = proposer;
module.exports.BXProposerEngine = BXProposerEngine;
module.exports.VERSION = VERSION;
