
"use strict";

/*
=====================================================
BXS NETWORK
CONSENSUS VOTING ENGINE
Version: 4.2.0
=====================================================

Features:
- Validator eligibility
- Immutable round validator snapshots
- Block-hash binding
- Mandatory signature verification
- Concurrent duplicate-vote protection
- Vote replay protection
- Configurable quorum
- BigInt quorum calculations
- Round expiration
- Missed-vote detection
- Bounded round storage
- Statistics and health

IMPORTANT:
The signature verifier must be configured with
the actual BXS cryptographic verification logic.

This module does not implement distributed
message propagation or persistent storage.
=====================================================
*/

const crypto = require("crypto");

const VERSION = "4.2.0";

class BXVotingEngine {

    constructor(config = {}) {

        this.config = {
            quorumRatio: config.quorumRatio ?? 0.67,
            voteTimeout: config.voteTimeout ?? 30000,
            maxActiveRounds: config.maxActiveRounds ?? 1000,
            maxClosedRounds: config.maxClosedRounds ?? 1000,
            verifySignature: config.verifySignature ?? null
        };

        this.roundVotes = new Map();

        this.statistics = {
            totalVotes: 0,
            approvedBlocks: 0,
            rejectedBlocks: 0,
            missedVotes: 0,
            invalidVotes: 0,
            duplicateVotes: 0,
            timedOutRounds: 0,
            signatureFailures: 0
        };

        this.validateConfig();
    }

    get VERSION() {
        return VERSION;
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isFinite(this.config.quorumRatio) ||
            this.config.quorumRatio <= 0 ||
            this.config.quorumRatio > 1
        ) {
            throw new RangeError(
                "quorumRatio must be greater than 0 and at most 1"
            );
        }

        if (
            !Number.isSafeInteger(this.config.voteTimeout) ||
            this.config.voteTimeout < 1
        ) {
            throw new RangeError(
                "voteTimeout must be a positive safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxActiveRounds) ||
            this.config.maxActiveRounds < 1
        ) {
            throw new RangeError(
                "maxActiveRounds must be a positive safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxClosedRounds) ||
            this.config.maxClosedRounds < 0
        ) {
            throw new RangeError(
                "maxClosedRounds must be a non-negative safe integer"
            );
        }

        if (
            this.config.verifySignature !== null &&
            typeof this.config.verifySignature !== "function"
        ) {
            throw new TypeError(
                "verifySignature must be a function"
            );
        }

        return true;
    }

    /* =====================================================
       SIGNATURE VERIFIER
    ===================================================== */

    setSignatureVerifier(verifier) {

        if (typeof verifier !== "function") {
            throw new TypeError(
                "Signature verifier must be a function"
            );
        }

        this.config.verifySignature = verifier;

        return true;
    }

    /* =====================================================
       BASIC VALIDATION
    ===================================================== */

    validateIdentifier(value, label = "identifier") {

        if (
            value === undefined ||
            value === null ||
            String(value).trim() === ""
        ) {
            throw new TypeError(
                `${label} is required`
            );
        }

        const result = String(value);

        if (result.length > 256) {
            throw new RangeError(
                `${label} exceeds maximum length`
            );
        }

        return result;
    }

    validateBlockHash(hash) {

        return (
            typeof hash === "string" &&
            hash.length > 0 &&
            hash.length <= 256 &&
            hash.trim() === hash
        );
    }

    /* =====================================================
       VALIDATOR VALIDATION
    ===================================================== */

    validateValidator(validator) {

        if (
            !validator ||
            typeof validator !== "object" ||
            Array.isArray(validator)
        ) {
            return false;
        }

        if (
            validator.id === undefined ||
            validator.id === null ||
            String(validator.id).trim() === ""
        ) {
            return false;
        }

        return (
            validator.active === true &&
            validator.slashed !== true
        );
    }

    /* =====================================================
       VALIDATOR SNAPSHOT
    ===================================================== */

    getEligibleValidators(validators = []) {

        if (!Array.isArray(validators)) {
            throw new TypeError(
                "Validators must be an array"
            );
        }

        const seen = new Set();
        const eligible = [];

        for (const validator of validators) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = this.validateIdentifier(
                validator.id,
                "validator ID"
            );

            if (seen.has(id)) {
                throw new Error(
                    `Duplicate validator ID: ${id}`
                );
            }

            seen.add(id);

            if (
                validator.publicKey !== undefined &&
                validator.publicKey !== null &&
                typeof validator.publicKey !== "string"
            ) {
                throw new TypeError(
                    `Invalid public key for validator ${id}`
                );
            }

            eligible.push(Object.freeze({
                id,
                publicKey: validator.publicKey ?? null
            }));
        }

        return eligible;
    }

    /* =====================================================
       CREATE ROUND
    ===================================================== */

    createRound(
        roundId,
        validators = [],
        blockHash = null
    ) {

        const key = this.validateIdentifier(
            roundId,
            "roundId"
        );

        if (this.roundVotes.has(key)) {

            const existing = this.roundVotes.get(key);

            if (
                blockHash !== null &&
                existing.blockHash !== blockHash
            ) {
                throw new Error(
                    "Round is already bound to another block"
                );
            }

            return false;
        }

        const activeCount = [...this.roundVotes.values()]
            .filter(round => round.status === "OPEN")
            .length;

        if (activeCount >= this.config.maxActiveRounds) {
            throw new Error(
                "Maximum active rounds limit reached"
            );
        }

        if (
            blockHash !== null &&
            !this.validateBlockHash(blockHash)
        ) {
            throw new TypeError(
                "blockHash must be a valid non-empty string"
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            throw new Error(
                "No eligible validators for this round"
            );
        }

        const now = Date.now();

        const round = {
            roundId: key,
            blockHash,

            validators: new Map(
                eligible.map(validator => [
                    validator.id,
                    validator
                ])
            ),

            votes: new Map(),

            // Reserve IDs while asynchronous verification runs.
            pendingVotes: new Set(),

            createdAt: now,
            expiresAt: now + this.config.voteTimeout,

            status: "OPEN",
            result: null,
            closedAt: null
        };

        this.roundVotes.set(key, round);

        return true;
    }

    /* =====================================================
       ROUND LOOKUP
    ===================================================== */

    getRound(roundId) {

        if (
            roundId === undefined ||
            roundId === null
        ) {
            return null;
        }

        return this.roundVotes.get(
            String(roundId)
        ) || null;
    }

    /* =====================================================
       VOTE PAYLOAD
    ===================================================== */

    createVotePayload({
        roundId,
        validatorId,
        blockHash,
        vote
    }) {

        const key = this.validateIdentifier(
            roundId,
            "roundId"
        );

        const validatorKey = this.validateIdentifier(
            validatorId,
            "validatorId"
        );

        if (!this.validateBlockHash(blockHash)) {
            throw new TypeError(
                "Invalid blockHash"
            );
        }

        if (typeof vote !== "boolean") {
            throw new TypeError(
                "Vote must be a boolean"
            );
        }

        return Object.freeze({
            protocol: "BXS-CONSENSUS-V4",
            roundId: key,
            validatorId: validatorKey,
            blockHash,
            vote
        });
    }

    /* =====================================================
       CANONICAL VOTE HASH
    ===================================================== */

    voteHash(payload) {

        if (
            !payload ||
            typeof payload !== "object"
        ) {
            throw new TypeError(
                "Vote payload must be an object"
            );
        }

        const canonical = JSON.stringify({
            protocol: payload.protocol,
            roundId: payload.roundId,
            validatorId: payload.validatorId,
            blockHash: payload.blockHash,
            vote: payload.vote
        });

        return crypto
            .createHash("sha256")
            .update(canonical, "utf8")
            .digest("hex");
    }

    /* =====================================================
       VALIDATE VOTE STRUCTURE
    ===================================================== */

    validateVoteStructure(input) {

        if (
            !input ||
            typeof input !== "object" ||
            Array.isArray(input)
        ) {
            return false;
        }

        if (
            input.roundId === undefined ||
            input.roundId === null ||
            String(input.roundId).trim() === ""
        ) {
            return false;
        }

        if (
            input.validatorId === undefined ||
            input.validatorId === null ||
            String(input.validatorId).trim() === ""
        ) {
            return false;
        }

        if (!this.validateBlockHash(input.blockHash)) {
            return false;
        }

        if (typeof input.vote !== "boolean") {
            return false;
        }

        if (
            typeof input.signature !== "string" ||
            input.signature.length === 0 ||
            input.signature.length > 16384
        ) {
            return false;
        }

        return true;
    }

    /* =====================================================
       VERIFY SIGNATURE
    ===================================================== */

    async validateSignature(
        payload,
        signature,
        validator
    ) {

        const verifier = this.config.verifySignature;

        if (typeof verifier !== "function") {
            throw new Error(
                "Signature verifier is not configured"
            );
        }

        try {

            const result = await verifier({
                payload: { ...payload },
                signature,
                validator: { ...validator }
            });

            return result === true;

        } catch (_) {

            this.statistics.signatureFailures++;

            return false;
        }
    }

    /* =====================================================
       CAST VOTE
    ===================================================== */

    async castVote({
        roundId,
        validatorId,
        blockHash,
        vote,
        signature
    } = {}) {

        const input = {
            roundId,
            validatorId,
            blockHash,
            vote,
            signature
        };

        if (!this.validateVoteStructure(input)) {

            this.statistics.invalidVotes++;

            throw new Error(
                "Invalid vote structure"
            );
        }

        const key = String(roundId);
        const validatorKey = String(validatorId);

        const round = this.getRound(key);

        if (!round) {

            this.statistics.invalidVotes++;

            throw new Error(
                "Consensus round does not exist"
            );
        }

        if (round.status !== "OPEN") {
            throw new Error(
                "Consensus round is not open"
            );
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(key);

            throw new Error(
                "Consensus round has expired"
            );
        }

        if (round.blockHash !== blockHash) {

            this.statistics.invalidVotes++;

            throw new Error(
                "Vote block hash does not match round"
            );
        }

        const validator = round.validators.get(
            validatorKey
        );

        if (!validator) {

            this.statistics.invalidVotes++;

            throw new Error(
                "Validator is not eligible for this round"
            );
        }

        /*
         * Reserve before awaiting signature verification.
         * This prevents concurrent duplicate votes.
         */

        if (
            round.votes.has(validatorKey) ||
            round.pendingVotes.has(validatorKey)
        ) {

            this.statistics.duplicateVotes++;

            throw new Error(
                "Validator has already voted or has a pending vote"
            );
        }

        round.pendingVotes.add(validatorKey);

        try {

            const payload = this.createVotePayload({
                roundId: key,
                validatorId: validatorKey,
                blockHash,
                vote
            });

            const signatureValid = await this.validateSignature(
                payload,
                signature,
                validator
            );

            if (!signatureValid) {

                this.statistics.invalidVotes++;

                throw new Error(
                    "Invalid validator signature"
                );
            }

            /*
             * Re-check after asynchronous verification.
             */

            const currentRound = this.getRound(key);

            if (
                currentRound !== round ||
                round.status !== "OPEN" ||
                Date.now() >= round.expiresAt
            ) {

                if (
                    currentRound === round &&
                    round.status === "OPEN"
                ) {
                    this.expireRound(key);
                }

                throw new Error(
                    "Consensus round closed during signature verification"
                );
            }

            if (round.votes.has(validatorKey)) {

                this.statistics.duplicateVotes++;

                throw new Error(
                    "Duplicate vote detected"
                );
            }

            const storedVote = Object.freeze({
                validatorId: validatorKey,
                blockHash,
                vote,
                signature,
                timestamp: Date.now(),
                voteHash: this.voteHash(payload)
            });

            round.votes.set(
                validatorKey,
                storedVote
            );

            this.statistics.totalVotes++;

            return {
                accepted: true,
                roundId: key,
                validatorId: validatorKey,
                blockHash,
                vote,
                voteHash: storedVote.voteHash
            };

        } finally {

            round.pendingVotes.delete(
                validatorKey
            );
        }
    }

    /* =====================================================
       GET ROUND VOTES
    ===================================================== */

    getVotes(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            return [];
        }

        return [...round.votes.values()].map(
            vote => ({ ...vote })
        );
    }

    /* =====================================================
       COUNT VOTES
    ===================================================== */

    countVotes(roundId, blockHash = null) {

        const round = this.getRound(roundId);

        if (!round) {
            return {
                yes: 0,
                no: 0,
                total: 0,
                pending: 0
            };
        }

        let yes = 0;
        let no = 0;

        for (const vote of round.votes.values()) {

            if (
                blockHash !== null &&
                vote.blockHash !== blockHash
            ) {
                continue;
            }

            if (vote.vote === true) {
                yes++;
            } else {
                no++;
            }
        }

        return {
            yes,
            no,
            total: yes + no,
            pending: round.pendingVotes.size
        };
    }

    /* =====================================================
       QUORUM
    ===================================================== */

    calculateQuorum(totalValidators) {

        if (
            !Number.isSafeInteger(totalValidators) ||
            totalValidators < 0
        ) {
            throw new RangeError(
                "totalValidators must be a non-negative safe integer"
            );
        }

        if (totalValidators === 0) {
            return 0;
        }

        /*
         * Avoid floating point rounding at quorum boundaries.
         */

        const precision = 1000000000n;

        const ratio = BigInt(
            Math.round(
                this.config.quorumRatio * Number(precision)
            )
        );

        const total = BigInt(totalValidators);

        return Number(
            (total * ratio + precision - 1n) / precision
        );
    }

    /* =====================================================
       QUORUM CHECK
    ===================================================== */

    hasQuorum({
        roundId,
        blockHash
    } = {}) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                "Consensus round does not exist"
            );
        }

        if (
            blockHash !== undefined &&
            blockHash !== null &&
            blockHash !== round.blockHash
        ) {
            throw new Error(
                "Block hash does not match round"
            );
        }

        const count = this.countVotes(
            roundId,
            round.blockHash
        );

        const required = this.calculateQuorum(
            round.validators.size
        );

        const approved = count.yes >= required;
        const rejected = count.no >= required;

        return {
            approved,
            rejected,
            required,
            eligibleValidators: round.validators.size,
            votes: count,

            status: approved
                ? "APPROVED"
                : rejected
                    ? "REJECTED"
                    : "PENDING"
        };
    }

    /* =====================================================
       PROCESS ROUND
    ===================================================== */

    async process({
        block,
        validators,
        roundId
    } = {}) {

        if (
            !block ||
            typeof block !== "object" ||
            Array.isArray(block)
        ) {
            throw new TypeError(
                "A valid block is required"
            );
        }

        if (!this.validateBlockHash(block.hash)) {
            throw new Error(
                "Block must have a valid hash"
            );
        }

        const key = this.validateIdentifier(
            roundId,
            "roundId"
        );

        let round = this.getRound(key);

        /*
         * Preserve original behavior for callers that
         * create rounds through process().
         */

        if (!round) {

            if (!Array.isArray(validators)) {
                throw new Error(
                    "Validators are required to create a round"
                );
            }

            this.createRound(
                key,
                validators,
                block.hash
            );

            round = this.getRound(key);

        } else if (round.blockHash !== block.hash) {

            throw new Error(
                "Block does not match the registered round"
            );
        }

        if (round.status !== "OPEN") {

            return round.result
                ? { ...round.result }
                : {
                    approved: false,
                    rejected: round.status === "REJECTED",
                    status: round.status
                };
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(key);

            return { ...round.result };
        }

        const result = this.hasQuorum({
            roundId: key,
            blockHash: block.hash
        });

        if (result.approved) {

            round.status = "APPROVED";

            this.statistics.approvedBlocks++;

        } else if (result.rejected) {

            round.status = "REJECTED";

            this.statistics.rejectedBlocks++;

        }

        round.result = {
            ...result,
            roundId: key,
            blockHash: block.hash,
            status: round.status
        };

        return { ...round.result };
    }

    /* =====================================================
       EXPIRE ROUND
    ===================================================== */

    expireRound(roundId) {

        const round = this.getRound(roundId);

        if (!round || round.status !== "OPEN") {
            return false;
        }

        round.status = "EXPIRED";
        round.closedAt = Date.now();

        this.statistics.timedOutRounds++;

        const result = this.hasQuorum({
            roundId,
            blockHash: round.blockHash
        });

        round.result = {
            ...result,
            roundId: String(roundId),
            blockHash: round.blockHash,
            status: "EXPIRED"
        };

        this.statistics.missedVotes +=
            Math.max(
                0,
                round.validators.size - round.votes.size
            );

        return true;
    }

    /* =====================================================
       DETECT MISSED VOTES
    ===================================================== */

    detectMissedVotes({
        roundId,
        validators
    } = {}) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                "Consensus round does not exist"
            );
        }

        const missed = [];

        const source = Array.isArray(validators)
            ? validators
            : [...round.validators.values()];

        for (const validator of source) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = String(validator.id);

            if (
                round.validators.has(id) &&
                !round.votes.has(id)
            ) {
                missed.push({ ...validator });
            }
        }

        return missed;
    }

    /* =====================================================
       PENALTY REPORT
    ===================================================== */

    penaltyReport({
        roundId,
        validators
    } = {}) {

        const missed = this.detectMissedVotes({
            roundId,
            validators
        });

        return missed.map(validator => ({
            validatorId: String(validator.id),
            reason: "MISSED_VOTE",
            roundId: String(roundId)
        }));
    }

    /* =====================================================
       ROUND INFORMATION
    ===================================================== */

    getRoundInfo(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            return null;
        }

        return {
            roundId: round.roundId,
            blockHash: round.blockHash,
            status: round.status,
            validatorCount: round.validators.size,
            voteCount: round.votes.size,
            pendingVotes: round.pendingVotes.size,
            createdAt: round.createdAt,
            expiresAt: round.expiresAt,
            closedAt: round.closedAt
        };
    }

    /* =====================================================
       CLEAR ROUND
    ===================================================== */

    clearRound(roundId) {

        if (
            roundId === undefined ||
            roundId === null
        ) {
            return false;
        }

        const key = String(roundId);
        const round = this.getRound(key);

        if (!round) {
            return false;
        }

        if (round.pendingVotes.size > 0) {
            throw new Error(
                "Cannot clear a round while votes are being verified"
            );
        }

        return this.roundVotes.delete(key);
    }

    /* =====================================================
       CLEANUP CLOSED ROUNDS
    ===================================================== */

    cleanupClosedRounds() {

        const closed = [];

        for (const [key, round] of this.roundVotes) {

            if (
                round.status !== "OPEN" &&
                round.pendingVotes.size === 0
            ) {
                closed.push(key);
            }
        }

        const excess = Math.max(
            0,
            closed.length - this.config.maxClosedRounds
        );

        let removed = 0;

        for (let i = 0; i < excess; i++) {

            if (this.roundVotes.delete(closed[i])) {
                removed++;
            }
        }

        return removed;
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        let activeRounds = 0;
        let pendingVotes = 0;

        for (const round of this.roundVotes.values()) {

            if (round.status === "OPEN") {
                activeRounds++;
            }

            pendingVotes += round.pendingVotes.size;
        }

        return {
            version: VERSION,
            status: "READY",
            activeRounds,
            storedRounds: this.roundVotes.size,
            pendingVotes,
            signatureVerifierConfigured:
                typeof this.config.verifySignature === "function"
        };
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statisticsReport() {

        const health = this.health();

        return {
            version: VERSION,
            ...this.statistics,
            activeRounds: health.activeRounds,
            storedRounds: health.storedRounds,
            pendingVotes: health.pendingVotes
        };
    }

    /* =====================================================
       RESET
    ===================================================== */

    reset({ keepVerifier = true } = {}) {

        if (typeof keepVerifier !== "boolean") {
            throw new TypeError(
                "keepVerifier must be a boolean"
            );
        }

        for (const round of this.roundVotes.values()) {

            if (round.pendingVotes.size > 0) {
                throw new Error(
                    "Cannot reset while signature verification is pending"
                );
            }
        }

        this.roundVotes.clear();

        this.statistics = {
            totalVotes: 0,
            approvedBlocks: 0,
            rejectedBlocks: 0,
            missedVotes: 0,
            invalidVotes: 0,
            duplicateVotes: 0,
            timedOutRounds: 0,
            signatureFailures: 0
        };

        if (!keepVerifier) {
            this.config.verifySignature = null;
        }

        return true;
    }
}

/*
=====================================================
EXPORT
=====================================================
*/

const voting = new BXVotingEngine();

module.exports = voting;
module.exports.BXVotingEngine = BXVotingEngine;
