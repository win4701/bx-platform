
"use strict";

/*
=====================================================
BXS NETWORK
FINALITY ENGINE
Version: 4.2.0
=====================================================

Features:
- Sequential block finalization
- Block hash and parent validation
- BigInt-safe block heights
- Consensus certificate verification
- Immutable block snapshots
- Finality hash generation
- Checkpoint management
- Rollback protection
- Finalized block audit
- Bounded storage
- Safe event notifications
- Independent engine instances

SECURITY:
A boolean votes.approved is NOT a consensus certificate.
A real cryptographic certificate verifier must be
configured before blocks can be committed.

This module does not implement BXS consensus
cryptography or persistent storage.
=====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

const VERSION = "4.2.0";
const FINALITY_PROTOCOL = "BXS-FINALITY-V4";
const CHECKPOINT_PROTOCOL = "BXS-CHECKPOINT-V4";

// =====================================================
// HELPERS
// =====================================================

function isPlainObject(value) {
    if (!value || typeof value !== "object") {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function clone(value, seen = new WeakMap()) {
    if (value === null || typeof value !== "object") {
        return value;
    }

    if (seen.has(value)) {
        return seen.get(value);
    }

    if (Array.isArray(value)) {
        const result = [];
        seen.set(value, result);

        for (const item of value) {
            result.push(clone(item, seen));
        }

        return result;
    }

    if (!isPlainObject(value)) {
        throw new TypeError(
            "Finality data must contain only plain objects and arrays"
        );
    }

    const result = Object.create(
        Object.getPrototypeOf(value)
    );

    seen.set(value, result);

    for (const key of Object.keys(value)) {
        if (
            key === "__proto__" ||
            key === "prototype" ||
            key === "constructor"
        ) {
            throw new TypeError(
                `Unsafe object key: ${key}`
            );
        }

        result[key] = clone(value[key], seen);
    }

    return result;
}

function deepFreeze(value, seen = new WeakSet()) {
    if (
        value === null ||
        typeof value !== "object" ||
        seen.has(value)
    ) {
        return value;
    }

    seen.add(value);

    for (const key of Object.keys(value)) {
        deepFreeze(value[key], seen);
    }

    return Object.freeze(value);
}

function safeEmit(emitter, eventName, payload) {
    const listeners = emitter.listeners(eventName);

    for (const listener of listeners) {
        try {
            const result = listener.call(
                emitter,
                payload
            );

            if (
                result &&
                typeof result.then === "function"
            ) {
                result.catch(() => {
                    // Listener failures must not undo finalization.
                });
            }
        } catch (_) {
            // Event observers cannot change committed state.
        }
    }
}

// =====================================================
// FINALITY ENGINE
// =====================================================

class BXFinalityEngine extends EventEmitter {

    constructor(config = {}) {
        super();

        if (!isPlainObject(config)) {
            throw new TypeError(
                "Finality configuration must be a plain object"
            );
        }

        this.config = {
            finalityDepth: config.finalityDepth ?? 10,
            checkpointInterval: config.checkpointInterval ?? 100,
            maxBlocks: config.maxBlocks ?? 100000,
            maxCheckpoints: config.maxCheckpoints ?? 10000,

            /*
             * Must verify the real BXS consensus certificate.
             * Default is fail-closed.
             */
            verifyCertificate:
                config.verifyCertificate ?? null
        };

        this.finalizedBlocks = new Map();
        this.checkpoints = new Map();

        this.commitLocks = new Set();
        this.closed = false;

        this.statistics = {
            finalizedBlocks: 0,
            rejectedBlocks: 0,
            checkpoints: 0,
            duplicateBlocks: 0,
            invalidBlocks: 0,
            verificationFailures: 0,
            certificateFailures: 0,
            sequenceFailures: 0
        };

        this.validateConfig();
    }

    get VERSION() {
        return VERSION;
    }

    // =================================================
    // CONFIGURATION
    // =================================================

    validateConfig() {
        if (
            !Number.isSafeInteger(this.config.finalityDepth) ||
            this.config.finalityDepth < 0
        ) {
            throw new RangeError(
                "finalityDepth must be a non-negative safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.checkpointInterval) ||
            this.config.checkpointInterval < 1
        ) {
            throw new RangeError(
                "checkpointInterval must be a positive safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxBlocks) ||
            this.config.maxBlocks < 1
        ) {
            throw new RangeError(
                "maxBlocks must be a positive safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxCheckpoints) ||
            this.config.maxCheckpoints < 0
        ) {
            throw new RangeError(
                "maxCheckpoints must be a non-negative safe integer"
            );
        }

        if (
            this.config.verifyCertificate !== null &&
            typeof this.config.verifyCertificate !== "function"
        ) {
            throw new TypeError(
                "verifyCertificate must be a function or null"
            );
        }

        return true;
    }

    setCertificateVerifier(verifier) {
        if (typeof verifier !== "function") {
            throw new TypeError(
                "Certificate verifier must be a function"
            );
        }

        if (this.commitLocks.size > 0) {
            throw new Error(
                "Cannot change verifier while commits are pending"
            );
        }

        this.config.verifyCertificate = verifier;

        return true;
    }

    // =================================================
    // BASIC VALIDATION
    // =================================================

    validateHeight(height) {
        return (
            Number.isSafeInteger(height) &&
            height >= 0
        );
    }

    validateHash(hash) {
        return (
            typeof hash === "string" &&
            hash.length > 0 &&
            hash.length <= 256 &&
            hash.trim() === hash
        );
    }

    validateBlock(block) {
        if (
            !block ||
            typeof block !== "object" ||
            Array.isArray(block)
        ) {
            return false;
        }

        if (!this.validateHeight(block.height)) {
            return false;
        }

        if (!this.validateHash(block.hash)) {
            return false;
        }

        if (
            typeof block.timestamp !== "number" ||
            !Number.isFinite(block.timestamp) ||
            block.timestamp < 0
        ) {
            return false;
        }

        if (
            block.previousHash !== undefined &&
            block.previousHash !== null &&
            typeof block.previousHash !== "string"
        ) {
            return false;
        }

        if (
            block.proposer !== undefined &&
            block.proposer !== null &&
            typeof block.proposer !== "string" &&
            !isPlainObject(block.proposer)
        ) {
            return false;
        }

        if (
            block.transactions !== undefined &&
            !Array.isArray(block.transactions)
        ) {
            return false;
        }

        return true;
    }

    // =================================================
    // HASH UTILITIES
    // =================================================

    hashValue(value) {
        if (typeof value !== "string") {
            throw new TypeError(
                "Hash input must be a string"
            );
        }

        return crypto
            .createHash("sha256")
            .update(value, "utf8")
            .digest("hex");
    }

    canonicalBlockPayload(block) {
        if (!this.validateBlock(block)) {
            throw new Error(
                "Cannot hash an invalid block"
            );
        }

        return {
            protocol: FINALITY_PROTOCOL,
            height: block.height,
            hash: block.hash,
            previousHash: block.previousHash ?? null,
            proposer:
                typeof block.proposer === "object"
                    ? block.proposer?.id ?? null
                    : block.proposer ?? null,
            timestamp: block.timestamp
        };
    }

    calculateFinalityHash(block) {
        return this.hashValue(
            JSON.stringify(
                this.canonicalBlockPayload(block)
            )
        );
    }

    // =================================================
    // SEQUENCE VALIDATION
    // =================================================

    validateSequence(block) {
        if (!this.validateBlock(block)) {
            return {
                valid: false,
                reason: "INVALID_BLOCK"
            };
        }

        if (this.finalizedBlocks.has(block.height)) {
            return {
                valid: false,
                reason: "HEIGHT_ALREADY_FINALIZED"
            };
        }

        const latest = this.latest();

        if (!latest) {
            if (block.height !== 0) {
                return {
                    valid: false,
                    reason: "INVALID_GENESIS_HEIGHT"
                };
            }

            if (
                block.previousHash !== undefined &&
                block.previousHash !== null &&
                block.previousHash !== ""
            ) {
                return {
                    valid: false,
                    reason: "INVALID_GENESIS_PARENT"
                };
            }

            return { valid: true };
        }

        if (block.height !== latest.height + 1) {
            return {
                valid: false,
                reason: "INVALID_BLOCK_HEIGHT"
            };
        }

        if (block.previousHash !== latest.hash) {
            return {
                valid: false,
                reason: "PREVIOUS_HASH_MISMATCH"
            };
        }

        if (block.timestamp < latest.timestamp) {
            return {
                valid: false,
                reason: "INVALID_BLOCK_TIMESTAMP"
            };
        }

        return { valid: true };
    }

    // =================================================
    // CONSENSUS CERTIFICATE
    // =================================================

    async verifyConsensusCertificate(block, votes) {
        if (
            !votes ||
            typeof votes !== "object" ||
            Array.isArray(votes)
        ) {
            return false;
        }

        /*
         * A plain approved flag is never sufficient.
         */

        if (
            votes.approved !== true ||
            votes.blockHash !== block.hash
        ) {
            return false;
        }

        const verifier = this.config.verifyCertificate;

        if (typeof verifier !== "function") {
            return false;
        }

        if (
            !votes.certificate ||
            typeof votes.certificate !== "object"
        ) {
            return false;
        }

        try {
            const result = await verifier({
                block: clone(block),
                certificate: clone(votes.certificate),
                roundId: votes.roundId ?? null,
                blockHash: block.hash
            });

            return result === true;

        } catch (_) {
            return false;
        }
    }

    validateVotingResult(block, votes) {
        return Boolean(
            votes &&
            typeof votes === "object" &&
            votes.approved === true &&
            votes.blockHash === block.hash &&
            votes.certificate &&
            typeof votes.certificate === "object"
        );
    }

    // =================================================
    // COMMIT BLOCK
    // =================================================

    async commit({ block, votes } = {}) {
        if (this.closed) {
            throw new Error(
                "Finality engine is closed"
            );
        }

        if (!this.validateBlock(block)) {
            this.statistics.invalidBlocks++;
            this.statistics.rejectedBlocks++;

            return false;
        }

        const height = block.height;

        /*
         * Protect against concurrent commits at the same height.
         */

        if (this.commitLocks.has(height)) {
            this.statistics.duplicateBlocks++;

            throw new Error(
                "A commit for this block height is already pending"
            );
        }

        if (this.finalizedBlocks.has(height)) {
            this.statistics.duplicateBlocks++;
            this.statistics.rejectedBlocks++;

            return false;
        }

        if (
            this.finalizedBlocks.size >=
            this.config.maxBlocks
        ) {
            throw new Error(
                "Maximum finalized blocks limit reached"
            );
        }

        if (!this.validateVotingResult(block, votes)) {
            this.statistics.rejectedBlocks++;

            safeEmit(this, "block:rejected", {
                height,
                hash: block.hash,
                reason: "INVALID_CONSENSUS_CERTIFICATE"
            });

            return false;
        }

        this.commitLocks.add(height);

        try {
            /*
             * Verify certificate before storing anything.
             */

            const certificateValid =
                await this.verifyConsensusCertificate(
                    block,
                    votes
                );

            if (!certificateValid) {
                this.statistics.certificateFailures++;
                this.statistics.verificationFailures++;
                this.statistics.rejectedBlocks++;

                safeEmit(this, "block:rejected", {
                    height,
                    hash: block.hash,
                    reason: "CERTIFICATE_VERIFICATION_FAILED"
                });

                return false;
            }

            /*
             * Re-check mutable state after awaiting verifier.
             */

            if (this.closed) {
                throw new Error(
                    "Finality engine closed during verification"
                );
            }

            if (this.finalizedBlocks.has(height)) {
                this.statistics.duplicateBlocks++;
                this.statistics.rejectedBlocks++;

                return false;
            }

            if (
                this.finalizedBlocks.size >=
                this.config.maxBlocks
            ) {
                throw new Error(
                    "Maximum finalized blocks limit reached"
                );
            }

            const sequence = this.validateSequence(block);

            if (!sequence.valid) {
                this.statistics.invalidBlocks++;
                this.statistics.sequenceFailures++;
                this.statistics.rejectedBlocks++;

                safeEmit(this, "block:rejected", {
                    height,
                    hash: block.hash,
                    reason: sequence.reason
                });

                return false;
            }

            /*
             * Create a safe, independent block snapshot.
             */

            let finalizedBlock;

            try {
                finalizedBlock = clone(block);
            } catch (_) {
                this.statistics.invalidBlocks++;
                this.statistics.rejectedBlocks++;

                return false;
            }

            finalizedBlock.finalized = true;
            finalizedBlock.finalizedAt = Date.now();

            finalizedBlock.finalityHash =
                this.calculateFinalityHash(finalizedBlock);

            /*
             * Store certificate separately from the block hash.
             * The finality hash remains a local integrity digest.
             */

            finalizedBlock.certificate = clone(
                votes.certificate
            );

            deepFreeze(finalizedBlock);

            /*
             * Store only after all validation succeeds.
             */

            this.finalizedBlocks.set(
                height,
                finalizedBlock
            );

            this.statistics.finalizedBlocks++;

            safeEmit(
                this,
                "block:finalized",
                clone(finalizedBlock)
            );

            this.createCheckpoint(finalizedBlock);

            return true;

        } finally {
            this.commitLocks.delete(height);
        }
    }

    // =================================================
    // VERIFY FINALITY HASH
    // =================================================

    verify(block) {
        if (
            !this.validateBlock(block) ||
            block.finalized !== true ||
            typeof block.finalityHash !== "string" ||
            !/^[a-f0-9]{64}$/i.test(block.finalityHash)
        ) {
            return false;
        }

        try {
            const expected = this.calculateFinalityHash(
                block
            );

            const actualBuffer = Buffer.from(
                block.finalityHash,
                "hex"
            );

            const expectedBuffer = Buffer.from(
                expected,
                "hex"
            );

            if (
                actualBuffer.length !== 32 ||
                expectedBuffer.length !== 32
            ) {
                return false;
            }

            return crypto.timingSafeEqual(
                actualBuffer,
                expectedBuffer
            );

        } catch (_) {
            this.statistics.verificationFailures++;
            return false;
        }
    }

    // =================================================
    // VERIFY STORED BLOCK
    // =================================================

    verifyStoredBlock(height) {
        const block = this.getBlock(height);

        if (!block || !this.verify(block)) {
            this.statistics.verificationFailures++;
            return false;
        }

        if (height === 0) {
            return (
                block.previousHash === undefined ||
                block.previousHash === null ||
                block.previousHash === ""
            );
        }

        const previous = this.getBlock(height - 1);

        if (
            !previous ||
            block.previousHash !== previous.hash
        ) {
            this.statistics.verificationFailures++;
            return false;
        }

        return true;
    }

    // =================================================
    // VERIFY STORED CERTIFICATE
    // =================================================

    async verifyStoredCertificate(height) {
        const block = this.getBlock(height);

        if (
            !block ||
            !block.certificate ||
            typeof this.config.verifyCertificate !== "function"
        ) {
            return false;
        }

        try {
            const result = await this.config.verifyCertificate({
                block: clone(block),
                certificate: clone(block.certificate),
                roundId: block.roundId ?? null,
                blockHash: block.hash
            });

            return result === true;

        } catch (_) {
            this.statistics.verificationFailures++;
            return false;
        }
    }

    // =================================================
    // GET BLOCK
    // =================================================

    getBlock(height) {
        if (!this.validateHeight(height)) {
            return null;
        }

        const block = this.finalizedBlocks.get(height);

        return block ? clone(block) : null;
    }

    // =================================================
    // GET LATEST
    // =================================================

    latest() {
        if (!this.finalizedBlocks.size) {
            return null;
        }

        let latestHeight = -1;

        for (const height of this.finalizedBlocks.keys()) {
            if (height > latestHeight) {
                latestHeight = height;
            }
        }

        return this.getBlock(latestHeight);
    }

    // =================================================
    // CHECKPOINTS
    // =================================================

    createCheckpoint(block) {
        if (
            !this.validateBlock(block) ||
            block.finalized !== true ||
            block.height % this.config.checkpointInterval !== 0
        ) {
            return null;
        }

        const existing = this.checkpoints.get(
            block.height
        );

        if (existing) {
            return clone(existing);
        }

        if (
            this.checkpoints.size >=
            this.config.maxCheckpoints
        ) {
            safeEmit(this, "checkpoint:limit", {
                height: block.height
            });

            return null;
        }

        const payload = {
            protocol: CHECKPOINT_PROTOCOL,
            height: block.height,
            hash: block.hash,
            finalityHash: block.finalityHash,
            timestamp: block.finalizedAt
        };

        const checkpoint = {
            ...payload,
            checkpointHash: this.hashValue(
                JSON.stringify(payload)
            )
        };

        deepFreeze(checkpoint);

        this.checkpoints.set(
            block.height,
            checkpoint
        );

        this.statistics.checkpoints++;

        safeEmit(
            this,
            "checkpoint:created",
            clone(checkpoint)
        );

        return clone(checkpoint);
    }

    getCheckpoint(height) {
        if (!this.validateHeight(height)) {
            return null;
        }

        const checkpoint = this.checkpoints.get(height);

        return checkpoint ? clone(checkpoint) : null;
    }

    verifyCheckpoint(height) {
        const checkpoint = this.checkpoints.get(height);

        if (!checkpoint) {
            return false;
        }

        const block = this.finalizedBlocks.get(height);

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

    // =================================================
    // FINALITY DEPTH
    // =================================================

    isFinal(height) {
        if (!this.validateHeight(height)) {
            return false;
        }

        const block = this.finalizedBlocks.get(height);
        const latest = this.latest();

        if (!block || !latest) {
            return false;
        }

        return (
            latest.height - height >=
            this.config.finalityDepth
        );
    }

    // =================================================
    // ROLLBACK PROTECTION
    // =================================================

    canRollback(height) {
        if (!this.validateHeight(height)) {
            return false;
        }

        const block = this.finalizedBlocks.get(height);

        /*
         * Unknown blocks are not managed by this engine.
         */

        if (!block) {
            return true;
        }

        if (
            block.locked === true ||
            this.isFinal(height)
        ) {
            return false;
        }

        /*
         * Finalized blocks are immutable records.
         * This method only reports rollback policy.
         */

        return true;
    }

    // =================================================
    // LOCK BLOCK
    // =================================================

    lockBlock(height) {
        if (!this.validateHeight(height)) {
            return false;
        }

        const block = this.finalizedBlocks.get(height);

        if (!block) {
            return false;
        }

        if (block.locked === true) {
            return true;
        }

        const lockedBlock = clone(block);

        lockedBlock.locked = true;

        deepFreeze(lockedBlock);

        this.finalizedBlocks.set(
            height,
            lockedBlock
        );

        safeEmit(this, "block:locked", {
            height,
            hash: lockedBlock.hash
        });

        return true;
    }

    // =================================================
    // CHAIN STATE
    // =================================================

    chainState() {
        const latest = this.latest();

        return {
            version: VERSION,
            finalized: this.finalizedBlocks.size,
            checkpoints: this.checkpoints.size,
            latestHeight: latest ? latest.height : -1,
            latestHash: latest ? latest.hash : null,
            certificateVerifierConfigured:
                typeof this.config.verifyCertificate === "function"
        };
    }

    // =================================================
    // AUDIT
    // =================================================

    audit(height) {
        const block = this.finalizedBlocks.get(height);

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
            verified: this.verifyStoredBlock(height),
            checkpointVerified:
                this.checkpoints.has(height)
                    ? this.verifyCheckpoint(height)
                    : null
        };
    }

    // =================================================
    // HEALTH
    // =================================================

    health() {
        const latest = this.latest();

        const sequenceHealthy = latest
            ? this.verifyStoredBlock(latest.height)
            : true;

        const verifierConfigured =
            typeof this.config.verifyCertificate === "function";

        return {
            version: VERSION,
            status: this.closed ? "CLOSED" : "READY",
            finalizedBlocks: this.finalizedBlocks.size,
            checkpoints: this.checkpoints.size,
            pendingCommits: this.commitLocks.size,
            finalityDepth: this.config.finalityDepth,
            latestHeight: latest ? latest.height : -1,
            latestHash: latest ? latest.hash : null,
            certificateVerifierConfigured: verifierConfigured,
            sequenceHealthy,
            healthy:
                !this.closed &&
                sequenceHealthy &&
                verifierConfigured
        };
    }

    // =================================================
    // STATISTICS
    // =================================================

    statisticsReport() {
        return {
            version: VERSION,
            ...this.statistics,
            finalized: this.finalizedBlocks.size,
            checkpoints: this.checkpoints.size,
            pendingCommits: this.commitLocks.size
        };
    }

    // =================================================
    // SNAPSHOT
    // =================================================

    snapshot() {
        const latest = this.latest();

        return {
            version: VERSION,
            finalizedBlocks: this.finalizedBlocks.size,
            latest,
            checkpoints: this.checkpoints.size,
            statistics: this.statisticsReport()
        };
    }

    // =================================================
    // RESET
    // =================================================

    reset() {
        if (this.commitLocks.size > 0) {
            throw new Error(
                "Cannot reset while block commits are pending"
            );
        }

        this.finalizedBlocks.clear();
        this.checkpoints.clear();

        this.statistics = {
            finalizedBlocks: 0,
            rejectedBlocks: 0,
            checkpoints: 0,
            duplicateBlocks: 0,
            invalidBlocks: 0,
            verificationFailures: 0,
            certificateFailures: 0,
            sequenceFailures: 0
        };

        this.closed = false;

        return true;
    }

    // =================================================
    // DESTROY
    // =================================================

    destroy() {
        if (this.commitLocks.size > 0) {
            throw new Error(
                "Cannot destroy while block commits are pending"
            );
        }

        this.closed = true;

        this.removeAllListeners();

        return true;
    }
}

// =====================================================
// EXPORT
// =====================================================

const finality = new BXFinalityEngine();

module.exports = finality;
module.exports.BXFinalityEngine = BXFinalityEngine;
