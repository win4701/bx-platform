'use strict';

/*
=====================================================
BXS NETWORK
CONSENSUS VOTING ENGINE
Version: 3.0.0
=====================================================

Responsibilities:
- Validator eligibility
- Round management
- Vote validation
- Signature verification
- Duplicate vote prevention
- Quorum calculation
- Vote timeout
- Missed vote detection
- Voting statistics

Security:
- Signature verification is mandatory.
- Votes are accepted only from eligible validators.
- One validator can vote only once per round.
- Round data is bound to a block hash.
=====================================================
*/

const crypto = require('crypto');

class BXVotingEngine {

    constructor(config = {}) {

        this.config = {
            quorumRatio: config.quorumRatio ?? 0.67,
            voteTimeout: config.voteTimeout ?? 30000,
            maxActiveRounds: config.maxActiveRounds ?? 1000,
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
            timedOutRounds: 0
        };

        this.validateConfig();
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
                'quorumRatio must be greater than 0 and at most 1'
            );
        }

        if (
            !Number.isSafeInteger(this.config.voteTimeout) ||
            this.config.voteTimeout <= 0
        ) {
            throw new RangeError(
                'voteTimeout must be a positive integer'
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxActiveRounds) ||
            this.config.maxActiveRounds < 1
        ) {
            throw new RangeError(
                'maxActiveRounds must be a positive integer'
            );
        }

        if (
            this.config.verifySignature !== null &&
            typeof this.config.verifySignature !== 'function'
        ) {
            throw new TypeError(
                'verifySignature must be a function'
            );
        }

    }

    /* =====================================================
       SIGNATURE VERIFIER
    ===================================================== */

    setSignatureVerifier(verifier) {

        if (typeof verifier !== 'function') {
            throw new TypeError(
                'Signature verifier must be a function'
            );
        }

        this.config.verifySignature = verifier;

        return true;
    }

    /* =====================================================
       VALIDATOR VALIDATION
    ===================================================== */

    validateValidator(validator) {

        if (
            !validator ||
            typeof validator !== 'object'
        ) {
            return false;
        }

        if (
            validator.id === undefined ||
            validator.id === null ||
            String(validator.id).trim() === ''
        ) {
            return false;
        }

        return (
            validator.active === true &&
            validator.slashed !== true
        );

    }

    /* =====================================================
       VALIDATOR SET
    ===================================================== */

    getEligibleValidators(validators = []) {

        if (!Array.isArray(validators)) {
            throw new TypeError(
                'Validators must be an array'
            );
        }

        const seen = new Set();
        const eligible = [];

        for (const validator of validators) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = String(validator.id);

            if (seen.has(id)) {
                throw new Error(
                    `Duplicate validator ID: ${id}`
                );
            }

            seen.add(id);

            eligible.push({
                id,
                publicKey: validator.publicKey ?? null
            });

        }

        return eligible;
    }

    /* =====================================================
       CREATE ROUND
    ===================================================== */

    createRound(roundId, validators = [], blockHash = null) {

        if (
            roundId === undefined ||
            roundId === null ||
            String(roundId).trim() === ''
        ) {
            throw new TypeError(
                'A valid roundId is required'
            );
        }

        const key = String(roundId);

        if (this.roundVotes.has(key)) {

            const existing = this.roundVotes.get(key);

            if (
                blockHash &&
                existing.blockHash &&
                existing.blockHash !== blockHash
            ) {
                throw new Error(
                    'Round is already bound to another block'
                );
            }

            return false;
        }

        if (
            this.roundVotes.size >=
            this.config.maxActiveRounds
        ) {
            throw new Error(
                'Maximum active rounds limit reached'
            );
        }

        const eligible = this.getEligibleValidators(
            validators
        );

        if (!eligible.length) {
            throw new Error(
                'No eligible validators for this round'
            );
        }

        if (
            blockHash !== null &&
            (
                typeof blockHash !== 'string' ||
                blockHash.trim() === ''
            )
        ) {
            throw new TypeError(
                'blockHash must be a non-empty string'
            );
        }

        this.roundVotes.set(key, {
            roundId: key,
            blockHash,
            validators: new Map(
                eligible.map(validator => [
                    validator.id,
                    validator
                ])
            ),
            votes: new Map(),
            createdAt: Date.now(),
            expiresAt:
                Date.now() + this.config.voteTimeout,
            status: 'OPEN',
            result: null
        });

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

        return {
            protocol: 'BXS-CONSENSUS-V3',
            roundId: String(roundId),
            validatorId: String(validatorId),
            blockHash,
            vote
        };

    }

    /* =====================================================
       CANONICAL VOTE HASH
    ===================================================== */

    voteHash(payload) {

        if (!payload || typeof payload !== 'object') {
            throw new TypeError(
                'Vote payload must be an object'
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
            .createHash('sha256')
            .update(canonical, 'utf8')
            .digest('hex');

    }

    /* =====================================================
       VALIDATE VOTE STRUCTURE
    ===================================================== */

    validateVoteStructure(vote) {

        if (!vote || typeof vote !== 'object') {
            return false;
        }

        if (
            vote.roundId === undefined ||
            vote.roundId === null ||
            String(vote.roundId).trim() === ''
        ) {
            return false;
        }

        if (
            vote.validatorId === undefined ||
            vote.validatorId === null ||
            String(vote.validatorId).trim() === ''
        ) {
            return false;
        }

        if (
            typeof vote.blockHash !== 'string' ||
            vote.blockHash.trim() === ''
        ) {
            return false;
        }

        if (typeof vote.vote !== 'boolean') {
            return false;
        }

        if (
            typeof vote.signature !== 'string' ||
            vote.signature.length === 0
        ) {
            return false;
        }

        return true;

    }

    /* =====================================================
       VERIFY SIGNATURE
    ===================================================== */

    async validateSignature(payload, signature, validator) {

        const verifier = this.config.verifySignature;

        if (typeof verifier !== 'function') {
            throw new Error(
                'Signature verifier is not configured'
            );
        }

        try {

            return await verifier({
                payload,
                signature,
                validator
            }) === true;

        } catch (error) {

            console.error(
                '[BXS Voting] Signature verification failed:',
                error.message
            );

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
    }) {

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
                'Invalid vote structure'
            );

        }

        const key = String(roundId);
        const validatorKey = String(validatorId);

        const round = this.getRound(key);

        if (!round) {
            this.statistics.invalidVotes++;

            throw new Error(
                'Consensus round does not exist'
            );
        }

        if (round.status !== 'OPEN') {
            throw new Error(
                'Consensus round is not open'
            );
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(key);

            throw new Error(
                'Consensus round has expired'
            );

        }

        if (round.blockHash !== blockHash) {
            this.statistics.invalidVotes++;

            throw new Error(
                'Vote block hash does not match round'
            );
        }

        const validator = round.validators.get(
            validatorKey
        );

        if (!validator) {
            this.statistics.invalidVotes++;

            throw new Error(
                'Validator is not eligible for this round'
            );
        }

        if (round.votes.has(validatorKey)) {
            this.statistics.duplicateVotes++;

            throw new Error(
                'Validator has already voted in this round'
            );
        }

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
                'Invalid validator signature'
            );
        }

        // Re-check the round after asynchronous verification.
        // This prevents a late vote from entering a closed round.
        const currentRound = this.getRound(key);

        if (
            currentRound !== round ||
            round.status !== 'OPEN' ||
            Date.now() >= round.expiresAt
        ) {

            if (round.status === 'OPEN') {
                this.expireRound(key);
            }

            throw new Error(
                'Consensus round closed during signature verification'
            );

        }

        if (round.votes.has(validatorKey)) {
            this.statistics.duplicateVotes++;

            throw new Error(
                'Validator has already voted in this round'
            );
        }

        round.votes.set(validatorKey, {
            validatorId: validatorKey,
            blockHash,
            vote,
            signature,
            timestamp: Date.now(),
            voteHash: this.voteHash(payload)
        });

        this.statistics.totalVotes++;

        return {
            accepted: true,
            roundId: key,
            validatorId: validatorKey,
            blockHash,
            vote
        };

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
                total: 0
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
            total: yes + no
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
                'totalValidators must be a non-negative integer'
            );
        }

        if (totalValidators === 0) {
            return 0;
        }

        return Math.ceil(
            totalValidators * this.config.quorumRatio
        );

    }

    /* =====================================================
       QUORUM CHECK
    ===================================================== */

    hasQuorum({
        roundId,
        blockHash
    }) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round does not exist'
            );
        }

        if (
            blockHash &&
            blockHash !== round.blockHash
        ) {
            throw new Error(
                'Block hash does not match round'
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
                ? 'APPROVED'
                : rejected
                    ? 'REJECTED'
                    : 'PENDING'
        };

    }

    /* =====================================================
       PROCESS ROUND
    ===================================================== */

    async process({
        block,
        validators,
        roundId
    }) {

        if (!block || typeof block !== 'object') {
            throw new TypeError(
                'A valid block is required'
            );
        }

        if (
            typeof block.hash !== 'string' ||
            block.hash.trim() === ''
        ) {
            throw new Error(
                'Block must have a valid hash'
            );
        }

        if (
            roundId === undefined ||
            roundId === null
        ) {
            throw new Error(
                'roundId is required'
            );
        }

        const key = String(roundId);

        let round = this.getRound(key);

        if (!round) {

            this.createRound(
                key,
                validators,
                block.hash
            );

            round = this.getRound(key);

        } else {

            if (round.blockHash !== block.hash) {
                throw new Error(
                    'Block does not match the registered round'
                );
            }

        }

        if (round.status !== 'OPEN') {

            return round.result || {
                approved: false,
                rejected: true,
                status: round.status
            };

        }

        const result = this.hasQuorum({
            roundId: key,
            blockHash: block.hash
        });

        if (result.approved) {

            round.status = 'APPROVED';

            this.statistics.approvedBlocks++;

        } else if (result.rejected) {

            round.status = 'REJECTED';

            this.statistics.rejectedBlocks++;

        } else if (Date.now() >= round.expiresAt) {

            round.status = 'EXPIRED';

            this.statistics.timedOutRounds++;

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

        if (!round || round.status !== 'OPEN') {
            return false;
        }

        round.status = 'EXPIRED';

        this.statistics.timedOutRounds++;

        const result = this.hasQuorum({
            roundId,
            blockHash: round.blockHash
        });

        round.result = {
            ...result,
            roundId: String(roundId),
            blockHash: round.blockHash,
            status: 'EXPIRED'
        };

        return true;

    }

    /* =====================================================
       DETECT MISSED VOTES
    ===================================================== */

    detectMissedVotes({
        roundId,
        validators
    }) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round does not exist'
            );
        }

        const missed = [];

        for (const validator of validators || []) {

            if (!this.validateValidator(validator)) {
                continue;
            }

            const id = String(validator.id);

            if (
                round.validators.has(id) &&
                !round.votes.has(id)
            ) {
                missed.push(validator);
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
    }) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round does not exist'
            );
        }

        const missed = this.detectMissedVotes({
            roundId,
            validators
        });

        return missed.map(validator => ({
            validatorId: String(validator.id),
            reason: 'MISSED_VOTE',
            roundId: String(roundId)
        }));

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

        return this.roundVotes.delete(
            String(roundId)
        );

    }

    /* =====================================================
       CLEANUP CLOSED ROUNDS
    ===================================================== */

    cleanupClosedRounds() {

        let removed = 0;

        for (const [roundId, round] of this.roundVotes) {

            if (round.status !== 'OPEN') {
                this.roundVotes.delete(roundId);
                removed++;
            }

        }

        return removed;

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        let openRounds = 0;
        let closedRounds = 0;

        for (const round of this.roundVotes.values()) {

            if (round.status === 'OPEN') {
                openRounds++;
            } else {
                closedRounds++;
            }

        }

        return {
            version: '3.0.0',
            activeRounds: this.roundVotes.size,
            openRounds,
            closedRounds,
            timeout: this.config.voteTimeout,
            signatureVerifierConfigured:
                typeof this.config.verifySignature === 'function'
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statisticsReport() {

        return {
            version: '3.0.0',

            ...this.statistics,

            activeRounds: this.roundVotes.size
        };

    }

}

/*
=====================================================
EXPORT
=====================================================
*/

module.exports = new BXVotingEngine();
