
"use strict";

/*
====================================================
BXS NETWORK
BLOCK INDEX ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class BlocksIndexError extends Error {
    constructor(message, code = "BLOCK_INDEX_ERROR") {
        super(message);
        this.name = "BlocksIndexError";
        this.code = code;
    }
}

class BlocksIndex {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.byHeight = new Map();
        this.byHash = new Map();
        this.validatorBlocks = new Map();
        this.latestBlocks = [];

        this.pending = new Map();
        this.destroyed = false;

        this.metrics = {
            indexed: 0,
            totalTransactions: 0,
            totalFees: 0n,
            highestBlock: 0,
            genesisHash: null,
            latestHash: null,
            errors: 0,
            updated: 0
        };
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    assertActive() {
        if (this.destroyed) {
            throw new BlocksIndexError(
                "BlocksIndex has been destroyed",
                "INDEXER_DESTROYED"
            );
        }
    }

    clone(value) {
        if (value === null || value === undefined) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    getLatestLimit() {
        const value =
            this.config?.BLOCKS?.LATEST_CACHE ??
            this.config?.INDEXER?.LATEST_BLOCKS ??
            100;

        const limit = Number(value);

        return Number.isSafeInteger(limit) && limit > 0
            ? limit
            : 100;
    }

    validateHeight(height) {
        const value = Number(height);

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new BlocksIndexError(
                "Invalid block height",
                "INVALID_BLOCK_HEIGHT"
            );
        }

        return value;
    }

    validateHash(hash, field = "hash") {
        if (
            typeof hash !== "string" ||
            hash.length === 0
        ) {
            throw new BlocksIndexError(
                `Invalid block ${field}`,
                "INVALID_BLOCK_HASH"
            );
        }

        return hash;
    }

    toBigInt(value, field) {
        try {
            const result = BigInt(value ?? 0);

            if (result < 0n) {
                throw new Error("Negative value");
            }

            return result;
        } catch {
            throw new BlocksIndexError(
                `Invalid ${field}`,
                "INVALID_BLOCK_AMOUNT"
            );
        }
    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(block) {
        this.assertActive();

        if (!block || typeof block !== "object") {
            throw new BlocksIndexError(
                "Block must be an object",
                "INVALID_BLOCK"
            );
        }

        const height = this.validateHeight(block.height);
        const hash = this.validateHash(block.hash);

        if (
            block.previousHash !== undefined &&
            block.previousHash !== null &&
            typeof block.previousHash !== "string"
        ) {
            throw new BlocksIndexError(
                "Invalid previousHash",
                "INVALID_PREVIOUS_HASH"
            );
        }

        if (
            block.validator !== undefined &&
            block.validator !== null &&
            typeof block.validator !== "string"
        ) {
            throw new BlocksIndexError(
                "Invalid validator",
                "INVALID_VALIDATOR"
            );
        }

        if (
            block.timestamp !== undefined &&
            (
                !Number.isFinite(Number(block.timestamp)) ||
                Number(block.timestamp) < 0
            )
        ) {
            throw new BlocksIndexError(
                "Invalid block timestamp",
                "INVALID_BLOCK_TIMESTAMP"
            );
        }

        if (
            block.transactions !== undefined &&
            !Array.isArray(block.transactions)
        ) {
            throw new BlocksIndexError(
                "Block transactions must be an array",
                "INVALID_BLOCK_TRANSACTIONS"
            );
        }

        const transactions = this.clone(
            block.transactions || []
        );

        const feeTotal = this.toBigInt(
            block.feeTotal ?? 0,
            "feeTotal"
        );

        return {
            height,
            hash,
            previousHash: block.previousHash ?? null,
            validator: block.validator ?? null,
            timestamp: Number(block.timestamp ?? Date.now()),

            transactionCount: transactions.length,
            transactions,

            merkleRoot: block.merkleRoot ?? null,
            stateRoot: block.stateRoot ?? null,

            size: Number(block.size ?? 0),
            feeTotal: feeTotal.toString()
        };
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(block) {
        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.set !== "function") {
            throw new BlocksIndexError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `block:${block.height}`,
            this.clone(block)
        );

        await this.storage.set(
            `blockhash:${block.hash}`,
            block.height
        );

        return true;
    }

    /*
    ==========================================
    INDEX BLOCK
    ==========================================
    */

    async index(block) {
        this.assertActive();

        const normalized = this.normalize(block);

        const existingHeight = this.byHeight.get(
            normalized.height
        );

        const existingHashHeight = this.byHash.get(
            normalized.hash
        );

        if (
            existingHashHeight !== undefined &&
            existingHashHeight !== normalized.height
        ) {
            throw new BlocksIndexError(
                "Block hash is already assigned to another height",
                "BLOCK_HASH_CONFLICT"
            );
        }

        if (
            existingHeight &&
            existingHeight.hash !== normalized.hash
        ) {
            throw new BlocksIndexError(
                "A different block already exists at this height",
                "BLOCK_HEIGHT_CONFLICT"
            );
        }

        const isUpdate = Boolean(existingHeight);

        const previous = existingHeight
            ? this.clone(existingHeight)
            : null;

        const previousFee = previous
            ? this.toBigInt(previous.feeTotal, "previous feeTotal")
            : 0n;

        const newFee = this.toBigInt(
            normalized.feeTotal,
            "feeTotal"
        );

        const previousValidator = previous?.validator ?? null;

        try {
            /*
             * Persist before changing in-memory indexes.
             */
            await this.persist(normalized);

            this.byHeight.set(
                normalized.height,
                normalized
            );

            this.byHash.set(
                normalized.hash,
                normalized.height
            );

            this.updateValidatorIndex(
                normalized,
                previousValidator
            );

            this.updateLatest();

            if (!isUpdate) {
                this.metrics.indexed++;
                this.metrics.totalTransactions +=
                    normalized.transactionCount;
            } else {
                this.metrics.updated++;

                this.metrics.totalTransactions +=
                    normalized.transactionCount -
                    previous.transactionCount;
            }

            this.metrics.totalFees +=
                newFee - previousFee;

            this.recalculateChainMetrics();

            return true;

        } catch (error) {
            this.metrics.errors++;

            throw error;
        }
    }

    /*
    ==========================================
    VALIDATOR INDEX
    ==========================================
    */

    updateValidatorIndex(block, previousValidator = null) {
        if (
            previousValidator &&
            previousValidator !== block.validator
        ) {
            const oldBlocks = this.validatorBlocks.get(
                previousValidator
            );

            if (oldBlocks) {
                const filtered = oldBlocks.filter(
                    height => height !== block.height
                );

                if (filtered.length) {
                    this.validatorBlocks.set(
                        previousValidator,
                        filtered
                    );
                } else {
                    this.validatorBlocks.delete(
                        previousValidator
                    );
                }
            }
        }

        if (!block.validator) {
            return;
        }

        if (!this.validatorBlocks.has(block.validator)) {
            this.validatorBlocks.set(
                block.validator,
                []
            );
        }

        const heights = this.validatorBlocks.get(
            block.validator
        );

        if (!heights.includes(block.height)) {
            heights.push(block.height);
            heights.sort((a, b) => a - b);
        }
    }

    async indexValidator(block) {
        this.assertActive();

        if (!block?.validator) {
            return false;
        }

        this.updateValidatorIndex(block);
        return true;
    }

    /*
    ==========================================
    LATEST BLOCKS
    ==========================================
    */

    updateLatest() {
        const limit = this.getLatestLimit();

        this.latestBlocks = Array.from(
            this.byHeight.values()
        )
            .sort((a, b) => b.height - a.height)
            .slice(0, limit);
    }

    async updateLatestBlock(block) {
        this.assertActive();

        if (!block || !this.byHeight.has(block.height)) {
            return false;
        }

        this.updateLatest();
        return true;
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    recalculateChainMetrics() {
        const heights = Array.from(
            this.byHeight.keys()
        );

        if (!heights.length) {
            this.metrics.highestBlock = 0;
            this.metrics.latestHash = null;
            this.metrics.genesisHash = null;
            this.metrics.totalTransactions = 0;
            this.metrics.totalFees = 0n;
            return;
        }

        const highest = Math.max(...heights);
        const latest = this.byHeight.get(highest);
        const genesis = this.byHeight.get(0);

        this.metrics.highestBlock = highest;
        this.metrics.latestHash = latest.hash;
        this.metrics.genesisHash = genesis?.hash ?? null;

        let totalTransactions = 0;
        let totalFees = 0n;

        for (const block of this.byHeight.values()) {
            totalTransactions += block.transactionCount;
            totalFees += this.toBigInt(
                block.feeTotal,
                "feeTotal"
            );
        }

        this.metrics.totalTransactions = totalTransactions;
        this.metrics.totalFees = totalFees;
    }

    async updateMetrics(block) {
        this.assertActive();

        if (!block || !this.byHeight.has(block.height)) {
            return false;
        }

        this.recalculateChainMetrics();
        return true;
    }

    /*
    ==========================================
    GET BLOCK
    ==========================================
    */

    getBlock(height) {
        this.assertActive();

        const block = this.byHeight.get(
            Number(height)
        );

        return block ? this.clone(block) : null;
    }

    /*
    ==========================================
    GET BY HASH
    ==========================================
    */

    getByHash(hash) {
        this.assertActive();

        const height = this.byHash.get(hash);

        if (height === undefined) {
            return null;
        }

        return this.getBlock(height);
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(hash) {
        this.assertActive();
        return this.byHash.has(hash);
    }

    /*
    ==========================================
    RANGE
    ==========================================
    */

    range(start, end) {
        this.assertActive();

        const from = this.validateHeight(start);
        const to = this.validateHeight(end);

        if (to < from) {
            return [];
        }

        const result = [];

        for (let height = from; height <= to; height++) {
            const block = this.byHeight.get(height);

            if (block) {
                result.push(this.clone(block));
            }
        }

        return result;
    }

    /*
    ==========================================
    LATEST BLOCKS
    ==========================================
    */

    latest(limit = 20) {
        this.assertActive();

        const count = Number(limit);

        if (
            !Number.isSafeInteger(count) ||
            count < 0
        ) {
            throw new BlocksIndexError(
                "Invalid latest limit",
                "INVALID_LIMIT"
            );
        }

        return this.latestBlocks
            .slice(0, count)
            .map(block => this.clone(block));
    }

    /*
    ==========================================
    VALIDATOR BLOCKS
    ==========================================
    */

    blocksByValidator(validator, limit = 100) {
        this.assertActive();

        const count = Number(limit);

        if (
            !Number.isSafeInteger(count) ||
            count < 0
        ) {
            throw new BlocksIndexError(
                "Invalid validator limit",
                "INVALID_LIMIT"
            );
        }

        const heights = this.validatorBlocks.get(
            validator
        ) || [];

        return heights
            .slice(-count)
            .map(height => this.byHeight.get(height))
            .filter(Boolean)
            .map(block => this.clone(block));
    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    latestHeight() {
        this.assertActive();
        return this.metrics.highestBlock;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(block) {
        if (!block || typeof block !== "object") {
            throw new BlocksIndexError(
                "Block must be an object",
                "INVALID_BLOCK"
            );
        }

        return crypto
            .createHash("sha256")
            .update(JSON.stringify(block))
            .digest("hex");
    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    estimateTPS(blocks = 100) {
        this.assertActive();

        const count = Number(blocks);

        if (
            !Number.isSafeInteger(count) ||
            count < 2
        ) {
            return 0;
        }

        const recent = this.latest(count);

        if (recent.length < 2) {
            return 0;
        }

        const totalTransactions = recent.reduce(
            (sum, block) => sum + block.transactionCount,
            0
        );

        const first = recent[recent.length - 1];
        const last = recent[0];

        /*
         * Timestamps are interpreted as milliseconds,
         * matching the original V3 implementation.
         */
        const seconds = Math.abs(
            last.timestamp - first.timestamp
        ) / 1000;

        if (!Number.isFinite(seconds) || seconds <= 0) {
            return 0;
        }

        return Number(
            (totalTransactions / seconds).toFixed(2)
        );
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        this.assertActive();

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            "blocks.latest",
            this.latest(50)
        );

        await this.cache.set(
            "blocks.height",
            this.latestHeight()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this.assertActive();

        return {
            indexedBlocks: this.byHeight.size,
            indexedOperations: this.metrics.indexed,
            updatedBlocks: this.metrics.updated,
            highestBlock: this.metrics.highestBlock,
            totalTransactions: this.metrics.totalTransactions,
            totalFees: this.metrics.totalFees.toString(),
            validators: this.validatorBlocks.size,
            estimatedTPS: this.estimateTPS(),
            latestHash: this.metrics.latestHash,
            genesisHash: this.metrics.genesisHash,
            errors: this.metrics.errors
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: !this.destroyed,
            indexedBlocks: this.byHeight.size,
            highestBlock: this.metrics.highestBlock,
            latestHash: this.metrics.latestHash,
            pendingOperations: this.pending.size,
            errors: this.metrics.errors,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.pending.size > 0) {
            throw new BlocksIndexError(
                "Cannot destroy while operations are pending",
                "OPERATIONS_PENDING"
            );
        }

        this.byHeight.clear();
        this.byHash.clear();
        this.validatorBlocks.clear();
        this.latestBlocks = [];

        this.destroyed = true;

        return true;
    }

}

module.exports = BlocksIndex;
module.exports.BlocksIndexError = BlocksIndexError;
