"use strict";

/*
====================================================
BXS NETWORK
VALIDATOR INDEX ENGINE
Version: 3.0.0
====================================================
*/

class ValidatorsIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.validators =
            new Map();

        this.ranking = [];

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
    INDEX
    ==========================================
    */

    async index(
        address,
        block = null
    ) {

        if (!address) {

            return false;

        }

        let validator =
            this.validators.get(
                address
            );

        if (!validator) {

            validator =
                this.createValidator(
                    address
                );

            this.validators.set(
                address,
                validator
            );

            this.metrics.indexed++;

        }

        if (block) {

            this.applyBlock(
                validator,
                block
            );

        }

        validator.updatedAt =
            Date.now();

        await this.persist(
            validator
        );

        await this.updateRanking();

        return validator;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    createValidator(
        address
    ) {

        return {

            address,

            name: null,

            status:
                "ACTIVE",

            stake:
                "0",

            selfStake:
                "0",

            delegatedStake:
                "0",

            votingPower:
                0,

            commission:
                0,

            rewards:
                "0",

            producedBlocks: 0,

            missedBlocks: 0,

            slashes: 0,

            uptime: 100,

            jailed: false,

            lastBlock: null,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

    }

    /*
    ==========================================
    APPLY BLOCK
    ==========================================
    */

    applyBlock(
        validator,
        block
    ) {

        validator.producedBlocks++;

        validator.lastBlock =
            block.height;

        validator.updatedAt =
            Date.now();

        this.metrics.totalBlocks++;

    }

    /*
    ==========================================
    STAKE
    ==========================================
    */

    updateStake(
        address,
        amount
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.stake =
            String(amount);

        validator.votingPower =
            Number(amount);

        return true;

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    addReward(
        address,
        reward
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.rewards = (

            BigInt(
                validator.rewards
            ) +

            BigInt(
                reward
            )

        ).toString();

        this.metrics.totalRewards +=

            BigInt(
                reward
            );

        return true;

    }

    /*
    ==========================================
    MISSED BLOCK
    ==========================================
    */

    missedBlock(
        address
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.missedBlocks++;

        const total =

            validator.producedBlocks +

            validator.missedBlocks;

        validator.uptime =

            total === 0

                ? 100

                : Number(

                    (

                        validator.producedBlocks *

                        100 /

                        total

                    ).toFixed(2)

                );

        return true;

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    slash(
        address
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.slashes++;

        return true;

    }

    /*
    ==========================================
    JAIL
    ==========================================
    */

    jail(
        address
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.jailed =
            true;

        validator.status =
            "JAILED";

        this.metrics.jailed++;

        return true;

    }

    /*
    ==========================================
    UNJAIL
    ==========================================
    */

    unjail(
        address
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.jailed =
            false;

        validator.status =
            "ACTIVE";

        if (

            this.metrics.jailed > 0

        ) {

            this.metrics.jailed--;

        }

        return true;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(
        address
    ) {

        return this.validators.get(
            address
        ) || null;

    }

    exists(
        address
    ) {

        return this.validators.has(
            address
        );

    }

    /*
    ==========================================
    RANKING
    ==========================================
    */

    async updateRanking() {

        this.ranking =

            Array.from(

                this.validators.values()

            )

            .sort(

                (a, b) =>

                    BigInt(
                        b.stake
                    ) >

                    BigInt(
                        a.stake
                    )

                        ? 1

                        : -1

            );

    }

    topValidators(
        limit = 100
    ) {

        return this.ranking.slice(
            0,
            limit
        );

    }

    activeValidators() {

        return Array.from(

            this.validators.values()

        )

        .filter(

            validator =>

                !validator.jailed

        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        validator
    ) {

        if (
            !this.storage
        ) {

            return;
        }

        await this.storage.set(

            `validator:${validator.address}`,

            validator

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (
            !this.cache
        ) {

            return;
        }

        await this.cache.set(

            "validators.top",

            this.topValidators()

        );

        await this.cache.set(

            "validators.active",

            this.activeValidators()

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        keyword =
            keyword.toLowerCase();

        return Array.from(

            this.validators.values()

        )

        .filter(

            validator =>

                validator.address

                    .toLowerCase()

                    .includes(
                        keyword
                    )

                ||

                (

                    validator.name &&

                    validator.name

                        .toLowerCase()

                        .includes(
                            keyword
                        )

                )

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        address
    ) {

        return this.validators.delete(
            address
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        let totalStake = 0n;

        for (

            const validator

            of

            this.validators.values()

        ) {

            totalStake +=

                BigInt(
                    validator.stake
                );

        }

        this.metrics.totalStake =
            totalStake;

        return {

            validators:
                this.validators.size,

            active:

                this.activeValidators()
                    .length,

            jailed:
                this.metrics.jailed,

            totalStake:
                totalStake.toString(),

            totalRewards:
                this.metrics
                    .totalRewards
                    .toString(),

            producedBlocks:
                this.metrics
                    .totalBlocks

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
                this.validators.size,

            active:

                this.activeValidators()
                    .length,

            jailed:
                this.metrics.jailed,

            timestamp:
                Date.now()

        };

    }

}

module.exports = ValidatorsIndex;
