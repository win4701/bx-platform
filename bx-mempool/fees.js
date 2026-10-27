'use strict';

/*
=====================================================
BXS NETWORK
FEE ENGINE
Version: 3.0.0
=====================================================

Responsibilities:
- Transaction fee calculation
- Transaction size estimation
- Network congestion pricing
- Priority fee calculation
- Fee validation
- Treasury and validator rewards
- Bridge and withdrawal fee calculation
- Mempool fee statistics

Compatibility:
- Preserves V2 public method names
- Preserves singleton CommonJS export

=====================================================
*/

const crypto = require('crypto');

class BXFeeEngine {

    constructor(config = {}) {

        this.config = {
            minFee: config.minFee ?? 0.0001,

            maxFee: config.maxFee ?? 1000,

            baseFee: config.baseFee ?? 0.001,

            perByteFee: config.perByteFee ?? 0.00001,

            congestionMultiplier:
                config.congestionMultiplier ?? 2,

            treasuryShare: config.treasuryShare ?? 0.30,

            validatorShare: config.validatorShare ?? 0.70,

            priorityFees: {
                low: 0,
                normal: 0.001,
                high: 0.005,
                urgent: 0.01,
                ...(config.priorityFees || {})
            },

            bridgePercentage:
                config.bridgePercentage ?? 0.0025,

            bridgeMinimum:
                config.bridgeMinimum ?? 0.01,

            withdrawalFees: {
                BX: 0.01,
                XBC: 0.01,
                BTC: 0.0001,
                DOGE: 1,
                ETH: 0.001,
                USDC: 0.5,
                ...(config.withdrawalFees || {})
            }
        };

        this.validateConfig();

    }

    /* =====================================================
       CONFIGURATION VALIDATION
    ===================================================== */

    validateConfig() {

        const numericFields = [
            'minFee',
            'maxFee',
            'baseFee',
            'perByteFee',
            'congestionMultiplier',
            'bridgePercentage',
            'bridgeMinimum'
        ];

        for (const field of numericFields) {

            const value = this.config[field];

            if (
                typeof value !== 'number' ||
                !Number.isFinite(value) ||
                value < 0
            ) {
                throw new RangeError(
                    `${field} must be a non-negative finite number`
                );
            }

        }

        if (this.config.maxFee < this.config.minFee) {
            throw new RangeError(
                'maxFee cannot be lower than minFee'
            );
        }

        if (this.config.congestionMultiplier < 1) {
            throw new RangeError(
                'congestionMultiplier must be at least 1'
            );
        }

        const treasury = this.config.treasuryShare;
        const validator = this.config.validatorShare;

        if (
            !Number.isFinite(treasury) ||
            !Number.isFinite(validator) ||
            treasury < 0 ||
            validator < 0 ||
            Math.abs(treasury + validator - 1) > 1e-9
        ) {
            throw new RangeError(
                'Treasury and validator shares must be non-negative and sum to 1'
            );
        }

        for (const [priority, fee] of Object.entries(
            this.config.priorityFees
        )) {

            if (
                typeof fee !== 'number' ||
                !Number.isFinite(fee) ||
                fee < 0
            ) {
                throw new RangeError(
                    `Invalid priority fee: ${priority}`
                );
            }

        }

        for (const [network, fee] of Object.entries(
            this.config.withdrawalFees
        )) {

            if (
                typeof fee !== 'number' ||
                !Number.isFinite(fee) ||
                fee < 0
            ) {
                throw new RangeError(
                    `Invalid withdrawal fee: ${network}`
                );
            }

        }

    }

    /* =====================================================
       NUMERIC UTILITIES
    ===================================================== */

    isValidAmount(value) {

        return (
            typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0
        );

    }

    roundFee(value) {

        if (!Number.isFinite(value)) {
            throw new RangeError(
                'Fee calculation produced an invalid result'
            );
        }

        return Number(value.toFixed(8));

    }

    /* =====================================================
       TRANSACTION SIZE
    ===================================================== */

    getTransactionSize(tx) {

        if (
            !tx ||
            typeof tx !== 'object' ||
            Array.isArray(tx)
        ) {
            throw new TypeError(
                'Invalid transaction'
            );
        }

        const serialized = JSON.stringify(tx);

        if (typeof serialized !== 'string') {
            throw new TypeError(
                'Transaction cannot be serialized'
            );
        }

        return Buffer.byteLength(
            serialized,
            'utf8'
        );

    }

    /* =====================================================
       BASE FEE
    ===================================================== */

    calculateBaseFee(tx) {

        const size = this.getTransactionSize(tx);

        const fee =
            this.config.baseFee +
            (size * this.config.perByteFee);

        return this.roundFee(fee);

    }

    /* =====================================================
       NETWORK CONGESTION
    ===================================================== */

    calculateCongestionFee({
        pendingTransactions = 0,
        maxPoolSize = 100000
    } = {}) {

        if (
            !Number.isFinite(pendingTransactions) ||
            pendingTransactions < 0
        ) {
            throw new RangeError(
                'Invalid pendingTransactions'
            );
        }

        if (
            !Number.isFinite(maxPoolSize) ||
            maxPoolSize <= 0
        ) {
            throw new RangeError(
                'maxPoolSize must be greater than zero'
            );
        }

        const load =
            pendingTransactions / maxPoolSize;

        if (load < 0.50) {
            return 1;
        }

        if (load < 0.75) {
            return 1.5;
        }

        if (load < 0.90) {
            return 2;
        }

        return this.config.congestionMultiplier;

    }

    /* =====================================================
       PRIORITY FEE
    ===================================================== */

    calculatePriorityFee(priority = 'normal') {

        if (
            typeof priority !== 'string' ||
            !Object.prototype.hasOwnProperty.call(
                this.config.priorityFees,
                priority
            )
        ) {
            return this.config.priorityFees.normal;
        }

        return this.config.priorityFees[priority];

    }

    /* =====================================================
       FINAL TRANSACTION FEE
    ===================================================== */

    calculateFee(tx, networkState = {}) {

        const baseFee = this.calculateBaseFee(tx);

        const congestion =
            this.calculateCongestionFee(networkState);

        const priorityFee =
            this.calculatePriorityFee(tx.priority);

        let total =
            (baseFee * congestion) +
            priorityFee;

        total = Math.max(
            total,
            this.config.minFee
        );

        total = Math.min(
            total,
            this.config.maxFee
        );

        return this.roundFee(total);

    }

    /* =====================================================
       FEE VALIDATION
    ===================================================== */

    validateFee(tx, networkState = {}) {

        if (
            !tx ||
            typeof tx !== 'object' ||
            Array.isArray(tx)
        ) {
            return {
                valid: false,
                provided: null,
                required: null,
                reason: 'INVALID_TRANSACTION'
            };
        }

        const provided = Number(tx.fee);

        if (
            !Number.isFinite(provided) ||
            provided < 0
        ) {
            return {
                valid: false,
                provided: tx.fee ?? null,
                required: null,
                reason: 'INVALID_FEE'
            };
        }

        try {

            const requiredFee = this.calculateFee(
                tx,
                networkState
            );

            return {
                valid: provided >= requiredFee,
                provided,
                required: requiredFee,
                difference: this.roundFee(
                    provided - requiredFee
                ),
                reason: provided >= requiredFee
                    ? null
                    : 'INSUFFICIENT_FEE'
            };

        } catch (error) {

            return {
                valid: false,
                provided,
                required: null,
                reason: 'FEE_CALCULATION_FAILED'
            };

        }

    }

    /* =====================================================
       FEE DISTRIBUTION
    ===================================================== */

    distributeFee(totalFee) {

        if (!this.isValidAmount(totalFee)) {
            throw new RangeError(
                'Invalid total fee'
            );
        }

        const treasury =
            this.roundFee(
                totalFee * this.config.treasuryShare
            );

        const validator =
            this.roundFee(
                totalFee - treasury
            );

        return {
            totalFee,
            treasuryReward: treasury,
            validatorReward: validator
        };

    }

    /* =====================================================
       TREASURY REWARD
    ===================================================== */

    getTreasuryReward(totalFee) {

        if (!this.isValidAmount(totalFee)) {
            throw new RangeError(
                'Invalid total fee'
            );
        }

        return this.roundFee(
            totalFee * this.config.treasuryShare
        );

    }

    /* =====================================================
       VALIDATOR REWARD
    ===================================================== */

    getValidatorReward(totalFee) {

        if (!this.isValidAmount(totalFee)) {
            throw new RangeError(
                'Invalid total fee'
            );
        }

        const treasury =
            this.getTreasuryReward(totalFee);

        return this.roundFee(
            totalFee - treasury
        );

    }

    /* =====================================================
       BRIDGE FEES
    ===================================================== */

    calculateBridgeFee({
        amount,
        percentage = this.config.bridgePercentage,
        min = this.config.bridgeMinimum
    } = {}) {

        if (!this.isValidAmount(amount)) {
            throw new RangeError(
                'Invalid bridge amount'
            );
        }

        if (
            !Number.isFinite(percentage) ||
            percentage < 0
        ) {
            throw new RangeError(
                'Invalid bridge percentage'
            );
        }

        if (!this.isValidAmount(min)) {
            throw new RangeError(
                'Invalid minimum bridge fee'
            );
        }

        return this.roundFee(
            Math.max(
                amount * percentage,
                min
            )
        );

    }

    /* =====================================================
       WITHDRAWAL FEES
    ===================================================== */

    calculateWithdrawalFee({
        amount,
        network
    } = {}) {

        if (
            typeof network !== 'string' ||
            network.trim() === ''
        ) {
            throw new TypeError(
                'Withdrawal network is required'
            );
        }

        if (
            amount !== undefined &&
            !this.isValidAmount(amount)
        ) {
            throw new RangeError(
                'Invalid withdrawal amount'
            );
        }

        const symbol = network.trim().toUpperCase();

        if (
            Object.prototype.hasOwnProperty.call(
                this.config.withdrawalFees,
                symbol
            )
        ) {
            return this.config.withdrawalFees[symbol];
        }

        return 0.01;

    }

    /* =====================================================
       FEE ESTIMATION
    ===================================================== */

    estimate(tx, state = {}) {

        const fee = this.calculateFee(
            tx,
            state
        );

        const distribution =
            this.distributeFee(fee);

        return {
            estimatedFee: fee,
            treasuryReward:
                distribution.treasuryReward,
            validatorReward:
                distribution.validatorReward
        };

    }

    /* =====================================================
       MEMPOOL FEE STATISTICS
    ===================================================== */

    statistics(mempool = []) {

        if (!Array.isArray(mempool)) {
            throw new TypeError(
                'mempool must be an array'
            );
        }

        const fees = mempool.map(tx => {

            const fee = Number(tx?.fee);

            return (
                Number.isFinite(fee) &&
                fee >= 0
            )
                ? fee
                : 0;

        });

        if (!fees.length) {

            return {
                count: 0,
                averageFee: 0,
                highestFee: 0,
                lowestFee: 0,
                totalFees: 0
            };

        }

        const total = fees.reduce(
            (sum, fee) => sum + fee,
            0
        );

        return {
            count: fees.length,

            averageFee:
                this.roundFee(total / fees.length),

            highestFee:
                Math.max(...fees),

            lowestFee:
                Math.min(...fees),

            totalFees:
                this.roundFee(total)
        };

    }

    /* =====================================================
       ENGINE INFORMATION
    ===================================================== */

    getConfig() {

        return {
            ...this.config,
            priorityFees: {
                ...this.config.priorityFees
            },
            withdrawalFees: {
                ...this.config.withdrawalFees
            }
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {
            version: '3.0.0',
            healthy: true,
            minFee: this.config.minFee,
            maxFee: this.config.maxFee,
            baseFee: this.config.baseFee,
            treasuryShare: this.config.treasuryShare,
            validatorShare: this.config.validatorShare
        };

    }

}

/* =====================================================
   EXPORT
===================================================== */

const feeEngine = new BXFeeEngine();

module.exports = feeEngine;

module.exports.BXFeeEngine = BXFeeEngine;
