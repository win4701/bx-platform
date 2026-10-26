'use strict';

/*
=====================================================
BXS NETWORK
BLOCK PROPOSER ENGINE
Version: 3.0.0
=====================================================

Responsibilities:
- Validator eligibility
- Deterministic proposer selection
- Stake and performance weighting
- Missed block penalties
- Successful block rewards
- Validator statistics

IMPORTANT:
All consensus nodes must use the same:
- Validator set
- Validator data
- Epoch and round
- Proposer configuration

This module does not verify validator identities,
stake ownership, or signatures. Those checks must
be performed by the blockchain validation layer.
=====================================================
*/

const crypto = require('crypto');

class BXProposerEngine {

    constructor(config = {}) {

        this.config = {
            minimumStake: config.minimumStake ?? 10000,

            uptimeWeight: config.uptimeWeight ?? 0.30,
            stakeWeight: config.stakeWeight ?? 0.40,
            reputationWeight: config.reputationWeight ?? 0.20,
            rotationWeight: config.rotationWeight ?? 0.10,

            historyLimit: config.historyLimit ?? 100
        };

        this.lastProposers = [];

        this.validateConfig();
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const numericFields = [
            'minimumStake',
            'uptimeWeight',
            'stakeWeight',
            'reputationWeight',
            'rotationWeight',
            'historyLimit'
        ];

        for (const field of numericFields) {

            const value = this.config[field];

            if (
                typeof value !== 'number' ||
                !Number.isFinite(value)
            ) {
                throw new TypeError(
                    `Invalid proposer configuration: ${field}`
                );
            }

        }

        if (this.config.minimumStake < 0) {
            throw new RangeError(
                'minimumStake cannot be negative'
            );
        }

        if (this.config.historyLimit < 1) {
            throw new RangeError(
                'historyLimit must be greater than zero'
            );
        }

        const weights = [
            this.config.uptimeWeight,
            this.config.stakeWeight,
            this.config.reputationWeight,
            this.config.rotationWeight
        ];

        if (weights.some(weight => weight < 0)) {
            throw new RangeError(
                'Proposer weights cannot be negative'
            );
        }

        if (weights.every(weight => weight === 0)) {
            throw new RangeError(
                'At least one proposer weight must be positive'
            );
        }

    }

    /* =====================================================
       VALIDATOR DATA
    ===================================================== */

    validateValidator(validator) {

        if (
            !validator ||
            typeof validator !== 'object'
        ) {
            return false;
        }

        if (
            validator.id === undefined ||
            validator.id === null ||
            String(validator.id).trim() === ''
        ) {
            return false;
        }

        if (typeof validator.active !== 'boolean') {
            return false;
        }

        const stake = Number(validator.stake);

        if (
            !Number.isFinite(stake) ||
            stake < 0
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
                'Validators must be an array'
            );
        }

        const seen = new Set();

        return validators.filter(validator => {

            if (!this.validateValidator(validator)) {
                return false;
            }

            const id = String(validator.id);

            // Duplicate validator IDs are not allowed.
            if (seen.has(id)) {
                return false;
            }

            seen.add(id);

            const stake = Number(validator.stake);

            return (
                validator.active === true &&
                validator.slashed !== true &&
                stake >= this.config.minimumStake
            );

        });

    }

    /* =====================================================
       NORMALIZE METRICS
    ===================================================== */

    normalizeMetric(value, fallback = 0) {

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

        if (
            !this.validateValidator(validator) ||
            maxStake <= 0
        ) {
            return 0;
        }

        const stake = Number(validator.stake);

        const stakeScore =
            stake / maxStake;

        const uptimeScore =
            this.normalizeMetric(validator.uptime) / 100;

        const reputationScore =
            this.normalizeMetric(validator.reputation) / 100;

        const combinedWeight =

            stakeScore * this.config.stakeWeight +

            uptimeScore * this.config.uptimeWeight +

            reputationScore * this.config.reputationWeight +

            this.config.rotationWeight;

        return combinedWeight;

    }

    /* =====================================================
       DETERMINISTIC HASH
    ===================================================== */

    hashValue(value) {

        return crypto
            .createHash('sha256')
            .update(String(value), 'utf8')
            .digest('hex');

    }

    /* =====================================================
       DETERMINISTIC RANDOM VALUE
    ===================================================== */

    deterministicValue(epoch, round, validatorId, seed = '') {

        const payload = [
            'BXS-PROPOSER-V3',
            String(epoch),
            String(round),
            String(validatorId),
            String(seed)
        ].join(':');

        const hash = this.hashValue(payload);

        // Use 52 bits to produce a stable floating-point value.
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

    calculateScore(validator, round = 0, options = {}) {

        if (!this.validateValidator(validator)) {
            return 0;
        }

        const epoch = options.epoch ?? 1;
        const seed = options.seed ?? '';

        if (
            !Number.isSafeInteger(round) ||
            round < 0
        ) {
            throw new RangeError(
                'Round must be a non-negative safe integer'
            );
        }

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0
        ) {
            throw new RangeError(
                'Epoch must be a non-negative safe integer'
            );
        }

        const maxStake = Number(
            options.maxStake ?? validator.stake
        );

        const weight = this.calculateWeight(
            validator,
            maxStake
        );

        if (weight <= 0) {
            return 0;
        }

        const randomValue = this.deterministicValue(
            epoch,
            round,
            validator.id,
            seed
        );

        // Weighted deterministic lottery.
        // Lower scores have higher selection priority.
        return -Math.log(randomValue) / weight;

    }

    /* =====================================================
       SELECT PROPOSER
    ===================================================== */

    async select(validators = [], round = 0, options = {}) {

        if (
            !Number.isSafeInteger(round) ||
            round < 0
        ) {
            throw new RangeError(
                'Round must be a non-negative safe integer'
            );
        }

        const epoch = options.epoch ?? 1;

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0
        ) {
            throw new RangeError(
                'Epoch must be a non-negative safe integer'
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            throw new Error(
                'No eligible validators'
            );
        }

        const maxStake = Math.max(
            ...eligible.map(v => Number(v.stake))
        );

        const scored = eligible.map(validator => {

            const score = this.calculateScore(
                validator,
                round,
                {
                    epoch,
                    seed: options.seed ?? '',
                    maxStake
                }
            );

            return {
                ...validator,
                proposerScore: score
            };

        });

        scored.sort((a, b) => {

            if (a.proposerScore !== b.proposerScore) {
                return a.proposerScore - b.proposerScore;
            }

            return String(a.id).localeCompare(String(b.id));

        });

        const proposer = scored[0];

        this.recordSelection(proposer.id);

        return {
            ...proposer
        };

    }

    /* =====================================================
       RECORD SELECTION
    ===================================================== */

    recordSelection(id) {

        this.lastProposers.push(String(id));

        if (
            this.lastProposers.length >
            this.config.historyLimit
        ) {
            this.lastProposers.shift();
        }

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

    fallback(validators = [], round = 0, options = {}) {

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            return null;
        }

        const maxStake = Math.max(
            ...eligible.map(v => Number(v.stake))
        );

        const scored = eligible.map(validator => ({
            ...validator,
            proposerScore: this.calculateScore(
                validator,
                round,
                {
                    ...options,
                    maxStake
                }
            )
        }));

        scored.sort((a, b) => {

            if (a.proposerScore !== b.proposerScore) {
                return a.proposerScore - b.proposerScore;
            }

            return String(a.id).localeCompare(String(b.id));

        });

        return {
            ...scored[0]
        };

    }

    /* =====================================================
       MISSED BLOCKS
    ===================================================== */

    penalizeMissedBlock(validator, penalty = 5) {

        if (!validator || typeof validator !== 'object') {
            throw new TypeError(
                'A valid validator object is required'
            );
        }

        if (
            !Number.isFinite(penalty) ||
            penalty < 0
        ) {
            throw new RangeError(
                'Penalty must be a non-negative number'
            );
        }

        validator.missedBlocks =
            (Number(validator.missedBlocks) || 0) + 1;

        validator.reputation = Math.max(
            0,
            this.normalizeMetric(validator.reputation) - penalty
        );

        return validator;

    }

    /* =====================================================
       SUCCESSFUL BLOCK
    ===================================================== */

    rewardBlock(validator, reward = 1) {

        if (!validator || typeof validator !== 'object') {
            throw new TypeError(
                'A valid validator object is required'
            );
        }

        if (
            !Number.isFinite(reward) ||
            reward < 0
        ) {
            throw new RangeError(
                'Reward must be a non-negative number'
            );
        }

        validator.producedBlocks =
            (Number(validator.producedBlocks) || 0) + 1;

        validator.reputation = Math.min(
            100,
            this.normalizeMetric(validator.reputation) + reward
        );

        return validator;

    }

    /* =====================================================
       CURRENT LEADER
    ===================================================== */

    getLeader(validators = [], round = 0, options = {}) {

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            return null;
        }

        const maxStake = Math.max(
            ...eligible.map(v => Number(v.stake))
        );

        const scored = eligible.map(validator => ({
            ...validator,
            proposerScore: this.calculateScore(
                validator,
                round,
                {
                    ...options,
                    maxStake
                }
            )
        }));

        scored.sort((a, b) => {

            if (a.proposerScore !== b.proposerScore) {
                return a.proposerScore - b.proposerScore;
            }

            return String(a.id).localeCompare(String(b.id));

        });

        return {
            ...scored[0]
        };

    }

    /* =====================================================
       TOP VALIDATORS
    ===================================================== */

    topValidators(validators = [], limit = 10, round = 0, options = {}) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1
        ) {
            throw new RangeError(
                'Limit must be a positive integer'
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            return [];
        }

        const maxStake = Math.max(
            ...eligible.map(v => Number(v.stake))
        );

        return eligible
            .map(validator => ({
                ...validator,
                proposerScore: this.calculateScore(
                    validator,
                    round,
                    {
                        ...options,
                        maxStake
                    }
                )
            }))
            .sort((a, b) => {

                if (a.proposerScore !== b.proposerScore) {
                    return a.proposerScore - b.proposerScore;
                }

                return String(a.id).localeCompare(String(b.id));

            })
            .slice(0, limit);

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health(validators = []) {

        const eligible = this.getEligibleValidators(
            validators
        );

        const active = validators.filter(
            validator =>
                validator &&
                validator.active === true
        ).length;

        return {
            version: '3.0.0',

            validators: validators.length,

            active,

            eligible: eligible.length,

            inactive: validators.length - active,

            selectionHistory:
                this.lastProposers.length,

            healthy: eligible.length > 0
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics(validators = []) {

        const eligible = this.getEligibleValidators(
            validators
        );

        const totalStake = validators.reduce(
            (sum, validator) => {

                const stake = Number(
                    validator?.stake
                );

                if (
                    !Number.isFinite(stake) ||
                    stake < 0
                ) {
                    return sum;
                }

                return sum + stake;

            },
            0
        );

        return {
            version: '3.0.0',

            totalValidators: validators.length,

            activeValidators: validators.filter(
                v => v && v.active === true
            ).length,

            eligibleValidators: eligible.length,

            totalStake,

            selectionHistory:
                this.lastProposers.length
        };

    }

}

/*
=====================================================
EXPORT
=====================================================
*/

module.exports = new BXProposerEngine();
