"use strict";

/*
=====================================================
BXS NETWORK
CONSENSUS VOTING ENGINE
Version: 2.0.0
=====================================================
*/

const crypto = require("crypto");

class BXVotingEngine {

    constructor(config = {}) {

        this.config = {

            quorumRatio:
                config.quorumRatio || 0.67,

            voteTimeout:
                config.voteTimeout || 30000

        };

        this.roundVotes = new Map();

        this.statistics = {

            totalVotes: 0,
            approvedBlocks: 0,
            rejectedBlocks: 0,
            missedVotes: 0

        };

    }

    /* =====================================================
       CREATE ROUND
    ===================================================== */

    createRound(roundId) {

        if (

            !this.roundVotes.has(
                roundId
            )

        ) {

            this.roundVotes.set(

                roundId,

                new Map()

            );

        }

        return true;

    }

    /* =====================================================
       CAST VOTE
    ===================================================== */

    castVote({

        roundId,
        validatorId,
        blockHash,
        vote,
        signature

    }) {

        this.createRound(
            roundId
        );

        const votes =
            this.roundVotes.get(
                roundId
            );

        votes.set(

            validatorId,

            {

                validatorId,
                blockHash,
                vote,
                signature,
                timestamp:
                    Date.now()

            }

        );

        this.statistics.totalVotes++;

        return true;

    }

    /* =====================================================
       GET ROUND VOTES
    ===================================================== */

    getVotes(roundId) {

        const votes =
            this.roundVotes.get(
                roundId
            );

        if (!votes)
            return [];

        return [...votes.values()];

    }

    /* =====================================================
       VALIDATE SIGNATURE
    ===================================================== */

    validateVote(vote) {

        if (

            !vote.signature ||
            vote.signature.length < 64

        ) {

            return false;

        }

        return true;

    }

    /* =====================================================
       QUORUM
    ===================================================== */

    calculateQuorum(

        totalValidators

    ) {

        return Math.floor(

            totalValidators *
            this.config.quorumRatio

        ) + 1;

    }

    /* =====================================================
       COUNT
    ===================================================== */

    countVotes(

        roundId,

        blockHash

    ) {

        const votes =
            this.getVotes(
                roundId
            );

        let yes = 0;
        let no = 0;

        for (const vote of votes) {

            if (

                vote.blockHash !==
                blockHash

            ) {

                continue;

            }

            if (

                vote.vote === true

            ) {

                yes++;

            } else {

                no++;

            }

        }

        return {

            yes,
            no,
            total:
                yes + no

        };

    }

    /* =====================================================
       QUORUM CHECK
    ===================================================== */

    hasQuorum({

        roundId,
        blockHash,
        validators

    }) {

        const count =
            this.countVotes(

                roundId,

                blockHash

            );

        const required =
            this.calculateQuorum(

                validators.length

            );

        return {

            approved:
                count.yes >= required,

            required,

            votes:
                count

        };

    }

    /* =====================================================
       PROCESS
    ===================================================== */

    async process({

        block,

        validators,

        roundId

    }) {

        const result =
            this.hasQuorum({

                roundId,

                blockHash:
                    block.hash,

                validators

            });

        if (

            result.approved

        ) {

            this.statistics
                .approvedBlocks++;

        } else {

            this.statistics
                .rejectedBlocks++;

        }

        return result;

    }

    /* =====================================================
       MISSED VOTES
    ===================================================== */

    detectMissedVotes({

        roundId,

        validators

    }) {

        const votes =
            this.getVotes(
                roundId
            );

        const voted =
            new Set(

                votes.map(

                    vote =>
                        vote.validatorId

                )

            );

        const missed =

            validators.filter(

                validator =>

                    !voted.has(
                        validator.id
                    )

            );

        this.statistics
            .missedVotes +=

            missed.length;

        return missed;

    }

    /* =====================================================
       PENALTY REPORT
    ===================================================== */

    penaltyReport({

        roundId,

        validators

    }) {

        const missed =
            this.detectMissedVotes({

                roundId,

                validators

            });

        return missed.map(

            validator => ({

                validatorId:
                    validator.id,

                reason:
                    "MISSED_VOTE"

            })

        );

    }

    /* =====================================================
       CLEAR ROUND
    ===================================================== */

    clearRound(roundId) {

        this.roundVotes.delete(
            roundId
        );

    }

    /* =====================================================
       HASH
    ===================================================== */

    voteHash(payload) {

        return crypto
            .createHash("sha256")
            .update(

                JSON.stringify(
                    payload
                )

            )
            .digest("hex");

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {

            activeRounds:
                this.roundVotes.size,

            timeout:
                this.config
                    .voteTimeout

        };

    }

    /* =====================================================
       STATS
    ===================================================== */

    statisticsReport() {

        return {

            ...this.statistics,

            activeRounds:
                this.roundVotes.size

        };

    }

}

module.exports =
    new BXVotingEngine();
