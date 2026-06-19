"use strict";

/*
====================================================
BXS NETWORK
SYNC ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class SyncEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.chain =
            options.chain;

        this.indexer =
            options.indexer;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.queue =
            options.queue;

        this.config =
            options.config || {};

        this.running = false;

        this.syncing = false;

        this.currentHeight = 0;

        this.networkHeight = 0;

        this.lastHash = null;

        this.metrics = {

            syncCycles: 0,

            syncedBlocks: 0,

            reorgs: 0,

            errors: 0,

            startedAt: null,

            lastSyncAt: null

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

        await this.loadState();

        this.emit(
            "sync.started"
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
            "sync.stopped"
        );

        return true;

    }

    /*
    ==========================================
    LOAD STATE
    ==========================================
    */

    async loadState() {

        if (!this.storage) {

            return;
        }

        const state =

            await this.storage.get(
                "sync.state"
            );

        if (!state) {

            return;
        }

        this.currentHeight =
            state.height || 0;

        this.lastHash =
            state.hash || null;

    }

    /*
    ==========================================
    SAVE STATE
    ==========================================
    */

    async saveState() {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            "sync.state",

            {

                height:
                    this.currentHeight,

                hash:
                    this.lastHash,

                updatedAt:
                    Date.now()

            }

        );

    }

    /*
    ==========================================
    NETWORK HEIGHT
    ==========================================
    */

    async updateNetworkHeight() {

        this.networkHeight =

            await this.chain.height();

        return this.networkHeight;

    }

    /*
    ==========================================
    CATCH UP
    ==========================================
    */

    async catchUp() {

        await this.updateNetworkHeight();

        if (

            this.currentHeight >=
            this.networkHeight

        ) {

            return 0;
        }

        let processed = 0;

        for (

            let height =
                this.currentHeight + 1;

            height <= this.networkHeight;

            height++

        ) {

            const block =

                await this.chain.getBlock(
                    height
                );

            if (!block) {

                continue;
            }

            await this.processBlock(
                block
            );

            processed++;

        }

        return processed;

    }

    /*
    ==========================================
    PROCESS BLOCK
    ==========================================
    */

    async processBlock(
        block
    ) {

        await this.detectReorg(
            block
        );

        if (this.queue) {

            await this.queue.push({

                type:
                    "INDEX_BLOCK",

                block

            });

        }

        else {

            await this.indexer.indexBlock(
                block
            );

        }

        this.currentHeight =
            block.height;

        this.lastHash =
            block.hash;

        this.metrics.syncedBlocks++;

        this.metrics.lastSyncAt =
            Date.now();

        await this.saveState();

        this.emit(
            "block.synced",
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
    REORG DETECTION
    ==========================================
    */

    async detectReorg(
        block
    ) {

        if (

            !this.lastHash

        ) {

            return false;
        }

        if (

            block.previousHash !==
            this.lastHash

        ) {

            this.metrics.reorgs++;

            this.emit(
                "chain.reorg",
                {
                    expected:
                        this.lastHash,

                    received:
                        block.previousHash,

                    height:
                        block.height
                }
            );

            await this.handleReorg(
                block
            );

            return true;
        }

        return false;

    }

    /*
    ==========================================
    HANDLE REORG
    ==========================================
    */

    async handleReorg(
        block
    ) {

        const rollbackDepth =

            this.config
                ?.INDEXER
                ?.REORG_DEPTH ||

            20;

        this.currentHeight =

            Math.max(
                0,
                block.height -
                rollbackDepth
            );

        this.lastHash = null;

        await this.saveState();

        this.emit(
            "reorg.rollback",
            {
                rollbackDepth,
                newHeight:
                    this.currentHeight
            }
        );

        return true;

    }

    /*
    ==========================================
    FULL RESYNC
    ==========================================
    */

    async fullResync() {

        this.currentHeight = 0;

        this.lastHash = null;

        await this.saveState();

        await this.catchUp();

        return true;

    }

    /*
    ==========================================
    SYNC LOOP
    ==========================================
    */

    async sync() {

        if (

            !this.running ||
            this.syncing

        ) {

            return false;
        }

        this.syncing = true;

        try {

            this.metrics.syncCycles++;

            await this.catchUp();

            await this.updateCache();

        }

        catch (error) {

            this.metrics.errors++;

            this.emit(
                "sync.error",
                error
            );

        }

        finally {

            this.syncing = false;

        }

        return true;

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async updateCache() {

        if (!this.cache) {

            return;
        }

        await this.cache.set(

            "sync.status",

            this.status()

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

            currentHeight:
                this.currentHeight,

            networkHeight:
                this.networkHeight,

            behind:

                Math.max(

                    0,

                    this.networkHeight -
                    this.currentHeight

                ),

            lastHash:
                this.lastHash

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            syncCycles:
                this.metrics.syncCycles,

            syncedBlocks:
                this.metrics.syncedBlocks,

            reorgs:
                this.metrics.reorgs,

            errors:
                this.metrics.errors,

            currentHeight:
                this.currentHeight,

            networkHeight:
                this.networkHeight,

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

            currentHeight:
                this.currentHeight,

            networkHeight:
                this.networkHeight,

            syncedBlocks:
                this.metrics.syncedBlocks,

            errors:
                this.metrics.errors,

            timestamp:
                Date.now()

        };

    }

}

module.exports = SyncEngine;
