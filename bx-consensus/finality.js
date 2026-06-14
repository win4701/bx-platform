"use strict";

/*
=====================================================
BXS NETWORK
FINALITY ENGINE
Version: 2.0.0
=====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class BXFinalityEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        this.config = {

            finalityDepth:
                config.finalityDepth || 10,

            checkpointInterval:
                config.checkpointInterval || 100

        };

        this.finalizedBlocks = new Map();

        this.checkpoints = new Map();

        this.statistics = {

            finalizedBlocks: 0,
            rejectedBlocks: 0,
            checkpoints: 0

        };

    }

    /* =====================================================
       COMMIT BLOCK
    ===================================================== */

    async commit({

        block,

        votes

    }) {

        if (!block) {

            return false;

        }

        if (

            !votes ||

            !votes.approved

        ) {

            this.statistics
                .rejectedBlocks++;

            return false;

        }

        block.finalized = true;

        block.finalizedAt =
            Date.now();

        block.finalityHash =
            this.calculateFinalityHash(
                block
            );

        this.finalizedBlocks.set(

            block.height,

            block

        );

        this.statistics
            .finalizedBlocks++;

        this.emit(

            "block:finalized",

            block

        );

        this.createCheckpoint(
            block
        );

        return true;

    }

    /* =====================================================
       FINALITY HASH
    ===================================================== */

    calculateFinalityHash(block) {

        return crypto

            .createHash("sha256")

            .update(

                JSON.stringify({

                    height:
                        block.height,

                    hash:
                        block.hash,

                    proposer:
                        block.proposer,

                    timestamp:
                        block.timestamp

                })

            )

            .digest("hex");

    }

    /* =====================================================
       VERIFY FINALITY
    ===================================================== */

    verify(block) {

        if (

            !block.finalityHash

        ) {

            return false;

        }

        const hash =
            this.calculateFinalityHash(
                block
            );

        return (

            hash ===
            block.finalityHash

        );

    }

    /* =====================================================
       GET FINALIZED BLOCK
    ===================================================== */

    getBlock(height) {

        return this.finalizedBlocks.get(
            height
        );

    }

    /* =====================================================
       LATEST FINALIZED
    ===================================================== */

    latest() {

        const blocks =

            [...this.finalizedBlocks.values()];

        if (!blocks.length)
            return null;

        return blocks.sort(

            (a, b) =>

                b.height -
                a.height

        )[0];

    }

    /* =====================================================
       CHECKPOINTS
    ===================================================== */

    createCheckpoint(block) {

        if (

            block.height %

            this.config
                .checkpointInterval !== 0

        ) {

            return;
        }

        const checkpoint = {

            height:
                block.height,

            hash:
                block.hash,

            timestamp:
                Date.now()

        };

        this.checkpoints.set(

            block.height,

            checkpoint

        );

        this.statistics
            .checkpoints++;

        this.emit(

            "checkpoint:created",

            checkpoint

        );

    }

    /* =====================================================
       GET CHECKPOINT
    ===================================================== */

    getCheckpoint(height) {

        return this.checkpoints.get(
            height
        );

    }

    /* =====================================================
       FINALITY DEPTH
    ===================================================== */

    isFinal(height) {

        const latest =
            this.latest();

        if (!latest)
            return false;

        return (

            latest.height -
            height >=
            this.config.finalityDepth

        );

    }

    /* =====================================================
       ROLLBACK PROTECTION
    ===================================================== */

    canRollback(height) {

        return !this.isFinal(
            height
        );

    }

    /* =====================================================
       LOCK BLOCK
    ===================================================== */

    lockBlock(height) {

        const block =
            this.finalizedBlocks.get(
                height
            );

        if (!block)
            return false;

        block.locked = true;

        return true;

    }

    /* =====================================================
       CHAIN STATE
    ===================================================== */

    chainState() {

        const latest =
            this.latest();

        return {

            finalized:
                this.finalizedBlocks.size,

            checkpoints:
                this.checkpoints.size,

            latestHeight:
                latest
                    ? latest.height
                    : 0

        };

    }

    /* =====================================================
       AUDIT
    ===================================================== */

    audit(height) {

        const block =
            this.finalizedBlocks.get(
                height
            );

        if (!block)
            return null;

        return {

            height:
                block.height,

            hash:
                block.hash,

            finalized:
                block.finalized,

            finalizedAt:
                block.finalizedAt,

            locked:
                block.locked || false

        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {

            finalizedBlocks:

                this.finalizedBlocks.size,

            checkpoints:

                this.checkpoints.size,

            finalityDepth:

                this.config
                    .finalityDepth

        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statisticsReport() {

        return {

            ...this.statistics,

            finalized:
                this.finalizedBlocks.size,

            checkpoints:
                this.checkpoints.size

        };

    }

    /* =====================================================
       SNAPSHOT
    ===================================================== */

    snapshot() {

        return {

            finalizedBlocks:
                this.finalizedBlocks.size,

            latest:
                this.latest(),

            checkpoints:
                this.checkpoints.size

        };

    }

}

module.exports =
    new BXFinalityEngine();
