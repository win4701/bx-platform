'use strict';

/*
=====================================================
BXS NETWORK
FINALITY ENGINE
Version: 3.0.0
=====================================================

Responsibilities:
- Block finalization
- Block sequence validation
- Finality hash generation
- Checkpoint management
- Finality verification
- Rollback protection
- Finalized block audit
- Statistics and health

IMPORTANT:
This module provides local finality management.
Distributed consensus safety requires additional
network-level validation and persistent storage.
=====================================================
*/

const crypto = require('crypto');
const EventEmitter = require('events');

class BXFinalityEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        this.config = {
            finalityDepth: config.finalityDepth ?? 10,
            checkpointInterval: config.checkpointInterval ?? 100,
            maxBlocks: config.maxBlocks ?? 100000
        };

        this.finalizedBlocks = new Map();
        this.checkpoints = new Map();

        this.statistics = {
            finalizedBlocks: 0,
            rejectedBlocks: 0,
            checkpoints: 0,
            duplicateBlocks: 0,
            invalidBlocks: 0,
            verificationFailures: 0
        };

        this.validateConfig();

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isSafeInteger(this.config.finalityDepth) ||
            this.config.finalityDepth < 0
        ) {
            throw new RangeError(
                'finalityDepth must be a non-negative integer'
            );
        }

        if (
            !Number.isSafeInteger(this.config.checkpointInterval) ||
            this.config.checkpointInterval < 1
        ) {
            throw new RangeError(
                'checkpointInterval must be a positive integer'
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxBlocks) ||
            this.config.maxBlocks < 1
        ) {
            throw new RangeError(
                'maxBlocks must be a positive integer'
            );
        }

    }

    /* =====================================================
       VALIDATE BLOCK STRUCTURE
    ===================================================== */

    validateBlock(block) {

        if (
            !block ||
            typeof block !== 'object' ||
            Array.isArray(block)
        ) {
            return false;
        }

        if (
            !Number.isSafeInteger(block.height) ||
            block.height < 0
        ) {
            return false;
        }

        if (
            typeof block.hash !== 'string' ||
            block.hash.trim() === ''
        ) {
            return false;
        }

        if (
            typeof block.timestamp !== 'number' ||
            !Number.isFinite(block.timestamp) ||
            block.timestamp < 0
        ) {
            return false;
        }

        if (
            block.previousHash !== undefined &&
            block.previousHash !== null &&
            typeof block.previousHash !== 'string'
        ) {
            return false;
        }

        return true;

    }

    /* =====================================================
       HASH UTILITIES
    ===================================================== */

    hashValue(value) {

        return crypto
            .createHash('sha256')
            .update(value, 'utf8')
            .digest('hex');

    }

    /* =====================================================
       FINALITY HASH
    ===================================================== */

    calculateFinalityHash(block) {

        if (!this.validateBlock(block)) {
            throw new Error(
                'Cannot calculate finality hash for invalid block'
            );
        }

        const payload = JSON.stringify({
            protocol: 'BXS-FINALITY-V3',
            height: block.height,
            hash: block.hash,
            previousHash: block.previousHash ?? null,
            proposer: block.proposer?.id ?? block.proposer ?? null,
            timestamp: block.timestamp
        });

        return this.hashValue(payload);

    }

    /* =====================================================
       BLOCK SEQUENCE VALIDATION
    ===================================================== */

    validateSequence(block) {

        if (!this.validateBlock(block)) {
            return {
                valid: false,
                reason: 'INVALID_BLOCK'
            };
        }

        if (this.finalizedBlocks.has(block.height)) {
            return {
                valid: false,
                reason: 'HEIGHT_ALREADY_FINALIZED'
            };
        }

        const latest = this.latest();

        // Genesis block.
        if (!latest) {

            if (block.height !== 0) {
                return {
                    valid: false,
                    reason: 'INVALID_GENESIS_HEIGHT'
                };
            }

            return {
                valid: true
            };

        }

        if (block.height !== latest.height + 1) {
            return {
                valid: false,
                reason: 'INVALID_BLOCK_HEIGHT'
            };
        }

        if (
            typeof block.previousHash !== 'string' ||
            block.previousHash !== latest.hash
        ) {
            return {
                valid: false,
                reason: 'PREVIOUS_HASH_MISMATCH'
            };
        }

        if (block.timestamp < latest.timestamp) {
            return {
                valid: false,
                reason: 'INVALID_BLOCK_TIMESTAMP'
            };
        }

        return {
            valid: true
        };

    }

    /* =====================================================
       VALIDATE VOTING RESULT
    ===================================================== */

    validateVotingResult(block, votes) {

        if (
            !votes ||
            typeof votes !== 'object' ||
            votes.approved !== true
        ) {
            return false;
        }

        if (
            votes.blockHash !== undefined &&
            votes.blockHash !== block.hash
        ) {
            return false;
        }

        return true;

    }

    /* =====================================================
       COMMIT BLOCK
    ===================================================== */

    async commit({ block, votes }) {

        if (!this.validateBlock(block)) {

            this.statistics.invalidBlocks++;

            this.statistics.rejectedBlocks++;

            return false;

        }

        if (this.finalizedBlocks.has(block.height)) {

            this.statistics.duplicateBlocks++;

            this.statistics.rejectedBlocks++;

            return false;

        }

        if (!this.validateVotingResult(block, votes)) {

            this.statistics.rejectedBlocks++;

            return false;

        }

        if (
            this.finalizedBlocks.size >=
            this.config.maxBlocks
        ) {

            throw new Error(
                'Maximum finalized blocks limit reached'
            );

        }

        const sequence = this.validateSequence(block);

        if (!sequence.valid) {

            this.statistics.invalidBlocks++;

            this.statistics.rejectedBlocks++;

            this.emit('block:rejected', {
                height: block.height,
                hash: block.hash,
                reason: sequence.reason
            });

            return false;

        }

        // Create an independent block snapshot.
        const finalizedBlock = {
            ...block,
            proposer: block.proposer &&
                typeof block.proposer === 'object'
                ? { ...block.proposer }
                : block.proposer,
            transactions: Array.isArray(block.transactions)
                ? block.transactions.map(tx =>
                    tx && typeof tx === 'object'
                        ? { ...tx }
                        : tx
                )
                : block.transactions
        };

        finalizedBlock.finalized = true;
        finalizedBlock.finalizedAt = Date.now();

        finalizedBlock.finalityHash =
            this.calculateFinalityHash(finalizedBlock);

        // Store immutable block data.
        Object.freeze(finalizedBlock);

        this.finalizedBlocks.set(
            finalizedBlock.height,
            finalizedBlock
        );

        this.statistics.finalizedBlocks++;

        this.emit(
            'block:finalized',
            finalizedBlock
        );

        this.createCheckpoint(finalizedBlock);

        return true;

    }

    /* =====================================================
       VERIFY FINALITY
    ===================================================== */

    verify(block) {

        if (!this.validateBlock(block)) {
            return false;
        }

        if (block.finalized !== true) {
            return false;
        }

        if (
            typeof block.finalityHash !== 'string' ||
            block.finalityHash.length !== 64
        ) {
            return false;
        }

        try {

            const expected = this.calculateFinalityHash(
                block
            );

            const actualBuffer = Buffer.from(
                block.finalityHash,
                'hex'
            );

            const expectedBuffer = Buffer.from(
                expected,
                'hex'
            );

            if (
                actualBuffer.length !== expectedBuffer.length
            ) {
                return false;
            }

            return crypto.timingSafeEqual(
                actualBuffer,
                expectedBuffer
            );

        } catch (error) {

            this.statistics.verificationFailures++;

            return false;

        }

    }

    /* =====================================================
       VERIFY STORED BLOCK
    ===================================================== */

    verifyStoredBlock(height) {

        const block = this.getBlock(height);

        if (!block) {
            return false;
        }

        if (!this.verify(block)) {
            this.statistics.verificationFailures++;
            return false;
        }

        if (height > 0) {

            const previous = this.getBlock(height - 1);

            if (
                !previous ||
                block.previousHash !== previous.hash
            ) {
                this.statistics.verificationFailures++;
                return false;
            }

        }

        return true;

    }

    /* =====================================================
       GET FINALIZED BLOCK
    ===================================================== */

    getBlock(height) {

        if (!Number.isSafeInteger(height) || height < 0) {
            return null;
        }

        return this.finalizedBlocks.get(height) || null;

    }

    /* =====================================================
       GET LATEST BLOCK
    ===================================================== */

    latest() {

        if (!this.finalizedBlocks.size) {
            return null;
        }

        const height = Math.max(
            ...this.finalizedBlocks.keys()
        );

        return this.finalizedBlocks.get(height) || null;

    }

    /* =====================================================
       CREATE CHECKPOINT
    ===================================================== */

    createCheckpoint(block) {

        if (
            !this.validateBlock(block) ||
            block.height % this.config.checkpointInterval !== 0
        ) {
            return null;
        }

        if (this.checkpoints.has(block.height)) {
            return this.checkpoints.get(block.height);
        }

        const checkpointPayload = {
            protocol: 'BXS-CHECKPOINT-V3',
            height: block.height,
            hash: block.hash,
            finalityHash: block.finalityHash,
            timestamp: block.finalizedAt
        };

        const checkpoint = Object.freeze({
            ...checkpointPayload,
            checkpointHash: this.hashValue(
                JSON.stringify(checkpointPayload)
            )
        });

        this.checkpoints.set(
            block.height,
            checkpoint
        );

        this.statistics.checkpoints++;

        this.emit(
            'checkpoint:created',
            checkpoint
        );

        return checkpoint;

    }

    /* =====================================================
       VERIFY CHECKPOINT
    ===================================================== */

    verifyCheckpoint(height) {

        const checkpoint = this.getCheckpoint(height);

        if (!checkpoint) {
            return false;
        }

        const block = this.getBlock(height);

        if (!block || !this.verify(block)) {
            return false;
        }

        const payload = {
            protocol: checkpoint.protocol,
            height: checkpoint.height,
            hash: checkpoint.hash,
            finalityHash: checkpoint.finalityHash,
            timestamp: checkpoint.timestamp
        };

        const expected = this.hashValue(
            JSON.stringify(payload)
        );

        return (
            checkpoint.checkpointHash === expected &&
            checkpoint.hash === block.hash &&
            checkpoint.finalityHash === block.finalityHash
        );

    }

    /* =====================================================
       GET CHECKPOINT
    ===================================================== */

    getCheckpoint(height) {

        if (!Number.isSafeInteger(height) || height < 0) {
            return null;
        }

        return this.checkpoints.get(height) || null;

    }

    /* =====================================================
       FINALITY DEPTH
    ===================================================== */

    isFinal(height) {

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            return false;
        }

        const block = this.getBlock(height);
        const latest = this.latest();

        if (!block || !latest) {
            return false;
        }

        return (
            latest.height - height >=
            this.config.finalityDepth
        );

    }

    /* =====================================================
       ROLLBACK PROTECTION
    ===================================================== */

    canRollback(height) {

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            return false;
        }

        const block = this.getBlock(height);

        if (!block) {
            return true;
        }

        if (block.locked === true) {
            return false;
        }

        if (this.isFinal(height)) {
            return false;
        }

        return true;

    }

    /* =====================================================
       LOCK BLOCK
    ===================================================== */

    lockBlock(height) {

        const block = this.getBlock(height);

        if (!block) {
            return false;
        }

        if (block.locked === true) {
            return true;
        }

        const lockedBlock = Object.freeze({
            ...block,
            locked: true
        });

        this.finalizedBlocks.set(
            height,
            lockedBlock
        );

        this.emit(
            'block:locked',
            {
                height,
                hash: lockedBlock.hash
            }
        );

        return true;

    }

    /* =====================================================
       CHAIN STATE
    ===================================================== */

    chainState() {

        const latest = this.latest();

        return {
            version: '3.0.0',

            finalized: this.finalizedBlocks.size,

            checkpoints: this.checkpoints.size,

            latestHeight: latest
                ? latest.height
                : -1,

            latestHash: latest
                ? latest.hash
                : null
        };

    }

    /* =====================================================
       AUDIT
    ===================================================== */

    audit(height) {

        const block = this.getBlock(height);

        if (!block) {
            return null;
        }

        return {
            height: block.height,
            hash: block.hash,
            previousHash: block.previousHash ?? null,
            finalized: block.finalized,
            finalizedAt: block.finalizedAt,
            finalityHash: block.finalityHash,
            locked: block.locked === true,
            verified: this.verifyStoredBlock(height)
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const latest = this.latest();

        return {
            version: '3.0.0',

            finalizedBlocks: this.finalizedBlocks.size,

            checkpoints: this.checkpoints.size,

            finalityDepth: this.config.finalityDepth,

            latestHeight: latest
                ? latest.height
                : -1,

            healthy: true
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statisticsReport() {

        return {
            version: '3.0.0',

            ...this.statistics,

            finalized: this.finalizedBlocks.size,

            checkpoints: this.checkpoints.size
        };

    }

    /* =====================================================
       SNAPSHOT
    ===================================================== */

    snapshot() {

        return {
            version: '3.0.0',

            finalizedBlocks: this.finalizedBlocks.size,

            latest: this.latest(),

            checkpoints: this.checkpoints.size,

            statistics: this.statisticsReport()
        };

    }

}

/*
=====================================================
EXPORT
=====================================================
*/

module.exports = new BXFinalityEngine();
