"use strict";

/*
====================================================
BXS NETWORK
BLOCK INDEX ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class BlocksIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.byHeight =
            new Map();

        this.byHash =
            new Map();

        this.validatorBlocks =
            new Map();

        this.latestBlocks = [];

        this.metrics = {

            indexed: 0,

            totalTransactions: 0,

            totalFees: 0n,

            highestBlock: 0,

            genesisHash: null,

            latestHash: null

        };

    }

    /*
    ==========================================
    INDEX BLOCK
    ==========================================
    */

    async index(
        block
    ) {

        if (!block) {

            return false;
        }

        const normalized =

            this.normalize(
                block
            );

        this.byHeight.set(

            normalized.height,

            normalized

        );

        this.byHash.set(

            normalized.hash,

            normalized.height

        );

        await this.indexValidator(
            normalized
        );

        await this.updateLatest(
            normalized
        );

        await this.updateMetrics(
            normalized
        );

        await this.persist(
            normalized
        );

        return true;

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(
        block
    ) {

        return {

            height:
                Number(
                    block.height
                ),

            hash:
                block.hash,

            previousHash:
                block.previousHash,

            validator:
                block.validator,

            timestamp:
                block.timestamp,

            transactionCount:

                Array.isArray(
                    block.transactions
                )

                    ? block.transactions.length

                    : 0,

            transactions:

                block.transactions || [],

            merkleRoot:
                block.merkleRoot,

            stateRoot:
                block.stateRoot,

            size:
                block.size || 0,

            feeTotal:

                block.feeTotal ||
                "0"

        };

    }

    /*
    ==========================================
    VALIDATOR INDEX
    ==========================================
    */

    async indexValidator(
        block
    ) {

        if (

            !block.validator

        ) {

            return;
        }

        if (

            !this.validatorBlocks.has(
                block.validator
            )

        ) {

            this.validatorBlocks.set(

                block.validator,

                []

            );

        }

        this.validatorBlocks

            .get(
                block.validator
            )

            .push(
                block.height
            );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    async updateLatest(
        block
    ) {

        this.latestBlocks.unshift(
            block
        );

        const limit =

            this.config
                ?.INDEXER
                ?.LATEST_BLOCKS ||

            100;

        if (

            this.latestBlocks.length >
            limit

        ) {

            this.latestBlocks.pop();

        }

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    async updateMetrics(
        block
    ) {

        this.metrics.indexed++;

        this.metrics.totalTransactions +=

            block.transactionCount;

        this.metrics.totalFees +=

            BigInt(
                block.feeTotal || "0"
            );

        this.metrics.highestBlock =

            Math.max(

                this.metrics.highestBlock,

                block.height

            );

        this.metrics.latestHash =
            block.hash;

        if (

            block.height === 0 &&
            !this.metrics.genesisHash

        ) {

            this.metrics.genesisHash =
                block.hash;

        }

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        block
    ) {

        if (
            !this.storage
        ) {

            return;
        }

        await this.storage.set(

            `block:${block.height}`,

            block

        );

        await this.storage.set(

            `blockhash:${block.hash}`,

            block.height

        );

    }

    /*
    ==========================================
    GET BLOCK
    ==========================================
    */

    getBlock(
        height
    ) {

        return this.byHeight.get(
            Number(height)
        ) || null;

    }

    /*
    ==========================================
    GET HASH
    ==========================================
    */

    getByHash(
        hash
    ) {

        const height =

            this.byHash.get(
                hash
            );

        if (

            height === undefined

        ) {

            return null;
        }

        return this.getBlock(
            height
        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        hash
    ) {

        return this.byHash.has(
            hash
        );

    }

    /*
    ==========================================
    RANGE
    ==========================================
    */

    range(
        start,
        end
    ) {

        const result = [];

        for (

            let i = start;

            i <= end;

            i++

        ) {

            const block =

                this.getBlock(i);

            if (block) {

                result.push(
                    block
                );

            }

        }

        return result;

    }

    /*
    ==========================================
    LATEST BLOCKS
    ==========================================
    */

    latest(
        limit = 20
    ) {

        return this.latestBlocks.slice(
            0,
            limit
        );

    }

    /*
    ==========================================
    VALIDATOR BLOCKS
    ==========================================
    */

    blocksByValidator(
        validator,
        limit = 100
    ) {

        const heights =

            this.validatorBlocks.get(
                validator
            ) || [];

        return heights

            .slice(-limit)

            .map(

                height =>

                    this.getBlock(
                        height
                    )

            )

            .filter(Boolean);

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    latestHeight() {

        return this.metrics
            .highestBlock;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(
        block
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                JSON.stringify(
                    block
                )

            )

            .digest(
                "hex"
            );

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    estimateTPS(
        blocks = 100
    ) {

        const recent =

            this.latest(
                blocks
            );

        if (

            recent.length < 2

        ) {

            return 0;
        }

        const txs =

            recent.reduce(

                (sum, block) =>

                    sum +
                    block.transactionCount,

                0

            );

        const first =
            recent[
                recent.length - 1
            ];

        const last =
            recent[0];

        const seconds =

            Math.max(

                1,

                (

                    last.timestamp -
                    first.timestamp

                ) / 1000

            );

        return Number(

            (
                txs /
                seconds
            ).toFixed(2)

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (
            !this.cache
        ) {

            return;
        }

        await this.cache.set(

            "blocks.latest",

            this.latest(50)

        );

        await this.cache.set(

            "blocks.height",

            this.latestHeight()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            indexedBlocks:
                this.metrics.indexed,

            highestBlock:
                this.metrics.highestBlock,

            totalTransactions:
                this.metrics
                    .totalTransactions,

            totalFees:
                this.metrics
                    .totalFees
                    .toString(),

            validators:
                this.validatorBlocks.size,

            estimatedTPS:
                this.estimateTPS(),

            latestHash:
                this.metrics.latestHash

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

            indexedBlocks:
                this.metrics.indexed,

            highestBlock:
                this.metrics.highestBlock,

            latestHash:
                this.metrics.latestHash,

            timestamp:
                Date.now()

        };

    }

}

module.exports = BlocksIndex;
