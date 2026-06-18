"use strict";

/*
====================================================
BXS NETWORK
BLOCKCHAIN CORE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class Blockchain extends EventEmitter {

    constructor(options = {}) {

        super();

        this.storage =
            options.storage;

        this.state =
            options.state;

        this.genesis =
            options.genesis;

        this.checkpoints =
            options.checkpoints;

        this.config =
            options.config;

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        const height =
            await this.height();

        if (height > 0) {

            return true;

        }

        await this.storage.saveBlock(
            this.genesis
        );

        await this.state.initialize(
            this.genesis
        );

        this.emit(
            "chain.initialized"
        );

        return true;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {

        return this.storage.height();

    }

    /*
    ==========================================
    LATEST BLOCK
    ==========================================
    */

    async latestBlock() {

        return this.storage.latestBlock();

    }

    /*
    ==========================================
    GET BLOCK
    ==========================================
    */

    async getBlock(
        hash
    ) {

        return this.storage.getBlock(
            hash
        );

    }

    /*
    ==========================================
    GET BLOCK BY HEIGHT
    ==========================================
    */

    async getBlockByHeight(
        height
    ) {

        return this.storage
            .getBlockByHeight(
                height
            );

    }

    /*
    ==========================================
    ADD BLOCK
    ==========================================
    */

    async addBlock(
        block
    ) {

        await this.validateBlock(
            block
        );

        await this.storage.saveBlock(
            block
        );

        await this.state.applyBlock(
            block
        );

        this.emit(
            "block.added",
            block
        );

        return block;

    }

    /*
    ==========================================
    VALIDATE BLOCK
    ==========================================
    */

    async validateBlock(
        block
    ) {

        const latest =
            await this.latestBlock();

        if (!latest) {

            return true;

        }

        if (

            block.previousHash !==
            latest.hash

        ) {

            throw new Error(
                "Invalid previous hash"
            );

        }

        if (

            block.height !==
            latest.height + 1

        ) {

            throw new Error(
                "Invalid height"
            );

        }

        return true;

    }

    /*
    ==========================================
    VERIFY CHAIN
    ==========================================
    */

    async verifyChain() {

        const blocks =
            await this.storage
                .allBlocks();

        for (

            let i = 1;

            i < blocks.length;

            i++

        ) {

            const current =
                blocks[i];

            const previous =
                blocks[i - 1];

            if (

                current.previousHash !==
                previous.hash

            ) {

                return false;

            }

        }

        return true;

    }

    /*
    ==========================================
    CHECKPOINT
    ==========================================
    */

    async checkpoint(
        height
    ) {

        return this.checkpoints
            .create(
                height
            );

    }

    /*
    ==========================================
    REORG
    ==========================================
    */

    async reorg(
        blocks
    ) {

        await this.storage
            .replaceChain(
                blocks
            );

        this.emit(
            "chain.reorganized"
        );

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            height:
                await this.height(),

            latest:
                await this.latestBlock(),

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            online: true,

            height:
                await this.height(),

            valid:
                await this.verifyChain(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Blockchain;
