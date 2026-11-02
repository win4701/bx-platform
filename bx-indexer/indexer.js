
"use strict";

/*
====================================================
BXS NETWORK
INDEXER ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");

class IndexerEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.blocks = options.blocks || null;
        this.transactions = options.transactions || null;
        this.wallets = options.wallets || null;
        this.validators = options.validators || null;

        this.chain = options.chain || null;

        this.cache = options.cache || null;
        this.queue = options.queue || null;
        this.snapshots = options.snapshots || null;

        this.config = options.config || {};

        this.running = false;
        this.syncing = false;
        this.stopping = false;

        this.syncPromise = null;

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
            stoppedAt: null,
            lastIndexedAt: null,
            lastErrorAt: null
        };
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    getConfig(section, key, fallback) {
        const value =
            this.config &&
            this.config[section] &&
            this.config[section][key];

        return value === undefined || value === null
            ? fallback
            : value;
    }

    isIndexerEnabled() {
        return this.getConfig(
            "INDEXER",
            "ENABLED",
            true
        ) !== false;
    }

    isSyncEnabled() {
        return this.getConfig(
            "SYNC",
            "ENABLED",
            true
        ) !== false;
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    requireMethod(target, method, name) {
        if (
            !target ||
            typeof target[method] !== "function"
        ) {
            throw new Error(
                `Indexer requires ${name}.${method}().`
            );
        }
    }

    validateBlock(block) {
        if (
            !block ||
            typeof block !== "object" ||
            Array.isArray(block)
        ) {
            throw new Error("Invalid block object.");
        }

        if (
            !Number.isSafeInteger(block.height) ||
            block.height <= 0
        ) {
            throw new Error("Invalid block height.");
        }

        if (
            typeof block.hash !== "string" ||
            block.hash.length === 0
        ) {
            throw new Error("Invalid block hash.");
        }

        if (
            block.transactions !== undefined &&
            !Array.isArray(block.transactions)
        ) {
            throw new Error(
                "Block transactions must be an array."
            );
        }

        return true;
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

        if (!this.isIndexerEnabled()) {
            throw new Error("Indexer is disabled by configuration.");
        }

        this.running = true;
        this.stopping = false;

        this.metrics.startedAt = Date.now();
        this.metrics.stoppedAt = null;

        this.emit("indexer.started", {
            timestamp: this.metrics.startedAt
        });

        return true;
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {
        if (!this.running && !this.syncing) {
            return true;
        }

        this.stopping = true;
        this.running = false;

        /*
         * Wait for an active sync cycle to finish.
         * The current block is not forcibly interrupted.
         */

        if (this.syncPromise) {
            try {
                await this.syncPromise;
            } catch (_) {
                // The original sync error is already emitted.
            }
        }

        this.syncing = false;
        this.stopping = false;

        this.metrics.stoppedAt = Date.now();

        this.emit("indexer.stopped", {
            timestamp: this.metrics.stoppedAt
        });

        return true;
    }

    /*
    ==========================================
    SYNC
    ==========================================
    */

    async sync() {
        if (!this.running) {
            throw new Error("Indexer is not running.");
        }

        if (this.stopping) {
            return false;
        }

        if (!this.isSyncEnabled()) {
            return false;
        }

        if (this.syncPromise) {
            return false;
        }

        this.requireMethod(
            this.chain,
            "height",
            "chain"
        );

        this.requireMethod(
            this.chain,
            "getBlock",
            "chain"
        );

        this.syncPromise = this.executeSync();

        try {
            return await this.syncPromise;
        } finally {
            this.syncPromise = null;
            this.syncing = false;
        }
    }

    async executeSync() {
        this.syncing = true;

        this.emit("sync.started", {
            height: this.lastIndexedHeight
        });

        try {
            const chainHeight =
                await this.chain.height();

            if (
                !Number.isSafeInteger(chainHeight) ||
                chainHeight < 0
            ) {
                throw new Error(
                    "Chain returned an invalid height."
                );
            }

            const maxBlocks = this.getConfig(
                "SYNC",
                "MAX_BLOCKS_PER_CYCLE",
                Number.MAX_SAFE_INTEGER
            );

            const endHeight = Math.min(
                chainHeight,
                this.lastIndexedHeight + maxBlocks
            );

            for (
                let height = this.lastIndexedHeight + 1;
                height <= endHeight;
                height++
            ) {
                if (this.stopping || !this.running) {
                    break;
                }

                const block =
                    await this.chain.getBlock(height);

                if (!block) {
                    throw new Error(
                        `Missing block at height ${height}.`
                    );
                }

                this.validateBlock(block);

                if (block.height !== height) {
                    throw new Error(
                        `Expected block ${height}, received ${block.height}.`
                    );
                }

                await this.indexBlock(block);
            }

            const result = {
                success: true,
                indexedHeight: this.lastIndexedHeight,
                chainHeight,
                timestamp: Date.now()
            };

            this.emit("sync.completed", result);

            return result;

        } catch (error) {
            this.recordError(error);

            this.emit("sync.failed", {
                message: error.message,
                height: this.lastIndexedHeight,
                timestamp: Date.now()
            });

            throw error;
        }
    }

    /*
    ==========================================
    INDEX BLOCK
    ==========================================
    */

    async indexBlock(block) {
        this.validateBlock(block);

        this.requireMethod(
            this.blocks,
            "index",
            "blocks"
        );

        const expectedHeight =
            this.lastIndexedHeight + 1;

        if (block.height !== expectedHeight) {
            throw new Error(
                `Expected block height ${expectedHeight}, received ${block.height}.`
            );
        }

        /*
         * Detect a possible fork before indexing.
         * Detection does not perform rollback.
         */

        const reorgDetected =
            await this.detectReorg(block);

        if (reorgDetected) {
            this.emit("indexer.reorg-detected", {
                height: block.height,
                previousHash: block.previousHash,
                expectedHash: this.lastIndexedHash
            });

            if (
                this.getConfig(
                    "SYNC",
                    "FORK_RECOVERY",
                    false
                )
            ) {
                this.emit("indexer.reorg-recovery-required", {
                    height: block.height,
                    message: "Automatic rollback is not implemented."
                });
            }

            throw new Error(
                `Chain reorganization detected at height ${block.height}.`
            );
        }

        /*
         * Index block data.
         */

        await this.blocks.index(block);

        /*
         * Index transactions.
         */

        if (Array.isArray(block.transactions)) {
            for (const tx of block.transactions) {
                if (this.stopping) {
                    throw new Error(
                        "Indexer stopped during block processing."
                    );
                }

                await this.indexTransaction(tx, block);
            }
        }

        /*
         * Index block validator.
         */

        if (block.validator) {
            await this.indexValidator(
                block.validator,
                block
            );
        }

        /*
         * Commit local progress only after all indexing
         * operations for this block have succeeded.
         */

        this.lastIndexedHeight = block.height;
        this.lastIndexedHash = block.hash;

        this.metrics.indexedBlocks++;
        this.metrics.lastIndexedAt = Date.now();

        await this.updateStats();

        this.emit("block.indexed", {
            height: block.height,
            hash: block.hash
        });

        return true;
    }

    /*
    ==========================================
    INDEX TRANSACTION
    ==========================================
    */

    async indexTransaction(tx, block) {
        if (!tx || typeof tx !== "object") {
            throw new Error("Invalid transaction object.");
        }

        this.requireMethod(
            this.transactions,
            "index",
            "transactions"
        );

        await this.transactions.index(tx, block);

        this.metrics.indexedTransactions++;

        if (tx.from) {
            await this.indexWallet(tx.from, tx);
        }

        if (tx.to && tx.to !== tx.from) {
            await this.indexWallet(tx.to, tx);
        }

        this.emit("transaction.indexed", {
            hash: tx.hash || null,
            blockHeight: block.height
        });

        return true;
    }

    /*
    ==========================================
    INDEX WALLET
    ==========================================
    */

    async indexWallet(address, tx = null) {
        if (!address) {
            return false;
        }

        this.requireMethod(
            this.wallets,
            "index",
            "wallets"
        );

        await this.wallets.index(address, tx);

        this.metrics.indexedWallets++;

        return true;
    }

    /*
    ==========================================
    INDEX VALIDATOR
    ==========================================
    */

    async indexValidator(address, block) {
        if (!address) {
            return false;
        }

        this.requireMethod(
            this.validators,
            "index",
            "validators"
        );

        await this.validators.index(address, block);

        this.metrics.indexedValidators++;

        return true;
    }

    /*
    ==========================================
    REINDEX
    ==========================================
    */

    async reindex(startHeight = 1) {
        if (!Number.isSafeInteger(startHeight) || startHeight < 1) {
            throw new Error(
                "startHeight must be a positive safe integer."
            );
        }

        if (this.syncing || this.syncPromise) {
            throw new Error(
                "Cannot reindex while synchronization is running."
            );
        }

        if (!this.running) {
            throw new Error(
                "Indexer must be running before reindex."
            );
        }

        this.lastIndexedHeight = startHeight - 1;
        this.lastIndexedHash = null;

        this.metrics.indexedBlocks = 0;
        this.metrics.indexedTransactions = 0;
        this.metrics.indexedWallets = 0;
        this.metrics.indexedValidators = 0;

        this.emit("indexer.reindex-started", {
            startHeight
        });

        try {
            const result = await this.sync();

            this.emit("indexer.reindex-completed", {
                height: this.lastIndexedHeight
            });

            return result;

        } catch (error) {
            this.emit("indexer.reindex-failed", {
                message: error.message,
                height: this.lastIndexedHeight
            });

            throw error;
        }
    }

    /*
    ==========================================
    REORG DETECTION
    ==========================================
    */

    async detectReorg(block) {
        if (!this.lastIndexedHash) {
            return false;
        }

        if (
            typeof block.previousHash !== "string" ||
            block.previousHash.length === 0
        ) {
            throw new Error(
                "Block previousHash is required for reorg detection."
            );
        }

        if (block.previousHash !== this.lastIndexedHash) {
            this.metrics.reorgs++;

            this.emit("chain.reorg", {
                height: block.height,

                expected: this.lastIndexedHash,
                received: block.previousHash,

                timestamp: Date.now()
            });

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
        if (!this.snapshots) {
            return null;
        }

        this.requireMethod(
            this.snapshots,
            "create",
            "snapshots"
        );

        const snapshot = {
            height: this.lastIndexedHeight,
            hash: this.lastIndexedHash,

            metrics: this.statistics(),

            timestamp: Date.now()
        };

        return this.snapshots.create(snapshot);
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async updateStats() {
        if (!this.cache) {
            return false;
        }

        this.requireMethod(
            this.cache,
            "set",
            "cache"
        );

        await this.cache.set(
            "indexer:stats",
            this.statistics()
        );

        return true;
    }

    /*
    ==========================================
    ERROR HANDLING
    ==========================================
    */

    recordError(error) {
        this.metrics.errors++;
        this.metrics.lastErrorAt = Date.now();

        this.emit("indexer.error", {
            message: error && error.message
                ? error.message
                : String(error),

            timestamp: this.metrics.lastErrorAt
        });
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {
        return {
            running: this.running,
            syncing: this.syncing,
            stopping: this.stopping,

            height: this.lastIndexedHeight,
            hash: this.lastIndexedHash
        };
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        const startedAt = this.metrics.startedAt;

        return {
            indexedBlocks:
                this.metrics.indexedBlocks,

            indexedTransactions:
                this.metrics.indexedTransactions,

            indexedWallets:
                this.metrics.indexedWallets,

            indexedValidators:
                this.metrics.indexedValidators,

            reorgs:
                this.metrics.reorgs,

            errors:
                this.metrics.errors,

            lastIndexedHeight:
                this.lastIndexedHeight,

            lastIndexedHash:
                this.lastIndexedHash,

            startedAt,

            stoppedAt:
                this.metrics.stoppedAt,

            lastIndexedAt:
                this.metrics.lastIndexedAt,

            lastErrorAt:
                this.metrics.lastErrorAt,

            uptime:
                startedAt
                    ? Math.max(
                        0,
                        (this.metrics.stoppedAt || Date.now()) -
                        startedAt
                    )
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
            online: this.running,

            syncing: this.syncing,
            stopping: this.stopping,

            lastIndexedHeight:
                this.lastIndexedHeight,

            lastIndexedHash:
                this.lastIndexedHash,

            indexedBlocks:
                this.metrics.indexedBlocks,

            indexedTransactions:
                this.metrics.indexedTransactions,

            errors:
                this.metrics.errors,

            lastErrorAt:
                this.metrics.lastErrorAt,

            timestamp: Date.now()
        };
    }
}

module.exports = IndexerEngine;
