
"use strict";

const crypto = require("crypto");

/**
 * BXS NETWORK - BLOCK PROPOSER ENGINE
 * Version: 4.2.0
 *
 * Deterministic weighted proposer selection.
 *
 * IMPORTANT:
 * - Stake units must be supplied consistently by the caller.
 * - Stake is preserved as an integer string/BigInt.
 * - This engine does not verify stake ownership.
 * - Every consensus node must use identical inputs/configuration.
 */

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

    validateConfig() {
        const minimumStake = this.toBigInt(this.config.minimumStake);

        if (minimumStake === null || minimumStake < 0n) {
            throw new RangeError("minimumStake must be a non-negative integer");
        }

        this.config.minimumStake = minimumStake.toString();

        for (const field of [
            "uptimeWeight",
            "stakeWeight",
            "reputationWeight",
            "rotationWeight"
        ]) {
            const value = this.config[field];

            if (!Number.isFinite(value) || value < 0 || value > 1) {
                throw new RangeError(`Invalid proposer weight: ${field}`);
            }
        }

        const totalWeight =
            this.config.uptimeWeight +
            this.config.stakeWeight +
            this.config.reputationWeight +
            this.config.rotationWeight;

        if (totalWeight <= 0) {
            throw new RangeError("At least one proposer weight must be positive");
        }

        if (
            !Number.isSafeInteger(this.config.historyLimit) ||
            this.config.historyLimit < 1 ||
            this.config.historyLimit > 100000
        ) {
            throw new RangeError("historyLimit must be between 1 and 100000");
        }
    }

    toBigInt(value) {
        if (typeof value === "bigint") {
            return value;
        }

        if (typeof value === "number") {
            if (!Number.isSafeInteger(value)) return null;
            return BigInt(value);
        }

        if (typeof value === "string" && /^\d+$/.test(value.trim())) {
            try {
                return BigInt(value.trim());
            } catch (_) {
                return null;
            }
        }

        return null;
    }

    normalizeMetric(value, fallback = 0) {
        if (value === undefined || value === null || value === "") {
            return fallback;
        }

        const number = Number(value);

        if (!Number.isFinite(number)) return fallback;

        return Math.max(0, Math.min(100, number));
    }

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

        if (validator.active !== true || validator.slashed === true) {
            return false;
        }

        const stake = this.toBigInt(validator.stake);

        return stake !== null && stake >= 0n;
    }

    getEligibleValidators(validators = []) {
        if (!Array.isArray(validators)) {
            throw new TypeError("Validators must be an array");
        }

        const seen = new Set();
        const result = [];

        for (const validator of validators) {
            if (!this.validateValidator(validator)) continue;

            const id = String(validator.id);

            if (seen.has(id)) {
                throw new Error(`Duplicate validator ID: ${id}`);
            }

            seen.add(id);

            const stake = this.toBigInt(validator.stake);

            if (stake >= BigInt(this.config.minimumStake)) {
                result.push({ ...validator, id, stakeRaw: stake.toString() });
            }
        }

        return result;
    }

    hashValue(value) {
        return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
    }

    validateRound(epoch, round) {
        if (!Number.isSafeInteger(epoch) || epoch < 0) {
            throw new RangeError("Epoch must be a non-negative safe integer");
        }

        if (!Number.isSafeInteger(round) || round < 0) {
            throw new RangeError("Round must be a non-negative safe integer");
        }
    }

    deterministicValue(epoch, round, validatorId, seed = "") {
        this.validateRound(epoch, round);

        if (typeof seed !== "string") {
            throw new TypeError("Seed must be a string");
        }

        const payload = [
            "BXS-PROPOSER-V4",
            epoch,
            round,
            String(validatorId),
            seed
        ].join(":");

        const digest = crypto.createHash("sha256")
            .update(payload, "utf8")
            .digest();

        // Exactly 52 bits, represented safely as a Number.
        const integer = digest.readUIntBE(0, 6) * 16 +
            (digest[6] >> 4);

        const maximum = 2 ** 52;

        return (integer + 1) / (maximum + 1);
    }

    calculateWeight(validator, maxStake) {
        if (!this.validateValidator(validator)) return 0;

        const stake = this.toBigInt(validator.stake);
        const maximum = this.toBigInt(maxStake);

        if (maximum === null || maximum <= 0n || stake <= 0n) {
            return 0;
        }

        // Ratio is bounded to [0, 1] before Number conversion.
        const stakeRatio = Number(
            (stake * 1000000000000n) / maximum
        ) / 1000000000000;

        const uptime = this.normalizeMetric(validator.uptime) / 100;
        const reputation = this.normalizeMetric(validator.reputation) / 100;

        return (
            stakeRatio * this.config.stakeWeight +
            uptime * this.config.uptimeWeight +
            reputation * this.config.reputationWeight +
            this.config.rotationWeight
        );
    }

    calculateScore(validator, round = 0, options = {}) {
        const epoch = options.epoch ?? 1;
        const seed = options.seed ?? "";

        this.validateRound(epoch, round);

        if (!this.validateValidator(validator)) return Infinity;

        const weight = this.calculateWeight(
            validator,
            options.maxStake ?? validator.stake
        );

        if (weight <= 0) return Infinity;

        const random = this.deterministicValue(
            epoch,
            round,
            validator.id,
            seed
        );

        return -Math.log(random) / weight;
    }

    rank(validators, round = 0, options = {}) {
        const eligible = this.getEligibleValidators(validators);

        if (!eligible.length) {
            throw new Error("No eligible validators");
        }

        const epoch = options.epoch ?? 1;
        this.validateRound(epoch, round);

        const maxStake = eligible.reduce((max, validator) => {
            const stake = this.toBigInt(validator.stake);
            return stake > max ? stake : max;
        }, 0n);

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

    async select(validators = [], round = 0, options = {}) {
        const ranked = this.rank(validators, round, options);
        const proposer = ranked[0];

        this.recordSelection(proposer.id);

        return { ...proposer };
    }

    fallback(validators = [], round = 0, options = {}) {
        try {
            const ranked = this.rank(validators, round, options);
            return ranked.length ? { ...ranked[0] } : null;
        } catch (_) {
            return null;
        }
    }

    recordSelection(id) {
        this.lastProposers.push(String(id));

        while (this.lastProposers.length > this.config.historyLimit) {
            this.lastProposers.shift();
        }
    }

    getSelectionHistory() {
        return [...this.lastProposers];
    }

    clearSelectionHistory() {
        this.lastProposers = [];
        return true;
    }

    penalizeMissedBlock(validator, penalty = 5) {
        if (!validator || typeof validator !== "object") {
            throw new TypeError("A valid validator object is required");
        }

        if (!Number.isFinite(penalty) || penalty < 0 || penalty > 100) {
            throw new RangeError("Penalty must be between 0 and 100");
        }

        const missed = Number(validator.missedBlocks ?? 0);

        if (!Number.isSafeInteger(missed) || missed < 0) {
            throw new TypeError("Invalid missedBlocks counter");
        }

        validator.missedBlocks = missed + 1;
        validator.reputation = Math.max(
            0,
            this.normalizeMetric(validator.reputation) - penalty
        );

        return validator;
    }

    rewardBlock(validator, reward = 1) {
        if (!validator || typeof validator !== "object") {
            throw new TypeError("A valid validator object is required");
        }

        if (!Number.isFinite(reward) || reward < 0 || reward > 100) {
            throw new RangeError("Reward must be between 0 and 100");
        }

        const produced = Number(validator.producedBlocks ?? 0);

        if (!Number.isSafeInteger(produced) || produced < 0) {
            throw new TypeError("Invalid producedBlocks counter");
        }

        validator.producedBlocks = produced + 1;
        validator.reputation = Math.min(
            100,
            this.normalizeMetric(validator.reputation) + reward
        );

        return validator;
    }

    getLeader(validators = [], round = 0, options = {}) {
        return this.fallback(validators, round, options);
    }

    topValidators(validators = [], limit = 10, round = 0, options = {}) {
        if (!Number.isSafeInteger(limit) || limit < 1) {
            throw new RangeError("Limit must be a positive integer");
        }

        return this.rank(validators, round, options)
            .slice(0, limit)
            .map(item => ({ ...item }));
    }

    health(validators = []) {
        if (!Array.isArray(validators)) {
            throw new TypeError("Validators must be an array");
        }

        const eligible = this.getEligibleValidators(validators);
        const active = validators.filter(v => v && v.active === true).length;

        return {
            version: this.VERSION,
            validators: validators.length,
            active,
            eligible: eligible.length,
            inactive: validators.length - active,
            selectionHistory: this.lastProposers.length,
            healthy: eligible.length > 0
        };
    }

    statistics(validators = []) {
        if (!Array.isArray(validators)) {
            throw new TypeError("Validators must be an array");
        }

        const eligible = this.getEligibleValidators(validators);

        const totalStake = validators.reduce((sum, validator) => {
            const stake = this.toBigInt(validator?.stake);
            return stake === null ? sum : sum + stake;
        }, 0n);

        return {
            version: this.VERSION,
            totalValidators: validators.length,
            activeValidators: validators.filter(
                v => v && v.active === true
            ).length,
            eligibleValidators: eligible.length,
            totalStake: totalStake.toString(),
            selectionHistory: this.lastProposers.length
        };
    }
}

const proposer = new BXProposerEngine();

module.exports = proposer;
module.exports.BXProposerEngine = BXProposerEngine;
