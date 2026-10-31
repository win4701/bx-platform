
"use strict";

/*
=====================================================
BXS NETWORK
BLOCK PROPOSER ENGINE
Version: 4.2.0
=====================================================

Responsibilities:
- Validator eligibility
- Deterministic proposer selection
- BigInt stake handling
- Performance weighting
- Missed block penalties
- Successful block rewards
- Validator statistics
- Bounded proposer history

IMPORTANT:
- Stake ownership must be verified externally.
- All nodes must use identical validator snapshots,
  epoch, round, seed and proposer configuration.
- Local history is informational only and does not
  influence deterministic selection.
=====================================================
*/

const crypto = require("crypto");

const VERSION = "4.2.0";

class BXProposerEngine {

    constructor(config = {}) {

        this.config = {
            minimumStake: config.minimumStake ?? "10000",

            uptimeWeight: config.uptimeWeight ?? 0.30,
            stakeWeight: config.stakeWeight ?? 0.40,
            reputationWeight: config.reputationWeight ?? 0.20,
            rotationWeight: config.rotationWeight ?? 0.10,

            historyLimit: config.historyLimit ?? 100
        };

        this.lastProposers = [];

        this.validateConfig();
    }

    get VERSION() {
        return VERSION;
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
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const minimumStake = this.toBigInt(
            this.config.minimumStake
        );

        if (minimumStake === null || minimumStake < 0n) {
            throw new RangeError(
                "minimumStake must be a non-negative integer"
            );
        }

        this.config.minimumStake = minimumStake.toString();

        const weights = [
            this.config.uptimeWeight,
            this.config.stakeWeight,
            this.config.reputationWeight,
            this.config.rotationWeight
        ];

        for (const weight of weights) {

            if (
                typeof weight !== "number" ||
                !Number.isFinite(weight) ||
                weight < 0 ||
                weight > 1
            ) {
                throw new RangeError(
                    "Proposer weights must be between 0 and 1"
                );
            }
        }

        if (weights.every(weight => weight === 0)) {
            throw new RangeError(
                "At least one proposer weight must be positive"
            );
        }

        if (
            !Number.isSafeInteger(this.config.historyLimit) ||
            this.config.historyLimit < 1 ||
            this.config.historyLimit > 100000
        ) {
            throw new RangeError(
                "historyLimit must be between 1 and 100000"
            );
        }

        return true;
    }

    /* =====================================================
       VALIDATOR DATA
    ===================================================== */

    validateValidator(validator) {

        if (
            !validator ||
            typeof validator !== "object" ||
            Array.isArray(validator)
        ) {
            return false;
        }

        if (
            validator.id === undefined ||
            validator.id === null ||
            String(validator.id).trim() === ""
        ) {
            return false;
        }

        if (typeof validator.active !== "boolean") {
            return false;
        }

        const stake = this.toBigInt(validator.stake);

        if (stake === null || stake < 0n) {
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

        for (const validator of validators) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = String(validator.id);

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

            const stake = this.toBigInt(validator.stake);
            const minimum = BigInt(this.config.minimumStake);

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
            value === null ||
            value === ""
        ) {
            return fallback;
        }

        const number = Number(value);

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

        const stake = this.toBigInt(validator.stake);
        const maximum = this.toBigInt(maxStake);

        if (
            stake === null ||
            maximum === null ||
            stake <= 0n ||
            maximum <= 0n
        ) {
            return 0;
        }

        /*
         * Calculate a bounded stake ratio without
         * converting large token amounts directly
         * to JavaScript Number.
         */

        const precision = 1000000000000n;

        const stakeRatio = Number(
            (stake * precision) / maximum
        ) / Number(precision);

        const uptimeScore =
            this.normalizeMetric(validator.uptime) / 100;

        const reputationScore =
            this.normalizeMetric(validator.reputation) / 100;

        return (
            stakeRatio * this.config.stakeWeight +
            uptimeScore * this.config.uptimeWeight +
            reputationScore * this.config.reputationWeight +
            this.config.rotationWeight
        );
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

        if (typeof seed !== "string") {
            throw new TypeError(
                "Seed must be a string"
            );
        }

        const payload = [
            "BXS-PROPOSER-V4",
            String(epoch),
            String(round),
            String(validatorId),
            seed
        ].join(":");

        const hash = this.hashValue(payload);

        /*
         * Extract exactly 52 bits.
         * The result is always in (0, 1].
         */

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

        const epoch = options.epoch ?? 1;
        const seed = options.seed ?? "";

        this.validateRound(epoch, round);

        const maxStake = this.toBigInt(
            options.maxStake ?? validator.stake
        );

        if (maxStake === null || maxStake <= 0n) {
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
         * Weighted deterministic lottery.
         * Lower scores have higher selection priority.
         */

        return -Math.log(randomValue) / weight;
    }

    /* =====================================================
       RANK VALIDATORS
    ===================================================== */

    rankValidators(
        validators = [],
        round = 0,
        options = {}
    ) {

        const epoch = options.epoch ?? 1;

        this.validateRound(epoch, round);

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

        return eligible.map(validator => ({
            ...validator,

            proposerScore: this.calculateScore(
                validator,
                round,
                {
                    epoch,
                    seed: options.seed ?? "",
                    maxStake
                }
            )

        })).sort((a, b) => {

            if (a.proposerScore !== b.proposerScore) {
                return a.proposerScore - b.proposerScore;
            }

            return a.id.localeCompare(b.id);
        });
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

        return { ...selected };
    }

    /* =====================================================
       RECORD SELECTION
    ===================================================== */

    recordSelection(id) {

        if (
            id === undefined ||
            id === null ||
            String(id).trim() === ""
        ) {
            throw new TypeError(
                "Validator ID is required"
            );
        }

        this.lastProposers.push(String(id));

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
        return [...this.lastProposers];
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

        if (
            !validator ||
            typeof validator !== "object" ||
            Array.isArray(validator)
        ) {
            throw new TypeError(
                "A valid validator object is required"
            );
        }

        if (
            !Number.isFinite(penalty) ||
            penalty < 0 ||
            penalty > 100
        ) {
            throw new RangeError(
                "Penalty must be between 0 and 100"
            );
        }

        const missed = Number(
            validator.missedBlocks ?? 0
        );

        if (
            !Number.isSafeInteger(missed) ||
            missed < 0 ||
            missed === Number.MAX_SAFE_INTEGER
        ) {
            throw new RangeError(
                "Invalid missedBlocks counter"
            );
        }

        validator.missedBlocks = missed + 1;

        validator.reputation = Math.max(
            0,
            this.normalizeMetric(validator.reputation) - penalty
        );

        return validator;
    }

    /* =====================================================
       SUCCESSFUL BLOCK
    ===================================================== */

    rewardBlock(
        validator,
        reward = 1
    ) {

        if (
            !validator ||
            typeof validator !== "object" ||
            Array.isArray(validator)
        ) {
            throw new TypeError(
                "A valid validator object is required"
            );
        }

        if (
            !Number.isFinite(reward) ||
            reward < 0 ||
            reward > 100
        ) {
            throw new RangeError(
                "Reward must be between 0 and 100"
            );
        }

        const produced = Number(
            validator.producedBlocks ?? 0
        );

        if (
            !Number.isSafeInteger(produced) ||
            produced < 0 ||
            produced === Number.MAX_SAFE_INTEGER
        ) {
            throw new RangeError(
                "Invalid producedBlocks counter"
            );
        }

        validator.producedBlocks = produced + 1;

        validator.reputation = Math.min(
            100,
            this.normalizeMetric(validator.reputation) + reward
        );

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
            limit < 1
        ) {
            throw new RangeError(
                "Limit must be a positive safe integer"
            );
        }

        return this.rankValidators(
            validators,
            round,
            options
        )
            .slice(0, limit)
            .map(validator => ({ ...validator }));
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

        return {
            version: VERSION,

            totalValidators: validators.length,

            activeValidators: validators.filter(
                validator =>
                    validator &&
                    validator.active === true
            ).length,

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

/*
=====================================================
EXPORT
=====================================================
*/

const proposer = new BXProposerEngine();

module.exports = proposer;
module.exports.BXProposerEngine = BXProposerEngine;
