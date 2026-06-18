"use strict";

/*
====================================================
BXS NETWORK
VALIDATOR ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class ValidatorEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.registry =
            options.registry;

        this.staking =
            options.staking;

        this.slashing =
            options.slashing;

        this.rewards =
            options.rewards;

        this.performance =
            options.performance;

        this.consensus =
            options.consensus;

        this.config =
            options.config;

        this.running = false;

    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    async start() {

        if (this.running) {

            return true;

        }

        this.running = true;

        this.emit(
            "validator.started"
        );

        return true;

    }

    async stop() {

        if (!this.running) {

            return true;

        }

        this.running = false;

        this.emit(
            "validator.stopped"
        );

        return true;

    }

    isRunning() {

        return this.running;

    }

    /*
    ==========================================
    REGISTRY
    ==========================================
    */

    async register(
        validator
    ) {

        const result =

            await this.registry
                .register(
                    validator
                );

        this.emit(
            "validator.registered",
            result
        );

        return result;

    }

    async remove(
        address
    ) {

        return this.registry.remove(
            address
        );

    }

    async get(
        address
    ) {

        return this.registry.get(
            address
        );

    }

    async list() {

        return this.registry.list();

    }

    /*
    ==========================================
    STAKING
    ==========================================
    */

    async stake(
        address,
        amount
    ) {

        return this.staking.stake(
            address,
            amount
        );

    }

    async unstake(
        address,
        amount
    ) {

        return this.staking.unstake(
            address,
            amount
        );

    }

    async delegation(
        delegator,
        validator,
        amount
    ) {

        return this.staking.delegate(

            delegator,

            validator,

            amount

        );

    }

    /*
    ==========================================
    CONSENSUS
    ==========================================
    */

    async proposeBlock(
        validator,
        block
    ) {

        if (!this.running) {

            throw new Error(
                "Validator engine stopped"
            );

        }

        return this.consensus
            .proposeBlock(
                validator,
                block
            );

    }

    async vote(
        validator,
        proposal
    ) {

        return this.consensus.vote(
            validator,
            proposal
        );

    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    async recordProducedBlock(
        address,
        block
    ) {

        return this.performance
            .recordProducedBlock(
                address,
                block
            );

    }

    async recordMissedBlock(
        address
    ) {

        return this.performance
            .recordMissedBlock(
                address
            );

    }

    async score(
        address
    ) {

        return this.performance
            .score(
                address
            );

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async distributeRewards(
        block
    ) {

        return this.rewards
            .distribute(
                block
            );

    }

    async validatorReward(
        address
    ) {

        return this.rewards
            .validatorReward(
                address
            );

    }

    /*
    ==========================================
    SLASHING
    ==========================================
    */

    async slash(
        address,
        reason
    ) {

        const result =

            await this.slashing
                .slash(
                    address,
                    reason
                );

        this.emit(
            "validator.slashed",
            result
        );

        return result;

    }

    async jail(
        address,
        reason
    ) {

        return this.slashing.jail(
            address,
            reason
        );

    }

    async unjail(
        address
    ) {

        return this.slashing.unjail(
            address
        );

    }

    /*
    ==========================================
    ACTIVE SET
    ==========================================
    */

    async activeValidators() {

        return this.registry
            .activeValidators();

    }

    async topValidators() {

        return this.registry
            .topValidators(

                this.config
                    ?.CONSENSUS
                    ?.MAX_VALIDATORS || 101

            );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            online:
                this.running,

            validators:

                await this.registry
                    .count(),

            active:

                (
                    await this
                        .activeValidators()
                ).length,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            registry:

                await this.registry
                    .statistics(),

            staking:

                await this.staking
                    .statistics(),

            rewards:

                await this.rewards
                    .statistics(),

            slashing:

                await this.slashing
                    .statistics(),

            performance:

                await this.performance
                    .statistics()

        };

    }

}

module.exports = ValidatorEngine;
