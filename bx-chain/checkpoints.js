"use strict";

/*
====================================================
BXS NETWORK
CHECKPOINT MANAGER
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class CheckpointManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.config =
            options.config;

        this.cache =
            new Map();

    }

    /*
    ==========================================
    CREATE CHECKPOINT
    ==========================================
    */

    async create(
        block
    ) {

        const checkpoint = {

            height:
                block.height,

            hash:
                block.hash,

            stateRoot:
                block.stateRoot,

            timestamp:
                block.timestamp,

            createdAt:
                Date.now()

        };

        checkpoint.id =

            crypto

                .createHash(
                    "sha256"
                )

                .update(

                    JSON.stringify(
                        checkpoint
                    )

                )

                .digest("hex");

        await this.save(
            checkpoint
        );

        return checkpoint;

    }

    /*
    ==========================================
    SAVE
    ==========================================
    */

    async save(
        checkpoint
    ) {

        await this.storage
            .saveCheckpoint(
                checkpoint
            );

        this.cache.set(

            checkpoint.height,

            checkpoint

        );

        return checkpoint;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(
        height
    ) {

        if (

            this.cache.has(
                height
            )

        ) {

            return this.cache.get(
                height
            );

        }

        const checkpoint =

            await this.storage
                .getCheckpoint(
                    height
                );

        if (checkpoint) {

            this.cache.set(
                height,
                checkpoint
            );

        }

        return checkpoint;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(
        height
    ) {

        const checkpoint =

            await this.get(
                height
            );

        return !!checkpoint;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(
        block
    ) {

        const checkpoint =

            await this.get(
                block.height
            );

        if (!checkpoint) {

            return true;
        }

        return (

            checkpoint.hash ===
            block.hash

        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    async latest() {

        const latestHeight =

            await this.storage
                .getMeta(
                    "latest_checkpoint"
                );

        if (!latestHeight) {

            return null;

        }

        return this.get(
            latestHeight
        );

    }

    /*
    ==========================================
    FINALIZE
    ==========================================
    */

    async finalize(
        block
    ) {

        const interval =

            this.config
                .STORAGE
                .CHECKPOINT_INTERVAL;

        if (

            block.height %
            interval !== 0

        ) {

            return null;

        }

        const checkpoint =

            await this.create(
                block
            );

        await this.storage
            .setMeta(

                "latest_checkpoint",

                block.height

            );

        return checkpoint;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list(
        from = 0,
        to = Infinity
    ) {

        const checkpoints = [];

        for (

            let height = from;

            height <= to;

            height++

        ) {

            const checkpoint =

                await this.get(
                    height
                );

            if (checkpoint) {

                checkpoints.push(
                    checkpoint
                );

            }

        }

        return checkpoints;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(
        height
    ) {

        this.cache.delete(
            height
        );

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const latest =

            await this.latest();

        return {

            totalCached:

                this.cache.size,

            latest

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const latest =

            await this.latest();

        return {

            online: true,

            latestHeight:

                latest
                    ?.height || 0,

            checkpoints:

                this.cache.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = CheckpointManager;
