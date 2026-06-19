"use strict";

/*
====================================================
BXS NETWORK
BLOCK EXPLORER ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class BlocksExplorer extends EventEmitter {

    constructor(options = {}) {

        super();

        this.blockchain =
            options.blockchain;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config;

    }

    /*
    ==========================================
    BLOCK BY HEIGHT
    ==========================================
    */

    async getBlock(height) {

        const cacheKey =
            `block:${height}`;

        if (this.cache) {

            const cached =
                await this.cache.get(
                    cacheKey
                );

            if (cached) {

                return cached;
            }

        }

        const block =

            await this.storage
                .getBlock(
                    height
                );

        if (
            block &&
            this.cache
        ) {

            await this.cache.set(

                cacheKey,

                block

            );

        }

        return block;
    }

    /*
    ==========================================
    BLOCK BY HASH
    ==========================================
    */

    async getBlockByHash(hash) {

        return this.storage
            .getBlockByHash(
                hash
            );

    }

    /*
    ==========================================
    LATEST BLOCKS
    ==========================================
    */

    async latestBlocks(
        limit = 20
    ) {

        return this.storage
            .latestBlocks(
                limit
            );

    }

    /*
    ==========================================
    BLOCK TRANSACTIONS
    ==========================================
    */

    async transactions(
        height
    ) {

        const block =

            await this.getBlock(
                height
            );

        return block
            ? block.transactions || []
            : [];

    }

    /*
    ==========================================
    BLOCK EXISTS
    ==========================================
    */

    async exists(
        height
    ) {

        const block =

            await this.getBlock(
                height
            );

        return !!block;

    }

    /*
    ==========================================
    BLOCK CONFIRMATIONS
    ==========================================
    */

    async confirmations(
        height
    ) {

        const latest =

            await this.storage
                .latestHeight();

        return Math.max(

            0,

            latest - height

        );

    }

    /*
    ==========================================
    BLOCK SUMMARY
    ==========================================
    */

    async summary(
        height
    ) {

        const block =

            await this.getBlock(
                height
            );

        if (!block) {

            return null;
        }

        return {

            height:
                block.height,

            hash:
                block.hash,

            validator:
                block.validator,

            transactions:

                block.transactions
                    ?.length || 0,

            timestamp:
                block.timestamp

        };

    }

    /*
    ==========================================
    BLOCK RANGE
    ==========================================
    */

    async range(
        from,
        to
    ) {

        const blocks = [];

        for (

            let i = from;

            i <= to;

            i++

        ) {

            const block =

                await this.getBlock(
                    i
                );

            if (block) {

                blocks.push(
                    block
                );

            }

        }

        return blocks;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(
        query
    ) {

        if (
            /^\d+$/.test(
                query
            )
        ) {

            return this.getBlock(
                Number(query)
            );

        }

        return this.getBlockByHash(
            query
        );

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    async averageTPS(
        blocks = 100
    ) {

        const latest =

            await this.latestBlocks(
                blocks
            );

        if (
            latest.length < 2
        ) {

            return 0;
        }

        let txs = 0;

        for (

            const block

            of latest

        ) {

            txs +=

                block.transactions
                    ?.length || 0;

        }

        const first =
            latest[0];

        const last =
            latest[
                latest.length - 1
            ];

        const seconds =

            Math.max(

                1,

                (
                    first.timestamp -
                    last.timestamp
                ) / 1000

            );

        return Number(

            (
                txs / seconds
            ).toFixed(2)

        );

    }

    /*
    ==========================================
    BLOCK STATISTICS
    ==========================================
    */

    async statistics() {

        const latestHeight =

            await this.storage
                .latestHeight();

        return {

            latestHeight,

            tps:

                await this.averageTPS(),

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

            latestHeight:

                await this.storage
                    .latestHeight(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = BlocksExplorer;
