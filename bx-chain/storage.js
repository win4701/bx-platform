"use strict";

/*
====================================================
BXS NETWORK
CHAIN STORAGE
Version: 1.0.0
====================================================
*/

class ChainStorage {

    constructor(database) {

        this.db = database;

    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    async saveBlock(block) {

        await this.db.blocks.set(

            block.hash,

            block

        );

        await this.db.heights.set(

            block.height,

            block.hash

        );

        await this.db.meta.set(

            "latest",

            block.hash

        );

        return block;

    }

    async getBlock(hash) {

        return this.db.blocks.get(
            hash
        );

    }

    async getBlockByHeight(
        height
    ) {

        const hash =

            await this.db.heights.get(
                height
            );

        if (!hash) {

            return null;

        }

        return this.getBlock(
            hash
        );

    }

    async latestBlock() {

        const hash =

            await this.db.meta.get(
                "latest"
            );

        if (!hash) {

            return null;

        }

        return this.getBlock(
            hash
        );

    }

    async height() {

        const latest =

            await this.latestBlock();

        return latest
            ? latest.height
            : 0;

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async saveTransaction(
        tx
    ) {

        await this.db.transactions.set(

            tx.hash,

            tx

        );

        return tx;

    }

    async getTransaction(
        hash
    ) {

        return this.db.transactions.get(
            hash
        );

    }

    /*
    ==========================================
    BULK SAVE
    ==========================================
    */

    async saveBlockTransactions(
        block
    ) {

        for (

            const tx

            of

            block.transactions

        ) {

            await this.saveTransaction(
                tx
            );

        }

        return true;

    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    async allBlocks() {

        return this.db.blocks.values();

    }

    async replaceChain(
        blocks
    ) {

        await this.db.blocks.clear();

        await this.db.heights.clear();

        for (

            const block of blocks

        ) {

            await this.saveBlock(
                block
            );

        }

        return true;

    }

    /*
    ==========================================
    CHECKPOINTS
    ==========================================
    */

    async saveCheckpoint(
        checkpoint
    ) {

        return this.db.checkpoints.set(

            checkpoint.height,

            checkpoint

        );

    }

    async getCheckpoint(
        height
    ) {

        return this.db.checkpoints.get(
            height
        );

    }

    /*
    ==========================================
    SNAPSHOTS
    ==========================================
    */

    async saveSnapshot(
        snapshot
    ) {

        return this.db.snapshots.set(

            snapshot.height,

            snapshot

        );

    }

    async getSnapshot(
        height
    ) {

        return this.db.snapshots.get(
            height
        );

    }

    /*
    ==========================================
    METADATA
    ==========================================
    */

    async setMeta(
        key,
        value
    ) {

        return this.db.meta.set(
            key,
            value
        );

    }

    async getMeta(
        key
    ) {

        return this.db.meta.get(
            key
        );

    }

    /*
    ==========================================
    PRUNING
    ==========================================
    */

    async prune(
        keepLast = 100000
    ) {

        const height =
            await this.height();

        const target =
            height - keepLast;

        if (target <= 0) {

            return 0;

        }

        let removed = 0;

        for (

            let i = 1;

            i < target;

            i++

        ) {

            const hash =

                await this.db.heights.get(
                    i
                );

            if (!hash) {

                continue;

            }

            await this.db.blocks.delete(
                hash
            );

            await this.db.heights.delete(
                i
            );

            removed++;

        }

        return removed;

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

        try {

            await this.db.ping();

            return {

                online: true,

                height:
                    await this.height(),

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                error:
                    error.message

            };

        }

    }

}

module.exports =
    ChainStorage;
