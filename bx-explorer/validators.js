"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - VALIDATORS ENGINE
Version: 3.0.0
====================================================
*/

class ValidatorsExplorer {

    constructor(options = {}) {

        this.indexer =
            options.indexer;

        this.cache =
            options.cache;

        this.storage =
            options.storage;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async get(address) {

        if (!address) {

            return null;

        }

        if (

            this.cache

        ) {

            const cached =

                await this.cache.get(

                    `validator:${address}`

                );

            if (cached) {

                return cached;

            }

        }

        const validator =

            await this.indexer
                ?.validator(address);

        if (

            validator &&

            this.cache

        ) {

            await this.cache.set(

                `validator:${address}`,

                validator

            );

        }

        return validator || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(address) {

        return (

            await this.get(address)

        ) !== null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list(limit = 100) {

        return await this.indexer
            ?.validators(limit)

            || [];

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    async active(limit = 100) {

        return await this.indexer
            ?.activeValidators(limit)

            || [];

    }

    /*
    ==========================================
    JAILED
    ==========================================
    */

    async jailed(limit = 100) {

        return await this.indexer
            ?.jailedValidators(limit)

            || [];

    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    async top(limit = 50) {

        return await this.indexer
            ?.topValidators(limit)

            || [];

    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    async blocks(

        address,

        limit = 50

    ) {

        return await this.indexer
            ?.validatorBlocks(

                address,

                limit

            )

            || [];

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async rewards(address) {

        return await this.indexer
            ?.validatorRewards(

                address

            )

            || {};

    }

    /*
    ==========================================
    DELEGATORS
    ==========================================
    */

    async delegators(

        address,

        limit = 100

    ) {

        return await this.indexer
            ?.validatorDelegators(

                address,

                limit

            )

            || [];

    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    async performance(address) {

        return await this.indexer
            ?.validatorPerformance(

                address

            )

            || {};

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(keyword) {

        return await this.indexer
            ?.searchValidators(

                keyword

            )

            || [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return await this.indexer
            ?.validatorStatistics()

            || {

                validators: 0,

                active: 0,

                jailed: 0,

                totalStake: "0",

                votingPower: "0"

            };

    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary(address) {

        const validator =

            await this.get(address);

        if (!validator) {

            return null;

        }

        return {

            address:
                validator.address,

            name:
                validator.name,

            status:
                validator.status,

            stake:
                validator.stake,

            votingPower:
                validator.votingPower,

            rewards:
                validator.rewards,

            uptime:
                validator.uptime,

            producedBlocks:
                validator.producedBlocks,

            missedBlocks:
                validator.missedBlocks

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

            service:
                "validators-explorer",

            timestamp:
                Date.now()

        };

    }

}

module.exports = ValidatorsExplorer;
