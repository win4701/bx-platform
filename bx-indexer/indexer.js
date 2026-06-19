"use strict";

/*
====================================================
BXS NETWORK
INDEXER ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class IndexerEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.blocks =
            options.blocks;

        this.transactions =
            options.transactions;

        this.wallets =
            options.wallets;

        this.validators =
            options.validators;

        this.chain =
            options.chain;

        this.cache =
            options.cache || null;

        this.queue =
            options.queue || null;

        this.snapshots =
            options.snapshots || null;

        this.config =
            options.config || {};

        this.running = false;

        this.syncing = false;

        this.lastIndexedHeight = 0;

        this.lastIndexedHash = null;

        this.metrics = {

            indexedBlocks: 0,

            indexedTransactions: 0,

            indexedWallets: 0,

            indexedValidators: 0,

            reorgs: 0,

            errors: 0,

            startedAt: null,

            lastIndexedAt: null

        };

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (this.running) {

            return true;

        }

        this.running = true;

        this.metrics.startedAt =
            Date.now();

        this.emit(
            "indexer.started"
        );

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.running = false;

        this.emit(
            "indexer.stopped"
        );

        return true;

    }

    /*
    ==========================================
    SYNC
    ==========================================
    */

    async sync() {

        if (this.syncing) {

            return false;

        }

        this.syncing = true;

        try {

            const chainHeight =

                await this.chain
                    .height();

            for (

                let height =
                    this.lastIndexedHeight + 1;

                height <= chainHeight;

                height++

            ) {

                const block =

                    await this.chain
                        .getBlock(
                            height
                        );

                if (!block) {

                    continue;

                }

                await this.indexBlock(
                    block
                );

            }

        } finally {

            this.syncing = false;

        }

        return true;

    }

    /*
    ==========================================
    INDEX BLOCK
    ==========================================
    */

    async indexBlock(
        block
    ) {

        await this.blocks.index(
            block
        );

        this.metrics.indexedBlocks++;

        this.lastIndexedHeight =
            block.height;

        this.lastIndexedHash =
            block.hash;

        this.metrics.lastIndexedAt =
            Date.now();

        if (

            Array.isArray(
                block.transactions
            )

        ) {

            for (

                const tx

                of

                block.transactions

            ) {

                await this.indexTransaction(
                    tx,
                    block
                );

            }

        }

        if (

            block.validator

        ) {

            await this.indexValidator(
                block.validator,
                block
            );

        }

        await this.updateStats();

        this.emit(
            "block.indexed",
            {
                height:
                    block.height,

                hash:
                    block.hash
            }
        );

        return true;

    }

    /*
    ==========================================
    INDEX TRANSACTION
    ==========================================
    */

    async indexTransaction(
        tx,
        block
    ) {

        await this.transactions.index(
            tx,
            block
        );

        this.metrics.indexedTransactions++;

        await this.indexWallet(
            tx.from,
            tx
        );

        await this.indexWallet(
            tx.to,
            tx
        );

        this.emit(
            "transaction.indexed",
            tx.hash
        );

        return true;

    }

    /*
    ==========================================
    INDEX WALLET
    ==========================================
    */

    async indexWallet(
        address,
        tx = null
    ) {

        if (!address) {

            return false;

        }

        await this.wallets.index(
            address,
            tx
        );

        this.metrics.indexedWallets++;

        return true;

    }

    /*
    ==========================================
    INDEX VALIDATOR
    ==========================================
    */

    async indexValidator(
        address,
        block
    ) {

        await this.validators.index(
            address,
            block
        );

        this.metrics.indexedValidators++;

        return true;

    }

    /*
    ==========================================
    REINDEX
    ==========================================
    */

    async reindex(
        startHeight = 1
    ) {

        this.lastIndexedHeight =
            startHeight - 1;

        this.lastIndexedHash =
            null;

        this.metrics.indexedBlocks = 0;
        this.metrics.indexedTransactions = 0;
        this.metrics.indexedWallets = 0;
        this.metrics.indexedValidators = 0;

        await this.sync();

        return true;

    }

    /*
    ==========================================
    REORG DETECTION
    ==========================================
    */

    async detectReorg(
        block
    ) {

        if (

            this.lastIndexedHash &&
            block.previousHash !==
            this.lastIndexedHash

        ) {

            this.metrics.reorgs++;

            this.emit(
                "chain.reorg",
                {
                    expected:
                        this.lastIndexedHash,

                    received:
                        block.previousHash
                }
            );

            return true;

        }

        return false;

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    async createSnapshot() {

        if (
            !this.snapshots
        ) {

            return null;

        }

        return this.snapshots.create({

            height:
                this.lastIndexedHeight,

            hash:
                this.lastIndexedHash,

            metrics:
                this.metrics

        });

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async updateStats() {

        if (
            !this.cache
        ) {

            return;
        }

        await this.cache.set(

            "indexer:stats",

            this.statistics()

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            running:
                this.running,

            syncing:
                this.syncing,

            height:
                this.lastIndexedHeight,

            hash:
                this.lastIndexedHash

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            indexedBlocks:
                this.metrics.indexedBlocks,

            indexedTransactions:
                this.metrics
                    .indexedTransactions,

            indexedWallets:
                this.metrics
                    .indexedWallets,

            indexedValidators:
                this.metrics
                    .indexedValidators,

            reorgs:
                this.metrics.reorgs,

            errors:
                this.metrics.errors,

            lastIndexedHeight:
                this.lastIndexedHeight,

            lastIndexedHash:
                this.lastIndexedHash,

            uptime:

                this.metrics.startedAt

                    ? Date.now() -
                      this.metrics.startedAt

                    : 0

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online:
                this.running,

            syncing:
                this.syncing,

            lastIndexedHeight:
                this.lastIndexedHeight,

            indexedBlocks:
                this.metrics.indexedBlocks,

            indexedTransactions:
                this.metrics
                    .indexedTransactions,

            errors:
                this.metrics.errors,

            timestamp:
                Date.now()

        };

    }

}

module.exports = IndexerEngine;
