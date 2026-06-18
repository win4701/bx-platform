"use strict";

/*
====================================================
BXS NETWORK
VALIDATOR REGISTRY
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class ValidatorRegistry extends EventEmitter {

    constructor(options = {}) {

        super();

        this.validators =
            options.validators;

        this.config =
            options.config;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(
        validator
    ) {

        if (

            this.validators.exists(
                validator.address
            )

        ) {

            throw new Error(
                "Validator already exists"
            );

        }

        const result =

            this.validators.register(
                validator.address,
                validator
            );

        this.emit(
            "validator.registered",
            result
        );

        return result;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(
        address
    ) {

        const validator =
            this.validators.get(
                address
            );

        if (!validator) {

            return false;

        }

        this.validators.validators.delete(
            address
        );

        this.emit(
            "validator.removed",
            address
        );

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        address
    ) {

        return this.validators.get(
            address
        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        address
    ) {

        return this.validators.exists(
            address
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return this.validators.list();

    }

    /*
    ==========================================
    ACTIVE VALIDATORS
    ==========================================
    */

    activeValidators() {

        return this.validators.active();

    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    topValidators(
        limit =
            this.config?.CONSENSUS
                ?.MAX_VALIDATORS || 101
    ) {

        return this.validators.top(
            limit
        );

    }

    /*
    ==========================================
    VALIDATOR STATUS
    ==========================================
    */

    status(
        address
    ) {

        const validator =
            this.get(address);

        return validator
            ? validator.status
            : null;

    }

    /*
    ==========================================
    ACTIVE SET
    ==========================================
    */

    activeSet() {

        return this.topValidators(
            this.config?.CONSENSUS
                ?.MAX_VALIDATORS || 101
        )

        .filter(

            validator =>

                validator.status ===
                "ACTIVE" &&

                !validator.jailed

        );

    }

    /*
    ==========================================
    VOTING POWER
    ==========================================
    */

    totalVotingPower() {

        let total = 0n;

        for (

            const validator

            of

            this.activeSet()

        ) {

            total += BigInt(
                validator.votingPower
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    FIND BY STATUS
    ==========================================
    */

    byStatus(
        status
    ) {

        return this.list().filter(

            validator =>

                validator.status ===
                status

        );

    }

    /*
    ==========================================
    FIND JAILED
    ==========================================
    */

    jailed() {

        return this.list().filter(

            validator =>

                validator.jailed

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.list().length;

    }

    /*
    ==========================================
    NETWORK SECURITY
    ==========================================
    */

    nakamotoCoefficient() {

        const validators =

            this.activeSet()

            .sort(

                (a, b) =>

                    Number(

                        BigInt(
                            b.votingPower
                        ) -

                        BigInt(
                            a.votingPower
                        )

                    )

            );

        const total =

            BigInt(
                this.totalVotingPower()
            );

        let accumulated = 0n;

        let count = 0;

        for (

            const validator

            of validators

        ) {

            accumulated += BigInt(
                validator.votingPower
            );

            count++;

            if (

                accumulated * 3n >=
                total

            ) {

                return count;

            }

        }

        return count;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            validators:
                this.count(),

            active:
                this.activeValidators()
                    .length,

            jailed:
                this.jailed()
                    .length,

            votingPower:
                this.totalVotingPower(),

            nakamoto:

                this.nakamotoCoefficient()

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
                this.count(),

            active:
                this.activeValidators()
                    .length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = ValidatorRegistry;
