"use strict";

/*
====================================================
BXS NETWORK
VALIDATORS STATE
Version: 1.0.0
====================================================
*/

class ValidatorsState {

    constructor() {

        this.validators =
            new Map();

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(
        address,
        options = {}
    ) {

        if (
            this.validators.has(
                address
            )
        ) {

            throw new Error(
                "Validator already exists"
            );

        }

        const validator = {

            address,

            stake:
                String(
                    options.stake || 0
                ),

            votingPower:
                String(
                    options.stake || 0
                ),

            commission:
                options.commission || 5,

            status:
                "ACTIVE",

            jailed:
                false,

            blocksProduced:
                0,

            missedBlocks:
                0,

            uptime:
                100,

            metadata:
                options.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.validators.set(
            address,
            validator
        );

        return validator;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        address
    ) {

        return this.validators.has(
            address
        );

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

            this.validators.get(
                address
            ) ||

            null

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.validators.values()

        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {

        return this.list().filter(

            validator =>

                validator.status ===
                "ACTIVE" &&

                !validator.jailed

        );

    }

    /*
    ==========================================
    UPDATE STAKE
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

            return null;

        }

        validator.stake =
            String(amount);

        validator.votingPower =
            String(amount);

        validator.updatedAt =
            Date.now();

        return validator;

    }

    /*
    ==========================================
    ADD STAKE
    ==========================================
    */

    addStake(
        address,
        amount
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return null;

        }

        validator.stake =

            (
                BigInt(
                    validator.stake
                ) +

                BigInt(
                    amount
                )

            ).toString();

        validator.votingPower =
            validator.stake;

        validator.updatedAt =
            Date.now();

        return validator;

    }

    /*
    ==========================================
    REMOVE STAKE
    ==========================================
    */

    removeStake(
        address,
        amount
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return null;

        }

        const current =

            BigInt(
                validator.stake
            );

        const remove =

            BigInt(
                amount
            );

        if (
            remove > current
        ) {

            throw new Error(
                "Insufficient stake"
            );

        }

        validator.stake =

            (
                current - remove
            ).toString();

        validator.votingPower =
            validator.stake;

        validator.updatedAt =
            Date.now();

        return validator;

    }

    /*
    ==========================================
    BLOCK PERFORMANCE
    ==========================================
    */

    producedBlock(
        address
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.blocksProduced++;

        validator.updatedAt =
            Date.now();

        return true;

    }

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

        validator.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    JAIL
    ==========================================
    */

    jail(
        address,
        reason = ""
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.jailed = true;

        validator.status =
            "JAILED";

        validator.jailReason =
            reason;

        validator.updatedAt =
            Date.now();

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

        validator.jailed = false;

        validator.status =
            "ACTIVE";

        delete validator.jailReason;

        validator.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    setStatus(
        address,
        status
    ) {

        const validator =
            this.get(
                address
            );

        if (!validator) {

            return false;

        }

        validator.status =
            status;

        validator.updatedAt =
            Date.now();

        return true;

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

            this.validators.values()

        ) {

            if (
                validator.jailed
            ) {

                continue;
            }

            total += BigInt(
                validator.votingPower
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    top(
        limit = 101
    ) {

        return this.list()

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

            )

            .slice(
                0,
                limit
            );

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return Array.from(

            this.validators.entries()

        );

    }

    restore(
        snapshot
    ) {

        this.validators =
            new Map(
                snapshot
            );

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            validators:
                this.validators.size,

            active:
                this.active().length,

            votingPower:
                this.totalVotingPower()

        };

    }

}

module.exports =
    ValidatorsState;
