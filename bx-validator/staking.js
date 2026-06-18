"use strict";

/*
====================================================
BXS NETWORK
STAKING ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class StakingEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.accounts =
            options.accounts;

        this.validators =
            options.validators;

        this.config =
            options.config;

        this.delegations =
            new Map();

        this.unbondings =
            new Map();

    }

    /*
    ==========================================
    VALIDATOR STAKE
    ==========================================
    */

    async stake(
        validatorAddress,
        amount
    ) {

        const validator =

            this.validators.get(
                validatorAddress
            );

        if (!validator) {

            throw new Error(
                "Validator not found"
            );

        }

        this.validators.addStake(

            validatorAddress,

            amount

        );

        this.emit(
            "stake.created",
            {
                validator:
                    validatorAddress,
                amount
            }
        );

        return validator;

    }

    /*
    ==========================================
    UNSTAKE
    ==========================================
    */

    async unstake(
        validatorAddress,
        amount
    ) {

        const validator =

            this.validators.get(
                validatorAddress
            );

        if (!validator) {

            throw new Error(
                "Validator not found"
            );

        }

        this.validators.removeStake(

            validatorAddress,

            amount

        );

        const unlockAt =

            Date.now() +

            (
                this.config
                    ?.VALIDATORS
                    ?.UNBONDING_PERIOD ||

                604800000
            );

        const id =

            `${validatorAddress}:${Date.now()}`;

        this.unbondings.set(
            id,
            {
                id,
                validator:
                    validatorAddress,
                amount:
                    String(amount),
                unlockAt
            }
        );

        return true;

    }

    /*
    ==========================================
    DELEGATION
    ==========================================
    */

    async delegate(
        delegator,
        validator,
        amount
    ) {

        const key =

            `${delegator}:${validator}`;

        const current =

            this.delegations.get(
                key
            ) ||

            {
                delegator,
                validator,
                amount: "0"
            };

        current.amount = (

            BigInt(
                current.amount
            ) +

            BigInt(amount)

        ).toString();

        this.delegations.set(
            key,
            current
        );

        this.validators.addStake(
            validator,
            amount
        );

        this.emit(
            "delegation.created",
            current
        );

        return current;

    }

    /*
    ==========================================
    UNDELEGATE
    ==========================================
    */

    async undelegate(
        delegator,
        validator,
        amount
    ) {

        const key =

            `${delegator}:${validator}`;

        const delegation =

            this.delegations.get(
                key
            );

        if (!delegation) {

            throw new Error(
                "Delegation not found"
            );

        }

        const current =

            BigInt(
                delegation.amount
            );

        const value =

            BigInt(amount);

        if (
            value > current
        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        delegation.amount = (

            current - value

        ).toString();

        this.validators.removeStake(
            validator,
            amount
        );

        return delegation;

    }

    /*
    ==========================================
    DELEGATIONS
    ==========================================
    */

    delegationsOf(
        delegator
    ) {

        return Array.from(

            this.delegations.values()

        ).filter(

            delegation =>

                delegation.delegator ===
                delegator

        );

    }

    validatorDelegations(
        validator
    ) {

        return Array.from(

            this.delegations.values()

        ).filter(

            delegation =>

                delegation.validator ===
                validator

        );

    }

    /*
    ==========================================
    VOTING POWER
    ==========================================
    */

    votingPower(
        validator
    ) {

        const record =

            this.validators.get(
                validator
            );

        if (!record) {

            return "0";

        }

        return record.votingPower;

    }

    /*
    ==========================================
    UNBONDINGS
    ==========================================
    */

    pendingUnbondings() {

        return Array.from(

            this.unbondings.values()

        );

    }

    releasableUnbondings() {

        const now =
            Date.now();

        return this.pendingUnbondings()

            .filter(

                record =>

                    record.unlockAt <=
                    now

            );

    }

    /*
    ==========================================
    TOTAL STAKED
    ==========================================
    */

    totalStaked() {

        let total = 0n;

        for (

            const validator

            of

            this.validators.list()

        ) {

            total += BigInt(
                validator.stake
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

            validators:

                this.validators.list()
                    .length,

            delegations:

                this.delegations.size,

            unbondings:

                this.unbondings.size,

            totalStaked:

                this.totalStaked()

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

            totalStaked:

                this.totalStaked(),

            delegations:

                this.delegations.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = StakingEngine;
