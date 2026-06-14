"use strict";

/*
=====================================================
BXS NETWORK
CONSENSUS ENGINE
Version: 2.0.0
=====================================================
*/

const EventEmitter = require("events");

class BXConsensus extends EventEmitter {

    constructor(options = {}) {

        super();

        this.state = "IDLE";

        this.round = 0;

        this.epoch = 1;

        this.currentBlock = null;

        this.currentProposer = null;

        this.validators = [];

        this.startedAt = null;

        this.statistics = {

            rounds: 0,
            finalizedBlocks: 0,
            rejectedBlocks: 0,
            failedRounds: 0

        };

    }

    /* =====================================================
       INITIALIZATION
    ===================================================== */

    initialize({

        proposer,

        voting,

        finality,

        mempool

    }) {

        this.proposer =
            proposer;

        this.voting =
            voting;

        this.finality =
            finality;

        this.mempool =
            mempool;

        return true;

    }

    /* =====================================================
       VALIDATORS
    ===================================================== */

    setValidators(validators = []) {

        this.validators =
            validators;

    }

    getValidators() {

        return this.validators;

    }

    validatorCount() {

        return this.validators.length;

    }

    /* =====================================================
       START CONSENSUS
    ===================================================== */

    async start() {

        if (
            this.state !== "IDLE"
        ) {

            return false;

        }

        this.state = "RUNNING";

        this.startedAt =
            Date.now();

        this.emit(
            "consensus:started"
        );

        return true;

    }

    /* =====================================================
       STOP CONSENSUS
    ===================================================== */

    async stop() {

        this.state = "STOPPED";

        this.emit(
            "consensus:stopped"
        );

        return true;

    }

    /* =====================================================
       ROUND
    ===================================================== */

    async startRound() {

        if (
            this.state !== "RUNNING"
        ) {

            throw new Error(
                "Consensus not running"
            );

        }

        this.round++;

        this.statistics.rounds++;

        this.emit(

            "round:started",

            {
                round: this.round,
                epoch: this.epoch
            }

        );

        return this.round;

    }

    /* =====================================================
       SELECT PROPOSER
    ===================================================== */

    async selectProposer() {

        this.currentProposer =

            await this.proposer.select(

                this.validators,

                this.round

            );

        this.emit(

            "proposer:selected",

            this.currentProposer

        );

        return this.currentProposer;

    }

    /* =====================================================
       CREATE BLOCK
    ===================================================== */

    async createBlock() {

        const transactions =

            this.mempool
                .selectForBlock(
                    1000
                );

        const block = {

            height:
                this.round,

            epoch:
                this.epoch,

            proposer:
                this.currentProposer,

            timestamp:
                Date.now(),

            transactions

        };

        this.currentBlock =
            block;

        this.emit(
            "block:proposed",
            block
        );

        return block;

    }

    /* =====================================================
       VOTING
    ===================================================== */

    async vote() {

        const result =

            await this.voting.process({

                block:
                    this.currentBlock,

                validators:
                    this.validators

            });

        this.emit(

            "block:voted",

            result

        );

        return result;

    }

    /* =====================================================
       FINALITY
    ===================================================== */

    async finalize(voteResult) {

        const finalized =

            await this.finality.commit({

                block:
                    this.currentBlock,

                votes:
                    voteResult

            });

        if (finalized) {

            this.statistics
                .finalizedBlocks++;

            this.emit(

                "block:finalized",

                this.currentBlock

            );

        }

        return finalized;

    }

    /* =====================================================
       REJECT BLOCK
    ===================================================== */

    rejectBlock(reason) {

        this.statistics
            .rejectedBlocks++;

        this.emit(

            "block:rejected",

            {
                reason,
                block:
                    this.currentBlock
            }

        );

    }

    /* =====================================================
       COMPLETE ROUND
    ===================================================== */

    async executeRound() {

        try {

            await this.startRound();

            await this.selectProposer();

            await this.createBlock();

            const votes =
                await this.vote();

            if (

                !votes.approved

            ) {

                this.rejectBlock(
                    "INSUFFICIENT_VOTES"
                );

                return false;

            }

            const finalized =

                await this.finalize(
                    votes
                );

            if (!finalized) {

                this.statistics
                    .failedRounds++;

                return false;

            }

            return true;

        } catch (error) {

            this.statistics
                .failedRounds++;

            this.emit(

                "consensus:error",

                error

            );

            return false;

        }

    }

    /* =====================================================
       EPOCH
    ===================================================== */

    nextEpoch() {

        this.epoch++;

        this.round = 0;

        this.emit(

            "epoch:changed",

            this.epoch

        );

        return this.epoch;

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {

            state:
                this.state,

            epoch:
                this.epoch,

            round:
                this.round,

            validators:
                this.validatorCount(),

            startedAt:
                this.startedAt

        };

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStatistics() {

        return {

            ...this.statistics,

            currentEpoch:
                this.epoch,

            currentRound:
                this.round

        };

    }

    /* =====================================================
       CURRENT STATE
    ===================================================== */

    snapshot() {

        return {

            state:
                this.state,

            epoch:
                this.epoch,

            round:
                this.round,

            proposer:
                this.currentProposer,

            block:
                this.currentBlock

        };

    }

}

/* =====================================================
   EXPORT
=====================================================
*/

module.exports =
    new BXConsensus();
