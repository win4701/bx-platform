"use strict";

/*
=====================================================
BXS NETWORK
BLOCK PROPOSER ENGINE
Version: 2.0.0
=====================================================
*/

class BXProposerEngine {

    constructor(config = {}) {

        this.config = {

            minimumStake:
                config.minimumStake || 10000,

            uptimeWeight:
                config.uptimeWeight || 0.30,

            stakeWeight:
                config.stakeWeight || 0.40,

            reputationWeight:
                config.reputationWeight || 0.20,

            rotationWeight:
                config.rotationWeight || 0.10

        };

        this.lastProposers = [];

    }

    /* =====================================================
       SELECT PROPOSER
    ===================================================== */

    async select(validators = [], round = 0) {

        const eligible =
            this.getEligibleValidators(
                validators
            );

        if (!eligible.length) {

            throw new Error(
                "No eligible validators"
            );

        }

        const scored =
            eligible.map(

                validator => ({

                    ...validator,

                    score:
                        this.calculateScore(
                            validator,
                            round
                        )

                })

            );

        scored.sort(

            (a, b) =>

                b.score -
                a.score

        );

        const proposer =
            scored[0];

        this.recordSelection(
            proposer.id
        );

        return proposer;

    }

    /* =====================================================
       ELIGIBLE VALIDATORS
    ===================================================== */

    getEligibleValidators(validators) {

        return validators.filter(

            validator =>

                validator.active === true &&

                validator.stake >=
                this.config.minimumStake &&

                !validator.slashed

        );

    }

    /* =====================================================
       SCORE
    ===================================================== */

    calculateScore(

        validator,
        round

    ) {

        const stakeScore =

            Number(
                validator.stake || 0
            ) *
            this.config.stakeWeight;

        const uptimeScore =

            Number(
                validator.uptime || 0
            ) *
            this.config.uptimeWeight;

        const reputationScore =

            Number(
                validator.reputation || 0
            ) *
            this.config.reputationWeight;

        const rotationScore =

            this.rotationBonus(
                validator.id
            ) *
            this.config.rotationWeight;

        return (

            stakeScore +

            uptimeScore +

            reputationScore +

            rotationScore

        );

    }

    /* =====================================================
       ROTATION BONUS
    ===================================================== */

    rotationBonus(id) {

        const recent =
            this.lastProposers.includes(
                id
            );

        return recent ? 0 : 100;

    }

    /* =====================================================
       RECORD
    ===================================================== */

    recordSelection(id) {

        this.lastProposers.push(id);

        if (

            this.lastProposers.length >
            100

        ) {

            this.lastProposers.shift();

        }

    }

    /* =====================================================
       FALLBACK
    ===================================================== */

    fallback(validators = []) {

        const active =
            validators.filter(

                v => v.active

            );

        if (!active.length)
            return null;

        return active[
            Math.floor(
                Math.random() *
                active.length
            )
        ];

    }

    /* =====================================================
       MISSED BLOCKS
    ===================================================== */

    penalizeMissedBlock(

        validator

    ) {

        validator.missedBlocks =

            (validator.missedBlocks || 0) + 1;

        validator.reputation =

            Math.max(

                0,

                (validator.reputation || 0) - 5

            );

        return validator;

    }

    /* =====================================================
       SUCCESSFUL BLOCK
    ===================================================== */

    rewardBlock(

        validator

    ) {

        validator.producedBlocks =

            (validator.producedBlocks || 0) + 1;

        validator.reputation =

            Math.min(

                100,

                (validator.reputation || 0) + 1

            );

        return validator;

    }

    /* =====================================================
       CURRENT LEADER
    ===================================================== */

    getLeader(validators = []) {

        const eligible =
            this.getEligibleValidators(
                validators
            );

        if (!eligible.length)
            return null;

        return eligible.sort(

            (a, b) =>

                this.calculateScore(b) -

                this.calculateScore(a)

        )[0];

    }

    /* =====================================================
       TOP VALIDATORS
    ===================================================== */

    topValidators(

        validators = [],

        limit = 10

    ) {

        return validators

            .map(v => ({

                ...v,

                score:
                    this.calculateScore(v)

            }))

            .sort(

                (a, b) =>

                    b.score -
                    a.score

            )

            .slice(0, limit);

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health(validators = []) {

        const active =
            validators.filter(

                v => v.active

            ).length;

        return {

            validators:
                validators.length,

            active,

            inactive:
                validators.length -
                active

        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics(validators = []) {

        return {

            totalValidators:
                validators.length,

            activeValidators:

                validators.filter(

                    v => v.active

                ).length,

            totalStake:

                validators.reduce(

                    (sum, v) =>

                        sum +
                        Number(
                            v.stake || 0
                        ),

                    0

                )

        };

    }

}

module.exports =
    new BXProposerEngine();
