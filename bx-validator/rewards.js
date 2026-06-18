"use strict";

/*
====================================================
BXS NETWORK
REWARDS ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class RewardsEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.validators =
            options.validators;

        this.staking =
            options.staking;

        this.treasury =
            options.treasury;

        this.accounts =
            options.accounts;

        this.config =
            options.config;

        this.history =
            new Map();

    }

    /*
    ==========================================
    CONFIG
    ==========================================
    */

    rewardConfig() {

        return (

            this.config?.REWARDS ||

            {

                BLOCK_REWARD:
                    "100000000000",

                VALIDATOR_SHARE:
                    85,

                DELEGATOR_SHARE:
                    10,

                TREASURY_SHARE:
                    5

            }

        );

    }

    /*
    ==========================================
    BLOCK REWARD
    ==========================================
    */

    calculateBlockReward() {

        return BigInt(

            this.rewardConfig()
                .BLOCK_REWARD

        );

    }

    /*
    ==========================================
    DISTRIBUTE
    ==========================================
    */

    async distribute(
        validatorAddress,
        block
    ) {

        const reward =

            this.calculateBlockReward();

        const config =
            this.rewardConfig();

        const validatorPart =

            reward *

            BigInt(
                config.VALIDATOR_SHARE
            ) /

            100n;

        const delegatorPart =

            reward *

            BigInt(
                config.DELEGATOR_SHARE
            ) /

            100n;

        const treasuryPart =

            reward *

            BigInt(
                config.TREASURY_SHARE
            ) /

            100n;

        await this.rewardValidator(

            validatorAddress,

            validatorPart

        );

        await this.rewardDelegators(

            validatorAddress,

            delegatorPart

        );

        await this.rewardTreasury(

            treasuryPart

        );

        const entry = {

            validator:
                validatorAddress,

            blockHeight:
                block.height,

            reward:
                reward.toString(),

            validatorReward:
                validatorPart.toString(),

            delegatorReward:
                delegatorPart.toString(),

            treasuryReward:
                treasuryPart.toString(),

            timestamp:
                Date.now()

        };

        this.record(entry);

        this.emit(
            "reward.distributed",
            entry
        );

        return entry;

    }

    /*
    ==========================================
    VALIDATOR REWARD
    ==========================================
    */

    async rewardValidator(
        address,
        amount
    ) {

        const validator =

            this.validators.get(
                address
            );

        if (!validator) {

            return false;

        }

        this.accounts.credit(

            address,

            amount.toString()

        );

        return true;

    }

    /*
    ==========================================
    DELEGATORS REWARD
    ==========================================
    */

    async rewardDelegators(
        validator,
        amount
    ) {

        const delegations =

            this.staking
                .validatorDelegations(
                    validator
                );

        if (

            !delegations ||

            delegations.length === 0

        ) {

            return false;

        }

        let totalStake = 0n;

        for (

            const delegation

            of

            delegations

        ) {

            totalStake += BigInt(
                delegation.amount
            );

        }

        if (
            totalStake === 0n
        ) {

            return false;

        }

        for (

            const delegation

            of

            delegations

        ) {

            const share =

                BigInt(
                    delegation.amount
                ) *

                amount /

                totalStake;

            this.accounts.credit(

                delegation.delegator,

                share.toString()

            );

        }

        return true;

    }

    /*
    ==========================================
    TREASURY REWARD
    ==========================================
    */

    async rewardTreasury(
        amount
    ) {

        if (
            !this.treasury
        ) {

            return false;

        }

        this.treasury.credit(

            "TREASURY_REWARDS",

            amount.toString()

        );

        return true;

    }

    /*
    ==========================================
    EPOCH REWARD
    ==========================================
    */

    async distributeEpoch(
        validators
    ) {

        const results = [];

        for (

            const validator

            of

            validators

        ) {

            results.push(

                await this.rewardValidator(

                    validator.address,

                    this.calculateBlockReward()

                )

            );

        }

        return results;

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    record(
        reward
    ) {

        const key =

            `${reward.blockHeight}`;

        this.history.set(
            key,
            reward
        );

        return reward;

    }

    rewardByHeight(
        height
    ) {

        return this.history.get(
            String(height)
        );

    }

    rewardsHistory() {

        return Array.from(

            this.history.values()

        );

    }

    /*
    ==========================================
    TOTAL DISTRIBUTED
    ==========================================
    */

    totalDistributed() {

        let total = 0n;

        for (

            const reward

            of

            this.history.values()

        ) {

            total += BigInt(
                reward.reward
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            rewards:

                this.history.size,

            totalDistributed:

                this.totalDistributed()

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

            distributed:

                this.totalDistributed(),

            rewards:

                this.history.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    RewardsEngine;
