"use strict";

/**

* BXS NETWORK
* VALIDATOR PERFORMANCE ENGINE
* Version: 4.2.0
* 
* Responsibilities:
* - Validator performance tracking
* - Block production monitoring
* - Vote success tracking
* - Latency monitoring
* - Performance scoring
* - Validator ranking
    */

const EventEmitter = require("events");

class PerformanceEngine extends EventEmitter {
constructor(options = {}) {
super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Performance options must be an object");
    }

    this.validators = options.validators || null;
    this.config = options.config || {};

    this.metrics = new Map();

    this.settings = {
        MIN_ELIGIBLE_SCORE:
            this.config?.PERFORMANCE?.MIN_ELIGIBLE_SCORE ?? 70,

        FAILED_VOTE_PENALTY:
            this.config?.PERFORMANCE?.FAILED_VOTE_PENALTY ?? 0.5,

        LATENCY_PENALTY_DIVISOR:
            this.config?.PERFORMANCE?.LATENCY_PENALTY_DIVISOR ?? 100,

        MAX_LATENCY_PENALTY:
            this.config?.PERFORMANCE?.MAX_LATENCY_PENALTY ?? 20,

        MAX_LATENCY:
            this.config?.PERFORMANCE?.MAX_LATENCY ?? 60000
    };

    this.validateConfig();

    this.stats = {
        producedBlocks: 0,
        missedBlocks: 0,
        votes: 0,
        successfulVotes: 0,
        failedVotes: 0
    };
}

/**
 * Validate performance configuration.
 */
validateConfig() {
    const {
        MIN_ELIGIBLE_SCORE,
        FAILED_VOTE_PENALTY,
        LATENCY_PENALTY_DIVISOR,
        MAX_LATENCY_PENALTY,
        MAX_LATENCY
    } = this.settings;

    if (
        typeof MIN_ELIGIBLE_SCORE !== "number" ||
        !Number.isFinite(MIN_ELIGIBLE_SCORE) ||
        MIN_ELIGIBLE_SCORE < 0 ||
        MIN_ELIGIBLE_SCORE > 100
    ) {
        throw new RangeError(
            "MIN_ELIGIBLE_SCORE must be between 0 and 100"
        );
    }

    if (
        typeof FAILED_VOTE_PENALTY !== "number" ||
        !Number.isFinite(FAILED_VOTE_PENALTY) ||
        FAILED_VOTE_PENALTY < 0
    ) {
        throw new RangeError(
            "FAILED_VOTE_PENALTY must be non-negative"
        );
    }

    if (
        typeof LATENCY_PENALTY_DIVISOR !== "number" ||
        !Number.isFinite(LATENCY_PENALTY_DIVISOR) ||
        LATENCY_PENALTY_DIVISOR <= 0
    ) {
        throw new RangeError(
            "LATENCY_PENALTY_DIVISOR must be greater than zero"
        );
    }

    if (
        typeof MAX_LATENCY_PENALTY !== "number" ||
        !Number.isFinite(MAX_LATENCY_PENALTY) ||
        MAX_LATENCY_PENALTY < 0
    ) {
        throw new RangeError(
            "MAX_LATENCY_PENALTY must be non-negative"
        );
    }

    if (
        !Number.isSafeInteger(MAX_LATENCY) ||
        MAX_LATENCY < 0
    ) {
        throw new RangeError(
            "MAX_LATENCY must be a non-negative integer"
        );
    }
}

/**
 * Validate validator address.
 */
validateAddress(address) {
    if (
        typeof address !== "string" ||
        !address.trim()
    ) {
        throw new TypeError(
            "Validator address must be a non-empty string"
        );
    }

    if (address.length > 256) {
        throw new Error("Validator address is too long");
    }

    return address.trim();
}

/**
 * Return a safe copy of a metric record.
 */
copyMetric(metric) {
    return { ...metric };
}

/**
 * Initialize performance metrics for a validator.
 */
initializeValidator(address) {
    address = this.validateAddress(address);

    if (this.metrics.has(address)) {
        return this.copyMetric(
            this.metrics.get(address)
        );
    }

    const now = Date.now();

    const metric = {
        address,

        producedBlocks: 0,
        missedBlocks: 0,

        proposals: 0,

        votes: 0,
        successfulVotes: 0,
        failedVotes: 0,

        uptime: 100,
        latency: 0,
        score: 100,

        lastBlockAt: null,
        createdAt: now,
        updatedAt: now
    };

    this.metrics.set(address, metric);

    this.emit("performance.validator.initialized", {
        address,
        timestamp: now
    });

    return this.copyMetric(metric);
}

/**
 * Get metrics for a validator.
 * Creates a record when it does not exist.
 */
get(address) {
    address = this.validateAddress(address);

    if (!this.metrics.has(address)) {
        return this.initializeValidator(address);
    }

    return this.copyMetric(
        this.metrics.get(address)
    );
}

/**
 * Get an internal metric record.
 */
getInternal(address) {
    address = this.validateAddress(address);

    if (!this.metrics.has(address)) {
        this.initializeValidator(address);
    }

    return this.metrics.get(address);
}

/**
 * Record a produced block.
 */
recordProducedBlock(address, block = {}) {
    const metric = this.getInternal(address);

    if (
        !block ||
        typeof block !== "object" ||
        Array.isArray(block)
    ) {
        throw new TypeError("Block must be an object");
    }

    metric.producedBlocks++;
    metric.lastBlockAt = Date.now();
    metric.updatedAt = Date.now();

    this.stats.producedBlocks++;

    this.calculateScore(metric.address);

    const result = this.get(metric.address);

    this.emit("performance.block.produced", {
        address: metric.address,
        height: block.height ?? null,
        timestamp: metric.lastBlockAt
    });

    return result;
}

/**
 * Record a missed block.
 */
recordMissedBlock(address) {
    const metric = this.getInternal(address);

    metric.missedBlocks++;
    metric.updatedAt = Date.now();

    this.stats.missedBlocks++;

    this.calculateScore(metric.address);

    const result = this.get(metric.address);

    this.emit("performance.block.missed", {
        address: metric.address,
        timestamp: metric.updatedAt
    });

    return result;
}

/**
 * Record a proposal.
 */
recordProposal(address) {
    const metric = this.getInternal(address);

    metric.proposals++;
    metric.updatedAt = Date.now();

    this.emit("performance.proposal.recorded", {
        address: metric.address,
        proposals: metric.proposals,
        timestamp: metric.updatedAt
    });

    return this.get(metric.address);
}

/**
 * Record a vote result.
 */
recordVote(address, success = true) {
    const metric = this.getInternal(address);

    if (typeof success !== "boolean") {
        throw new TypeError(
            "Vote success must be a boolean"
        );
    }

    metric.votes++;

    if (success) {
        metric.successfulVotes++;
        this.stats.successfulVotes++;
    } else {
        metric.failedVotes++;
        this.stats.failedVotes++;
    }

    metric.updatedAt = Date.now();

    this.stats.votes++;

    this.calculateScore(metric.address);

    const result = this.get(metric.address);

    this.emit("performance.vote.recorded", {
        address: metric.address,
        success,
        timestamp: metric.updatedAt
    });

    return result;
}

/**
 * Record validator network latency.
 */
recordLatency(address, latency) {
    const metric = this.getInternal(address);

    if (
        typeof latency !== "number" ||
        !Number.isFinite(latency) ||
        latency < 0 ||
        latency > this.settings.MAX_LATENCY
    ) {
        throw new RangeError(
            `Latency must be between 0 and ${this.settings.MAX_LATENCY} milliseconds`
        );
    }

    metric.latency = latency;
    metric.updatedAt = Date.now();

    this.calculateScore(metric.address);

    const result = this.get(metric.address);

    this.emit("performance.latency.recorded", {
        address: metric.address,
        latency,
        timestamp: metric.updatedAt
    });

    return result;
}

/**
 * Calculate validator uptime percentage.
 */
calculateUptime(address) {
    const metric = this.getInternal(address);

    const total =
        metric.producedBlocks +
        metric.missedBlocks;

    if (total === 0) {
        metric.uptime = 100;
        return 100;
    }

    metric.uptime =
        (metric.producedBlocks / total) * 100;

    return Number(
        metric.uptime.toFixed(4)
    );
}

/**
 * Calculate performance score.
 *
 * Default scoring preserves V1 behavior:
 * - Start with uptime.
 * - Subtract failed vote penalties.
 * - Subtract latency penalty.
 * - Clamp score between 0 and 100.
 */
calculateScore(address) {
    const metric = this.getInternal(address);

    const uptime = this.calculateUptime(
        metric.address
    );

    let score = uptime;

    score -=
        metric.failedVotes *
        this.settings.FAILED_VOTE_PENALTY;

    if (metric.latency > 0) {
        score -= Math.min(
            metric.latency /
                this.settings.LATENCY_PENALTY_DIVISOR,
            this.settings.MAX_LATENCY_PENALTY
        );
    }

    metric.score = Number(
        Math.max(0, Math.min(100, score)).toFixed(4)
    );

    metric.updatedAt = Date.now();

    return metric.score;
}

/**
 * Return a validator score.
 */
score(address) {
    return this.calculateScore(address);
}

/**
 * Return all validators ranked by performance.
 */
ranking() {
    return Array.from(this.metrics.values())
        .map(metric => this.copyMetric(metric))
        .sort((a, b) => {
            if (b.score !== a.score) {
                return b.score - a.score;
            }

            if (b.producedBlocks !== a.producedBlocks) {
                return b.producedBlocks - a.producedBlocks;
            }

            return a.address.localeCompare(b.address);
        });
}

/**
 * Return the top validators.
 */
top(limit = 20) {
    if (
        !Number.isSafeInteger(limit) ||
        limit < 0
    ) {
        throw new RangeError(
            "Ranking limit must be a non-negative integer"
        );
    }

    return this.ranking().slice(0, limit);
}

/**
 * Return validators eligible for consensus.
 */
eligibleValidators(minScore = this.settings.MIN_ELIGIBLE_SCORE) {
    if (
        typeof minScore !== "number" ||
        !Number.isFinite(minScore) ||
        minScore < 0 ||
        minScore > 100
    ) {
        throw new RangeError(
            "Minimum score must be between 0 and 100"
        );
    }

    return this.ranking().filter(
        validator => validator.score >= minScore
    );
}

/**
 * Calculate average network performance score.
 */
networkScore() {
    const validators = Array.from(
        this.metrics.values()
    );

    if (validators.length === 0) {
        return 100;
    }

    let total = 0;

    for (const validator of validators) {
        total += validator.score;
    }

    return Number(
        (total / validators.length).toFixed(2)
    );
}

/**
 * Reset metrics for one validator.
 */
resetValidator(address) {
    address = this.validateAddress(address);

    if (!this.metrics.has(address)) {
        return false;
    }

    const now = Date.now();

    this.metrics.set(address, {
        address,
        producedBlocks: 0,
        missedBlocks: 0,
        proposals: 0,
        votes: 0,
        successfulVotes: 0,
        failedVotes: 0,
        uptime: 100,
        latency: 0,
        score: 100,
        lastBlockAt: null,
        createdAt: now,
        updatedAt: now
    });

    this.emit("performance.validator.reset", {
        address,
        timestamp: now
    });

    return true;
}

/**
 * Return performance statistics.
 */
statistics() {
    const ranking = this.ranking();

    return {
        validators: this.metrics.size,

        networkScore: this.networkScore(),

        topValidator:
            ranking[0]?.address || null,

        totalProducedBlocks:
            this.stats.producedBlocks,

        totalMissedBlocks:
            this.stats.missedBlocks,

        totalVotes:
            this.stats.votes,

        successfulVotes:
            this.stats.successfulVotes,

        failedVotes:
            this.stats.failedVotes,

        eligibleValidators:
            this.eligibleValidators().length
    };
}

/**
 * Return engine health.
 */
health() {
    return {
        online: true,
        validators: this.metrics.size,
        networkScore: this.networkScore(),
        timestamp: Date.now()
    };
}

}

PerformanceEngine.VERSION = "4.2.0";

module.exports = PerformanceEngine;
