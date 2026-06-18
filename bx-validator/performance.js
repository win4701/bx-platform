"use strict";

/*
====================================================
BXS NETWORK
VALIDATOR PERFORMANCE ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class PerformanceEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.validators =
            options.validators;

        this.config =
            options.config;

        this.metrics =
            new Map();

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    initializeValidator(
        address
    ) {

        if (
            this.metrics.has(address)
        ) {

            return this.metrics.get(
                address
            );

        }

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

            updatedAt:
                Date.now()

        };

        this.metrics.set(
            address,
            metric
        );

        return metric;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        address
    ) {

        return (

            this.metrics.get(
                address
            ) ||

            this.initializeValidator(
                address
            )

        );

    }

    /*
    ==========================================
    PRODUCED BLOCK
    ==========================================
    */

    recordProducedBlock(
        address,
        block = {}
    ) {

        const metric =
            this.get(address);

        metric.producedBlocks++;

        metric.lastBlockAt =
            Date.now();

        metric.updatedAt =
            Date.now();

        this.calculateScore(
            address
        );

        this.emit(
            "performance.block.produced",
            {
                address,
                height:
                    block.height
            }
        );

        return metric;

    }

    /*
    ==========================================
    MISSED BLOCK
    ==========================================
    */

    recordMissedBlock(
        address
    ) {

        const metric =
            this.get(address);

        metric.missedBlocks++;

        metric.updatedAt =
            Date.now();

        this.calculateScore(
            address
        );

        this.emit(
            "performance.block.missed",
            address
        );

        return metric;

    }

    /*
    ==========================================
    VOTES
    ==========================================
    */

    recordVote(
        address,
        success = true
    ) {

        const metric =
            this.get(address);

        metric.votes++;

        if (success) {

            metric.successfulVotes++;

        } else {

            metric.failedVotes++;

        }

        metric.updatedAt =
            Date.now();

        this.calculateScore(
            address
        );

        return metric;

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    recordLatency(
        address,
        latency
    ) {

        const metric =
            this.get(address);

        metric.latency =
            latency;

        metric.updatedAt =
            Date.now();

        this.calculateScore(
            address
        );

        return metric;

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    calculateUptime(
        address
    ) {

        const metric =
            this.get(address);

        const total =

            metric.producedBlocks +

            metric.missedBlocks;

        if (total === 0) {

            return 100;
        }

        metric.uptime =

            Number(

                (
                    metric.producedBlocks *
                    100
                ) / total

            );

        return metric.uptime;

    }

    /*
    ==========================================
    PERFORMANCE SCORE
    ==========================================
    */

    calculateScore(
        address
    ) {

        const metric =
            this.get(address);

        const uptime =

            this.calculateUptime(
                address
            );

        let score = uptime;

        score -=
            metric.failedVotes * 0.5;

        if (
            metric.latency > 0
        ) {

            score -= Math.min(
                metric.latency / 100,
                20
            );
        }

        metric.score =

            Math.max(
                0,
                Math.min(
                    100,
                    score
                )
            );

        return metric.score;

    }

    /*
    ==========================================
    SCORE
    ==========================================
    */

    score(
        address
    ) {

        return this.calculateScore(
            address
        );

    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    ranking() {

        return Array.from(

            this.metrics.values()

        )

        .sort(

            (a, b) =>

                b.score -
                a.score

        );

    }

    /*
    ==========================================
    TOP
    ==========================================
    */

    top(
        limit = 20
    ) {

        return this.ranking()
            .slice(
                0,
                limit
            );

    }

    /*
    ==========================================
    ELIGIBLE
    ==========================================
    */

    eligibleValidators(
        minScore = 70
    ) {

        return this.ranking()

            .filter(

                validator =>

                    validator.score >=
                    minScore

            );

    }

    /*
    ==========================================
    NETWORK SCORE
    ==========================================
    */

    networkScore() {

        const validators =

            Array.from(
                this.metrics.values()
            );

        if (
            validators.length === 0
        ) {

            return 100;
        }

        let total = 0;

        for (

            const validator

            of validators

        ) {

            total +=
                validator.score;

        }

        return Math.round(

            total /

            validators.length

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            validators:
                this.metrics.size,

            networkScore:
                this.networkScore(),

            topValidator:

                this.top(1)[0]
                    ?.address || null

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            validators:
                this.metrics.size,

            networkScore:
                this.networkScore(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = PerformanceEngine;
