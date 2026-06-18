"use strict";

/*
====================================================
BXS NETWORK
SLASHING ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class SlashingEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.validators =
            options.validators;

        this.config =
            options.config;

        this.history =
            new Map();

    }

    /*
    ==========================================
    RECORD VIOLATION
    ==========================================
    */

    recordViolation(
        address,
        type,
        details = {}
    ) {

        const violation = {

            id:

                `${address}:${Date.now()}`,

            validator:
                address,

            type,

            details,

            timestamp:
                Date.now()

        };

        if (

            !this.history.has(
                address
            )

        ) {

            this.history.set(
                address,
                []
            );

        }

        this.history.get(
            address
        ).push(
            violation
        );

        return violation;

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    slash(
        address,
        reason,
        percentage = 1
    ) {

        const validator =

            this.validators.get(
                address
            );

        if (!validator) {

            throw new Error(
                "Validator not found"
            );

        }

        const currentStake =

            BigInt(
                validator.stake
            );

        const slashAmount =

            (
                currentStake *

                BigInt(
                    percentage
                )

            ) /

            100n;

        validator.stake =

            (
                currentStake -
                slashAmount
            ).toString();

        validator.votingPower =
            validator.stake;

        validator.updatedAt =
            Date.now();

        const violation =

            this.recordViolation(

                address,

                reason,

                {

                    percentage,

                    amount:

                        slashAmount
                            .toString()

                }

            );

        this.emit(
            "validator.slashed",
            violation
        );

        return violation;

    }

    /*
    ==========================================
    DOUBLE SIGN
    ==========================================
    */

    doubleSign(
        address
    ) {

        return this.slash(

            address,

            "DOUBLE_SIGN",

            5

        );

    }

    /*
    ==========================================
    INVALID BLOCK
    ==========================================
    */

    invalidBlock(
        address
    ) {

        return this.slash(

            address,

            "INVALID_BLOCK",

            3

        );

    }

    /*
    ==========================================
    INVALID VOTE
    ==========================================
    */

    invalidVote(
        address
    ) {

        return this.slash(

            address,

            "INVALID_VOTE",

            2

        );

    }

    /*
    ==========================================
    DOWNTIME
    ==========================================
    */

    downtime(
        address
    ) {

        return this.slash(

            address,

            "DOWNTIME",

            1

        );

    }

    /*
    ==========================================
    JAIL
    ==========================================
    */

    jail(
        address,
        reason
    ) {

        const validator =

            this.validators.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.jailed =
            true;

        validator.status =
            "JAILED";

        validator.jailReason =
            reason;

        validator.updatedAt =
            Date.now();

        this.emit(
            "validator.jailed",
            validator
        );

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

            this.validators.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.jailed =
            false;

        validator.status =
            "ACTIVE";

        delete validator.jailReason;

        validator.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    historyOf(
        address
    ) {

        return this.history.get(
            address
        ) || [];

    }

    /*
    ==========================================
    TOTAL VIOLATIONS
    ==========================================
    */

    violationsCount(
        address
    ) {

        return this.historyOf(
            address
        ).length;

    }

    /*
    ==========================================
    AUTO ESCALATION
    ==========================================
    */

    evaluate(
        address
    ) {

        const count =

            this.violationsCount(
                address
            );

        if (
            count >= 10
        ) {

            this.jail(
                address,
                "EXCESSIVE_VIOLATIONS"
            );
        }

        return count;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        let total = 0;

        for (

            const violations

            of

            this.history.values()

        ) {

            total +=
                violations.length;

        }

        return {

            validators:

                this.history.size,

            violations:
                total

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

            trackedValidators:

                this.history.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = SlashingEngine;
