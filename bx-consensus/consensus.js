'use strict';

/*
=====================================================
BXS NETWORK
CONSENSUS ENGINE
Version: 3.0.0
=====================================================

Main responsibilities:
- Consensus round orchestration
- Proposer selection
- Block proposal registration
- Vote management
- Quorum processing
- Finality integration
- Round timeout handling
- Consensus health and statistics

Modules:
- proposer.js
- voting.js
- finality.js

IMPORTANT:
This is a consensus orchestration layer.
It does not independently implement a complete
distributed consensus protocol or network transport.
=====================================================
*/

const crypto = require('crypto');
const EventEmitter = require('events');

const proposer = require('./proposer');
const voting = require('./voting');
const finality = require('./finality');

class BXConsensusEngine extends EventEmitter {

    constructor(config = {}) {

        super();

        this.config = {
            networkId: config.networkId ?? 'bxs-mainnet',

            epoch: config.epoch ?? 1,

            roundTimeout: config.roundTimeout ?? 30000,

            maxActiveRounds: config.maxActiveRounds ?? 1000,

            autoFinalize: config.autoFinalize ?? true
        };

        this.rounds = new Map();

        this.currentRound = null;

        this.statistics = {
            roundsStarted: 0,
            proposalsCreated: 0,
            proposalsRejected: 0,
            votesAccepted: 0,
            blocksFinalized: 0,
            failedRounds: 0,
            timedOutRounds: 0
        };

        this.validateConfig();

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            typeof this.config.networkId !== 'string' ||
            this.config.networkId.trim() === ''
        ) {
            throw new TypeError(
                'networkId must be a non-empty string'
            );
        }

        if (
            !Number.isSafeInteger(this.config.epoch) ||
            this.config.epoch < 0
        ) {
            throw new RangeError(
                'epoch must be a non-negative safe integer'
            );
        }

        if (
            !Number.isSafeInteger(this.config.roundTimeout) ||
            this.config.roundTimeout <= 0
        ) {
            throw new RangeError(
                'roundTimeout must be a positive integer'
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

        if (typeof this.config.autoFinalize !== 'boolean') {
            throw new TypeError(
                'autoFinalize must be a boolean'
            );
        }

    }

    /* =====================================================
       HASH
    ===================================================== */

    hash(value) {

        return crypto
            .createHash('sha256')
            .update(String(value), 'utf8')
            .digest('hex');

    }

    /* =====================================================
       ROUND ID
    ===================================================== */

    createRoundId(epoch, roundNumber) {

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0 ||
            !Number.isSafeInteger(roundNumber) ||
            roundNumber < 0
        ) {
            throw new RangeError(
                'Invalid epoch or round number'
            );
        }

        return `${this.config.networkId}:${epoch}:${roundNumber}`;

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

        return this.rounds.get(
            String(roundId)
        ) || null;

    }

    /* =====================================================
       VALIDATE DEPENDENCIES
    ===================================================== */

    validateDependencies() {

        const required = [
            [proposer, 'select'],
            [voting, 'createRound'],
            [voting, 'castVote'],
            [voting, 'process'],
            [finality, 'commit']
        ];

        for (const [module, method] of required) {

            if (
                !module ||
                typeof module[method] !== 'function'
            ) {
                throw new Error(
                    `Consensus dependency is missing: ${method}`
                );
            }

        }

        return true;

    }

    /* =====================================================
       VALIDATE VALIDATOR SET
    ===================================================== */

    validateValidators(validators) {

        if (
            !Array.isArray(validators) ||
            validators.length === 0
        ) {
            throw new Error(
                'A non-empty validator set is required'
            );
        }

        const seen = new Set();

        for (const validator of validators) {

            if (
                !validator ||
                typeof validator !== 'object' ||
                validator.id === undefined ||
                validator.id === null ||
                validator.active !== true ||
                validator.slashed === true
            ) {
                continue;
            }

            const id = String(validator.id);

            if (seen.has(id)) {
                throw new Error(
                    `Duplicate validator ID: ${id}`
                );
            }

            seen.add(id);

        }

        if (!seen.size) {
            throw new Error(
                'No active validators available'
            );
        }

        return true;

    }

    /* =====================================================
       CREATE ROUND
    ===================================================== */

    async startRound({
        epoch = this.config.epoch,
        roundNumber,
        validators,
        seed = ''
    }) {

        this.validateDependencies();

        this.validateValidators(validators);

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0
        ) {
            throw new RangeError(
                'Invalid epoch'
            );
        }

        if (
            !Number.isSafeInteger(roundNumber) ||
            roundNumber < 0
        ) {
            throw new RangeError(
                'Invalid roundNumber'
            );
        }

        const roundId = this.createRoundId(
            epoch,
            roundNumber
        );

        if (this.rounds.has(roundId)) {
            throw new Error(
                'Consensus round already exists'
            );
        }

        if (
            this.rounds.size >=
            this.config.maxActiveRounds
        ) {
            throw new Error(
                'Maximum active rounds limit reached'
            );
        }

        const selectedProposer = await proposer.select(
            validators,
            roundNumber,
            {
                epoch,
                seed
            }
        );

        if (!selectedProposer) {
            throw new Error(
                'Unable to select a proposer'
            );
        }

        const round = {
            roundId,
            epoch,
            roundNumber,
            networkId: this.config.networkId,

            proposerId: String(selectedProposer.id),

            validators: validators.map(validator => ({
                ...validator
            })),

            block: null,

            status: 'PROPOSER_SELECTED',

            createdAt: Date.now(),

            expiresAt:
                Date.now() + this.config.roundTimeout,

            result: null
        };

        this.rounds.set(roundId, round);

        this.currentRound = roundId;

        this.statistics.roundsStarted++;

        this.emit('round:started', {
            roundId,
            epoch,
            roundNumber,
            proposerId: round.proposerId
        });

        this.emit('proposer:selected', {
            roundId,
            proposer: selectedProposer
        });

        return {
            roundId,
            epoch,
            roundNumber,
            proposer: selectedProposer,
            status: round.status,
            expiresAt: round.expiresAt
        };

    }

    /* =====================================================
       BLOCK HASH
    ===================================================== */

    calculateBlockHash(block) {

        if (
            !block ||
            typeof block !== 'object'
        ) {
            throw new TypeError(
                'Invalid block'
            );
        }

        const payload = {
            networkId: this.config.networkId,
            height: block.height,
            previousHash: block.previousHash ?? null,
            timestamp: block.timestamp,
            proposer: block.proposer ?? null,
            transactions: block.transactions ?? []
        };

        return this.hash(
            JSON.stringify(payload)
        );

    }

    /* =====================================================
       PROPOSE BLOCK
    ===================================================== */

    async proposeBlock({
        roundId,
        proposerId,
        block
    }) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round not found'
            );
        }

        if (round.status !== 'PROPOSER_SELECTED') {
            throw new Error(
                'Round is not accepting a proposal'
            );
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(roundId);

            throw new Error(
                'Consensus round has expired'
            );

        }

        if (
            String(proposerId) !== round.proposerId
        ) {

            this.statistics.proposalsRejected++;

            throw new Error(
                'Only the selected proposer can submit a block'
            );

        }

        if (
            !block ||
            typeof block !== 'object' ||
            Array.isArray(block)
        ) {
            throw new TypeError(
                'A valid block is required'
            );
        }

        if (
            !Number.isSafeInteger(block.height) ||
            block.height < 0
        ) {
            throw new Error(
                'Invalid block height'
            );
        }

        if (
            !Number.isFinite(block.timestamp) ||
            block.timestamp < 0
        ) {
            throw new Error(
                'Invalid block timestamp'
            );
        }

        const blockPayload = {
            ...block,
            proposer: round.proposerId
        };

        const calculatedHash = this.calculateBlockHash(
            blockPayload
        );

        if (
            block.hash !== undefined &&
            block.hash !== calculatedHash
        ) {

            this.statistics.proposalsRejected++;

            throw new Error(
                'Submitted block hash does not match calculated hash'
            );

        }

        const proposedBlock = {
            ...blockPayload,
            hash: calculatedHash,
            roundId: round.roundId,
            epoch: round.epoch,
            networkId: this.config.networkId
        };

        try {

            voting.createRound(
                round.roundId,
                round.validators,
                proposedBlock.hash
            );

        } catch (error) {

            this.statistics.proposalsRejected++;

            throw error;

        }

        round.block = proposedBlock;

        round.status = 'VOTING';

        this.statistics.proposalsCreated++;

        this.emit('block:proposed', {
            roundId: round.roundId,
            block: proposedBlock
        });

        this.emit('voting:started', {
            roundId: round.roundId,
            blockHash: proposedBlock.hash
        });

        return {
            accepted: true,
            roundId: round.roundId,
            block: proposedBlock,
            status: round.status
        };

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

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round not found'
            );
        }

        if (round.status !== 'VOTING') {
            throw new Error(
                'Round is not accepting votes'
            );
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(roundId);

            throw new Error(
                'Consensus round has expired'
            );

        }

        if (!round.block) {
            throw new Error(
                'Round has no proposed block'
            );
        }

        if (blockHash !== round.block.hash) {
            throw new Error(
                'Vote block hash mismatch'
            );
        }

        const result = await voting.castVote({
            roundId,
            validatorId,
            blockHash,
            vote,
            signature
        });

        this.statistics.votesAccepted++;

        this.emit('vote:accepted', {
            roundId,
            validatorId: String(validatorId),
            blockHash,
            vote
        });

        return result;

    }

    /* =====================================================
       PROCESS ROUND
    ===================================================== */

    async processRound(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round not found'
            );
        }

        if (
            round.status === 'FINALIZED' ||
            round.status === 'REJECTED' ||
            round.status === 'EXPIRED'
        ) {
            return round.result;
        }

        if (round.status !== 'VOTING' || !round.block) {
            throw new Error(
                'Round is not ready for processing'
            );
        }

        if (Date.now() >= round.expiresAt) {

            this.expireRound(roundId);

            return round.result;

        }

        const result = await voting.process({
            block: round.block,
            validators: round.validators,
            roundId: round.roundId
        });

        if (result.approved) {

            round.status = 'APPROVED';

            this.emit('round:approved', {
                roundId,
                blockHash: round.block.hash,
                result
            });

            if (this.config.autoFinalize) {
                return this.finalizeRound(roundId);
            }

        } else if (result.rejected) {

            round.status = 'REJECTED';

            this.statistics.failedRounds++;

            this.emit('round:rejected', {
                roundId,
                blockHash: round.block.hash,
                result
            });

        } else if (result.status === 'EXPIRED') {

            this.expireRound(roundId);

            return round.result;

        }

        round.result = {
            ...result,
            roundId,
            blockHash: round.block.hash,
            status: round.status
        };

        return round.result;

    }

    /* =====================================================
       FINALIZE ROUND
    ===================================================== */

    async finalizeRound(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                'Consensus round not found'
            );
        }

        if (round.status !== 'APPROVED') {
            throw new Error(
                'Round has not been approved'
            );
        }

        if (!round.block) {
            throw new Error(
                'Round has no block to finalize'
            );
        }

        const result = round.result;

        if (
            !result ||
            result.approved !== true ||
            result.blockHash !== round.block.hash
        ) {
            throw new Error(
                'Invalid approval result'
            );
        }

        const committed = await finality.commit({
            block: round.block,
            votes: {
                ...result,
                approved: true,
                blockHash: round.block.hash
            }
        });

        if (!committed) {

            round.status = 'FINALITY_FAILED';

            round.result = {
                ...result,
                status: round.status
            };

            this.emit('finality:failed', {
                roundId,
                blockHash: round.block.hash
            });

            return round.result;

        }

        round.status = 'FINALIZED';

        round.finalizedAt = Date.now();

        round.result = {
            ...result,
            approved: true,
            finalized: true,
            blockHash: round.block.hash,
            status: 'FINALIZED'
        };

        this.statistics.blocksFinalized++;

        this.emit('block:finalized', {
            roundId,
            block: round.block,
            result: round.result
        });

        return round.result;

    }

    /* =====================================================
       EXPIRE ROUND
    ===================================================== */

    expireRound(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            return false;
        }

        if (
            round.status === 'FINALIZED' ||
            round.status === 'REJECTED' ||
            round.status === 'EXPIRED'
        ) {
            return false;
        }

        round.status = 'EXPIRED';

        round.expiredAt = Date.now();

        this.statistics.timedOutRounds++;

        if (round.block) {

            try {
                voting.expireRound(roundId);
            } catch (_) {
                // Round may not have reached the voting stage.
            }

        }

        round.result = {
            approved: false,
            rejected: false,
            finalized: false,
            status: 'EXPIRED',
            roundId
        };

        this.emit('round:expired', {
            roundId,
            proposerId: round.proposerId
        });

        return true;

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanupRounds() {

        let removed = 0;

        for (const [roundId, round] of this.rounds) {

            if (
                round.status === 'FINALIZED' ||
                round.status === 'REJECTED' ||
                round.status === 'EXPIRED' ||
                round.status === 'FINALITY_FAILED'
            ) {

                this.rounds.delete(roundId);

                voting.clearRound(roundId);

                removed++;

            }

        }

        if (
            this.currentRound &&
            !this.rounds.has(this.currentRound)
        ) {
            this.currentRound = null;
        }

        return removed;

    }

    /* =====================================================
       ROUND STATUS
    ===================================================== */

    getRoundStatus(roundId) {

        const round = this.getRound(roundId);

        if (!round) {
            return null;
        }

        return {
            roundId: round.roundId,
            epoch: round.epoch,
            roundNumber: round.roundNumber,
            proposerId: round.proposerId,
            blockHash: round.block?.hash ?? null,
            status: round.status,
            createdAt: round.createdAt,
            expiresAt: round.expiresAt,
            finalizedAt: round.finalizedAt ?? null
        };

    }

    /* =====================================================
       CURRENT ROUND
    ===================================================== */

    getCurrentRound() {

        if (!this.currentRound) {
            return null;
        }

        return this.getRoundStatus(
            this.currentRound
        );

    }

    /* =====================================================
       CHAIN STATE
    ===================================================== */

    getChainState() {

        if (
            !finality ||
            typeof finality.chainState !== 'function'
        ) {
            return null;
        }

        return finality.chainState();

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const activeRounds = [...this.rounds.values()]
            .filter(round =>
                ![
                    'FINALIZED',
                    'REJECTED',
                    'EXPIRED',
                    'FINALITY_FAILED'
                ].includes(round.status)
            ).length;

        return {
            version: '3.0.0',
            networkId: this.config.networkId,
            epoch: this.config.epoch,
            activeRounds,
            currentRound: this.currentRound,
            proposer: proposer.health
                ? proposer.health([])
                : null,
            voting: voting.health
                ? voting.health()
                : null,
            finality: finality.health
                ? finality.health()
                : null
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statisticsReport() {

        return {
            version: '3.0.0',
            ...this.statistics,
            activeRounds: this.rounds.size
        };

    }

    /* =====================================================
       SHUTDOWN
    ===================================================== */

    shutdown() {

        this.rounds.clear();

        this.currentRound = null;

        this.removeAllListeners();

        return true;

    }

}

/*
=====================================================
EXPORT
=====================================================
*/

module.exports = new BXConsensusEngine();
