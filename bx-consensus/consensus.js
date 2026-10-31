
"use strict";

/*
=====================================================
BXS NETWORK
CONSENSUS ORCHESTRATION ENGINE
Version: 4.2.0
=====================================================

Responsibilities:
- Consensus round orchestration
- Deterministic proposer selection
- Block proposal validation
- Validator snapshot management
- Vote processing
- Quorum decision
- Certificate construction through an injected provider
- Finality integration
- Concurrent operation protection
- Round expiration and cleanup
- Health and statistics

Dependencies:
- proposer.js
- voting.js
- finality.js

SECURITY:
- Approval is not finality.
- A certificate must be verified by finality.js.
- No fake certificate is generated.
- No cryptographic protocol is assumed.
=====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

const defaultProposer = require("./proposer");
const defaultVoting = require("./voting");
const defaultFinality = require("./finality");

const VERSION = "4.2.0";

const TERMINAL_STATUSES = new Set([
    "FINALIZED",
    "REJECTED",
    "EXPIRED",
    "FINALITY_FAILED"
]);

class BXConsensusEngine extends EventEmitter {

    constructor(config = {}) {
        super();

        if (
            !config ||
            typeof config !== "object" ||
            Array.isArray(config)
        ) {
            throw new TypeError(
                "Consensus configuration must be an object"
            );
        }

        this.config = {
            networkId: config.networkId ?? "bxs-mainnet",
            epoch: config.epoch ?? 1,
            roundTimeout: config.roundTimeout ?? 30000,
            maxActiveRounds: config.maxActiveRounds ?? 1000,
            maxStoredRounds: config.maxStoredRounds ?? 5000,
            autoFinalize: config.autoFinalize ?? true,

            /*
             * Must return a genuine certificate generated
             * from the voting protocol.
             *
             * No default certificate generator is provided.
             */
            certificateProvider:
                config.certificateProvider ?? null
        };

        this.proposer =
            config.dependencies?.proposer ?? defaultProposer;

        this.voting =
            config.dependencies?.voting ?? defaultVoting;

        this.finality =
            config.dependencies?.finality ?? defaultFinality;

        this.rounds = new Map();
        this.currentRound = null;

        this.operationLocks = new Map();
        this.closed = false;

        this.statistics = {
            roundsStarted: 0,
            proposalsCreated: 0,
            proposalsRejected: 0,
            votesAccepted: 0,
            blocksApproved: 0,
            blocksFinalized: 0,
            failedRounds: 0,
            timedOutRounds: 0,
            finalityFailures: 0,
            certificateFailures: 0,
            duplicateOperations: 0
        };

        this.validateConfig();
        this.validateDependencies();
    }

    get VERSION() {
        return VERSION;
    }

    // =================================================
    // CONFIGURATION
    // =================================================

    validateConfig() {
        if (
            typeof this.config.networkId !== "string" ||
            !this.config.networkId.trim() ||
            this.config.networkId.length > 128
        ) {
            throw new TypeError(
                "networkId must be a non-empty string"
            );
        }

        if (
            !Number.isSafeInteger(this.config.epoch) ||
            this.config.epoch < 0
        ) {
            throw new RangeError(
                "epoch must be a non-negative safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.roundTimeout) ||
            this.config.roundTimeout < 1
        ) {
            throw new RangeError(
                "roundTimeout must be a positive safe integer"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxActiveRounds) ||
            this.config.maxActiveRounds < 1
        ) {
            throw new RangeError(
                "maxActiveRounds must be positive"
            );
        }

        if (
            !Number.isSafeInteger(this.config.maxStoredRounds) ||
            this.config.maxStoredRounds < this.config.maxActiveRounds
        ) {
            throw new RangeError(
                "maxStoredRounds must be >= maxActiveRounds"
            );
        }

        if (typeof this.config.autoFinalize !== "boolean") {
            throw new TypeError(
                "autoFinalize must be a boolean"
            );
        }

        if (
            this.config.certificateProvider !== null &&
            typeof this.config.certificateProvider !== "function"
        ) {
            throw new TypeError(
                "certificateProvider must be a function or null"
            );
        }

        return true;
    }

    // =================================================
    // DEPENDENCIES
    // =================================================

    validateDependencies() {
        const required = [
            [this.proposer, "select"],
            [this.voting, "createRound"],
            [this.voting, "castVote"],
            [this.voting, "process"],
            [this.voting, "expireRound"],
            [this.finality, "commit"],
            [this.finality, "chainState"],
            [this.finality, "health"]
        ];

        for (const [dependency, method] of required) {
            if (
                !dependency ||
                typeof dependency[method] !== "function"
            ) {
                throw new Error(
                    `Missing consensus dependency method: ${method}`
                );
            }
        }

        return true;
    }

    assertRunning() {
        if (this.closed) {
            throw new Error(
                "Consensus engine is shut down"
            );
        }
    }

    // =================================================
    // SAFE EVENT EMISSION
    // =================================================

    emitSafe(eventName, payload) {
        for (const listener of this.listeners(eventName)) {
            try {
                const result = listener.call(this, payload);

                if (
                    result &&
                    typeof result.then === "function"
                ) {
                    result.catch(() => {
                        // Observer errors cannot change consensus state.
                    });
                }
            } catch (_) {
                // Isolate synchronous listener failures.
            }
        }
    }

    // =================================================
    // HASHING
    // =================================================

    hash(value) {
        return crypto
            .createHash("sha256")
            .update(String(value), "utf8")
            .digest("hex");
    }

    calculateBlockHash(block) {
        if (
            !block ||
            typeof block !== "object" ||
            Array.isArray(block)
        ) {
            throw new TypeError("Invalid block");
        }

        const payload = {
            networkId: this.config.networkId,
            height: block.height,
            previousHash: block.previousHash ?? null,
            timestamp: block.timestamp,
            proposer: block.proposer ?? null,
            transactions: block.transactions ?? []
        };

        return this.hash(JSON.stringify(payload));
    }

    // =================================================
    // IDENTIFIERS
    // =================================================

    createRoundId(epoch, roundNumber) {
        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0 ||
            !Number.isSafeInteger(roundNumber) ||
            roundNumber < 0
        ) {
            throw new RangeError(
                "Invalid epoch or round number"
            );
        }

        return `${this.config.networkId}:${epoch}:${roundNumber}`;
    }

    getRound(roundId) {
        if (
            roundId === undefined ||
            roundId === null
        ) {
            return null;
        }

        return this.rounds.get(String(roundId)) ?? null;
    }

    // =================================================
    // VALIDATOR SET
    // =================================================

    validateValidators(validators) {
        if (
            !Array.isArray(validators) ||
            validators.length === 0
        ) {
            throw new Error(
                "A non-empty validator set is required"
            );
        }

        const seen = new Set();

        for (const validator of validators) {
            if (
                !validator ||
                typeof validator !== "object" ||
                Array.isArray(validator)
            ) {
                continue;
            }

            if (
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

        if (seen.size === 0) {
            throw new Error(
                "No active validators available"
            );
        }

        return true;
    }

    getActiveValidators(validators) {
        return validators.filter(validator =>
            validator &&
            typeof validator === "object" &&
            !Array.isArray(validator) &&
            validator.id !== undefined &&
            validator.id !== null &&
            validator.active === true &&
            validator.slashed !== true
        );
    }

    // =================================================
    // INTERNAL LOCK
    // =================================================

    async withRoundLock(roundId, operation) {
        const key = String(roundId);

        if (this.operationLocks.has(key)) {
            this.statistics.duplicateOperations++;

            throw new Error(
                `An operation is already running for round ${key}`
            );
        }

        const token = Symbol(key);

        this.operationLocks.set(key, token);

        try {
            return await operation();
        } finally {
            if (this.operationLocks.get(key) === token) {
                this.operationLocks.delete(key);
            }
        }
    }

    // =================================================
    // ROUND STORAGE
    // =================================================

    countActiveRounds() {
        let count = 0;

        for (const round of this.rounds.values()) {
            if (!TERMINAL_STATUSES.has(round.status)) {
                count++;
            }
        }

        return count;
    }

    pruneStoredRounds() {
        if (this.rounds.size < this.config.maxStoredRounds) {
            return 0;
        }

        let removed = 0;

        for (const [roundId, round] of this.rounds) {
            if (
                TERMINAL_STATUSES.has(round.status) &&
                !this.operationLocks.has(roundId)
            ) {
                this.rounds.delete(roundId);
                removed++;

                if (
                    this.rounds.size <
                    this.config.maxStoredRounds
                ) {
                    break;
                }
            }
        }

        return removed;
    }

    // =================================================
    // START ROUND
    // =================================================

    async startRound({
        epoch = this.config.epoch,
        roundNumber,
        validators,
        seed = ""
    } = {}) {
        this.assertRunning();
        this.validateDependencies();
        this.validateValidators(validators);

        if (
            !Number.isSafeInteger(epoch) ||
            epoch < 0
        ) {
            throw new RangeError("Invalid epoch");
        }

        if (
            !Number.isSafeInteger(roundNumber) ||
            roundNumber < 0
        ) {
            throw new RangeError("Invalid roundNumber");
        }

        if (
            typeof seed !== "string" ||
            seed.length > 4096
        ) {
            throw new TypeError("Invalid proposer seed");
        }

        const roundId = this.createRoundId(
            epoch,
            roundNumber
        );

        if (this.rounds.has(roundId)) {
            throw new Error(
                "Consensus round already exists"
            );
        }

        if (
            this.countActiveRounds() >=
            this.config.maxActiveRounds
        ) {
            throw new Error(
                "Maximum active rounds limit reached"
            );
        }

        this.pruneStoredRounds();

        if (
            this.rounds.size >=
            this.config.maxStoredRounds
        ) {
            throw new Error(
                "Maximum stored rounds limit reached"
            );
        }

        const activeValidators =
            this.getActiveValidators(validators);

        const selectedProposer = await this.proposer.select(
            activeValidators,
            roundNumber,
            { epoch, seed }
        );

        this.assertRunning();

        if (
            !selectedProposer ||
            selectedProposer.id === undefined ||
            selectedProposer.id === null
        ) {
            throw new Error(
                "Unable to select a valid proposer"
            );
        }

        const proposerId = String(selectedProposer.id);

        const proposerExists = activeValidators.some(
            validator => String(validator.id) === proposerId
        );

        if (!proposerExists) {
            throw new Error(
                "Selected proposer is not in active validator set"
            );
        }

        /*
         * Snapshot validator identity.
         * Keep the public key available for signature verification.
         */

        const validatorSnapshot = activeValidators.map(
            validator => Object.freeze({ ...validator })
        );

        const now = Date.now();

        const round = {
            roundId,
            epoch,
            roundNumber,
            networkId: this.config.networkId,

            proposerId,
            validators: validatorSnapshot,

            block: null,
            status: "PROPOSER_SELECTED",

            createdAt: now,
            expiresAt: now + this.config.roundTimeout,

            result: null,
            finalizedAt: null,

            finalizing: false,
            processing: false
        };

        this.rounds.set(roundId, round);
        this.currentRound = roundId;

        this.statistics.roundsStarted++;

        this.emitSafe("round:started", {
            roundId,
            epoch,
            roundNumber,
            proposerId
        });

        this.emitSafe("proposer:selected", {
            roundId,
            proposer: { ...selectedProposer }
        });

        return {
            roundId,
            epoch,
            roundNumber,
            proposer: { ...selectedProposer },
            status: round.status,
            expiresAt: round.expiresAt
        };
    }

    // =================================================
    // PROPOSE BLOCK
    // =================================================

    async proposeBlock({
        roundId,
        proposerId,
        block
    } = {}) {
        this.assertRunning();

        return this.withRoundLock(roundId, async () => {
            const round = this.getRound(roundId);

            if (!round) {
                throw new Error(
                    "Consensus round not found"
                );
            }

            if (round.status !== "PROPOSER_SELECTED") {
                throw new Error(
                    "Round is not accepting a proposal"
                );
            }

            if (Date.now() >= round.expiresAt) {
                this.expireRound(roundId);

                throw new Error(
                    "Consensus round has expired"
                );
            }

            if (String(proposerId) !== round.proposerId) {
                this.statistics.proposalsRejected++;

                throw new Error(
                    "Only the selected proposer can submit a block"
                );
            }

            if (
                !block ||
                typeof block !== "object" ||
                Array.isArray(block)
            ) {
                this.statistics.proposalsRejected++;

                throw new TypeError(
                    "A valid block is required"
                );
            }

            if (
                !Number.isSafeInteger(block.height) ||
                block.height < 0
            ) {
                this.statistics.proposalsRejected++;

                throw new Error(
                    "Invalid block height"
                );
            }

            if (
                !Number.isFinite(block.timestamp) ||
                block.timestamp < 0
            ) {
                this.statistics.proposalsRejected++;

                throw new Error(
                    "Invalid block timestamp"
                );
            }

            if (
                block.transactions !== undefined &&
                !Array.isArray(block.transactions)
            ) {
                this.statistics.proposalsRejected++;

                throw new Error(
                    "Block transactions must be an array"
                );
            }

            const blockPayload = {
                ...block,
                proposer: round.proposerId
            };

            const calculatedHash =
                this.calculateBlockHash(blockPayload);

            if (
                block.hash !== undefined &&
                block.hash !== calculatedHash
            ) {
                this.statistics.proposalsRejected++;

                throw new Error(
                    "Submitted block hash does not match calculated hash"
                );
            }

            const proposedBlock = {
                ...blockPayload,
                hash: calculatedHash,
                roundId: round.roundId,
                epoch: round.epoch,
                networkId: this.config.networkId
            };

            /*
             * Create voting round before changing consensus state.
             */

            await this.voting.createRound(
                round.roundId,
                round.validators,
                proposedBlock.hash
            );

            this.assertRunning();

            if (Date.now() >= round.expiresAt) {
                this.expireRound(roundId);

                throw new Error(
                    "Round expired while registering proposal"
                );
            }

            round.block = proposedBlock;
            round.status = "VOTING";

            this.statistics.proposalsCreated++;

            this.emitSafe("block:proposed", {
                roundId: round.roundId,
                block: { ...proposedBlock }
            });

            this.emitSafe("voting:started", {
                roundId: round.roundId,
                blockHash: proposedBlock.hash
            });

            return {
                accepted: true,
                roundId: round.roundId,
                block: { ...proposedBlock },
                status: round.status
            };
        });
    }

    // =================================================
    // CAST VOTE
    // =================================================

    async castVote({
        roundId,
        validatorId,
        blockHash,
        vote,
        signature
    } = {}) {
        this.assertRunning();

        const round = this.getRound(roundId);

        if (!round) {
            throw new Error(
                "Consensus round not found"
            );
        }

        if (round.status !== "VOTING") {
            throw new Error(
                "Round is not accepting votes"
            );
        }

        if (Date.now() >= round.expiresAt) {
            this.expireRound(roundId);

            throw new Error(
                "Consensus round has expired"
            );
        }

        if (!round.block) {
            throw new Error(
                "Round has no proposed block"
            );
        }

        if (blockHash !== round.block.hash) {
            throw new Error(
                "Vote block hash mismatch"
            );
        }

        const validatorExists = round.validators.some(
            validator =>
                String(validator.id) === String(validatorId)
        );

        if (!validatorExists) {
            throw new Error(
                "Validator is not part of this consensus round"
            );
        }

        /*
         * voting.js owns duplicate-vote reservation and
         * cryptographic signature verification.
         */

        const result = await this.voting.castVote({
            roundId,
            validatorId,
            blockHash,
            vote,
            signature
        });

        if (
            !result ||
            result.accepted !== true
        ) {
            throw new Error(
                "Vote was not accepted by voting engine"
            );
        }

        /*
         * Re-check after asynchronous signature verification.
         */

        if (
            this.closed ||
            round.status !== "VOTING" ||
            Date.now() >= round.expiresAt
        ) {
            throw new Error(
                "Round closed while vote was being verified"
            );
        }

        this.statistics.votesAccepted++;

        this.emitSafe("vote:accepted", {
            roundId,
            validatorId: String(validatorId),
            blockHash,
            vote
        });

        return result;
    }

    // =================================================
    // PROCESS ROUND
    // =================================================

    async processRound(roundId) {
        this.assertRunning();

        return this.withRoundLock(roundId, async () => {
            const round = this.getRound(roundId);

            if (!round) {
                throw new Error(
                    "Consensus round not found"
                );
            }

            if (TERMINAL_STATUSES.has(round.status)) {
                return round.result;
            }

            if (
                round.status !== "VOTING" ||
                !round.block
            ) {
                throw new Error(
                    "Round is not ready for processing"
                );
            }

            if (Date.now() >= round.expiresAt) {
                this.expireRound(roundId);
                return round.result;
            }

            round.processing = true;

            try {
                const result = await this.voting.process({
                    block: round.block,
                    validators: round.validators,
                    roundId: round.roundId
                });

                if (
                    !result ||
                    typeof result !== "object"
                ) {
                    throw new Error(
                        "Voting engine returned an invalid result"
                    );
                }

                if (
                    this.closed ||
                    round.status !== "VOTING"
                ) {
                    return round.result;
                }

                if (Date.now() >= round.expiresAt) {
                    this.expireRound(roundId);
                    return round.result;
                }

                if (result.approved === true) {
                    if (
                        result.blockHash !== round.block.hash
                    ) {
                        throw new Error(
                            "Voting result block hash mismatch"
                        );
                    }

                    round.status = "APPROVED";

                    round.result = {
                        ...result,
                        roundId,
                        blockHash: round.block.hash,
                        status: "APPROVED"
                    };

                    this.statistics.blocksApproved++;

                    this.emitSafe("round:approved", {
                        roundId,
                        blockHash: round.block.hash,
                        result: { ...round.result }
                    });

                    if (this.config.autoFinalize) {
                        return this.finalizeRoundInternal(round);
                    }

                    return { ...round.result };
                }

                if (result.rejected === true) {
                    round.status = "REJECTED";

                    round.result = {
                        ...result,
                        roundId,
                        blockHash: round.block.hash,
                        status: "REJECTED"
                    };

                    this.statistics.failedRounds++;

                    this.emitSafe("round:rejected", {
                        roundId,
                        blockHash: round.block.hash,
                        result: { ...round.result }
                    });

                    return { ...round.result };
                }

                if (result.status === "EXPIRED") {
                    this.expireRound(roundId);
                    return round.result;
                }

                round.result = {
                    ...result,
                    roundId,
                    blockHash: round.block.hash,
                    status: "VOTING"
                };

                return { ...round.result };

            } finally {
                round.processing = false;
            }
        });
    }

    // =================================================
    // CERTIFICATE CREATION
    // =================================================

    async buildCertificate(round) {
        const provider = this.config.certificateProvider;

        if (typeof provider !== "function") {
            this.statistics.certificateFailures++;

            throw new Error(
                "Consensus certificate provider is not configured"
            );
        }

        const certificate = await provider({
            roundId: round.roundId,
            networkId: round.networkId,
            epoch: round.epoch,
            roundNumber: round.roundNumber,
            block: { ...round.block },
            validators: round.validators.map(
                validator => ({ ...validator })
            ),
            votingResult: { ...round.result },
            votes: this.voting.getVotes
                ? this.voting.getVotes(round.roundId)
                : null
        });

        if (
            !certificate ||
            typeof certificate !== "object" ||
            Array.isArray(certificate)
        ) {
            this.statistics.certificateFailures++;

            throw new Error(
                "Certificate provider returned an invalid certificate"
            );
        }

        return certificate;
    }

    // =================================================
    // FINALIZE ROUND
    // =================================================

    async finalizeRound(roundId) {
        this.assertRunning();

        return this.withRoundLock(roundId, async () => {
            const round = this.getRound(roundId);

            if (!round) {
                throw new Error(
                    "Consensus round not found"
                );
            }

            return this.finalizeRoundInternal(round);
        });
    }

    async finalizeRoundInternal(round) {
        if (round.status !== "APPROVED") {
            throw new Error(
                "Round has not been approved"
            );
        }

        if (round.finalizing) {
            throw new Error(
                "Round finalization is already in progress"
            );
        }

        if (!round.block || !round.result) {
            throw new Error(
                "Round is missing its block or approval result"
            );
        }

        if (
            round.result.approved !== true ||
            round.result.blockHash !== round.block.hash
        ) {
            throw new Error(
                "Invalid approval result"
            );
        }

        round.finalizing = true;

        try {
            /*
             * A certificate must be constructed from actual votes.
             * No boolean approval is converted into a certificate.
             */

            const certificate = await this.buildCertificate(round);

            this.assertRunning();

            if (
                round.status !== "APPROVED" ||
                round.result.blockHash !== round.block.hash
            ) {
                throw new Error(
                    "Round changed during certificate construction"
                );
            }

            const committed = await this.finality.commit({
                block: round.block,
                votes: {
                    ...round.result,
                    approved: true,
                    roundId: round.roundId,
                    blockHash: round.block.hash,
                    certificate
                }
            });

            if (committed !== true) {
                round.status = "FINALITY_FAILED";

                round.result = {
                    ...round.result,
                    finalized: false,
                    status: "FINALITY_FAILED"
                };

                this.statistics.finalityFailures++;

                this.emitSafe("finality:failed", {
                    roundId: round.roundId,
                    blockHash: round.block.hash
                });

                return { ...round.result };
            }

            round.status = "FINALIZED";
            round.finalizedAt = Date.now();

            round.result = {
                ...round.result,
                approved: true,
                finalized: true,
                blockHash: round.block.hash,
                status: "FINALIZED"
            };

            this.statistics.blocksFinalized++;

            this.emitSafe("block:finalized", {
                roundId: round.roundId,
                block: { ...round.block },
                result: { ...round.result }
            });

            return { ...round.result };

        } catch (error) {
            /*
             * Missing certificate provider is a finality failure,
             * not a successful block finalization.
             */

            if (round.status === "APPROVED") {
                round.status = "FINALITY_FAILED";

                round.result = {
                    ...round.result,
                    finalized: false,
                    status: "FINALITY_FAILED",
                    finalityError: error.message
                };

                this.statistics.finalityFailures++;

                this.emitSafe("finality:failed", {
                    roundId: round.roundId,
                    blockHash: round.block?.hash ?? null,
                    message: error.message
                });
            }

            throw error;

        } finally {
            round.finalizing = false;
        }
    }

    // =================================================
    // EXPIRE ROUND
    // =================================================

    expireRound(roundId) {
        const round = this.getRound(roundId);

        if (!round) {
            return false;
        }

        if (TERMINAL_STATUSES.has(round.status)) {
            return false;
        }

        if (round.finalizing) {
            return false;
        }

        round.status = "EXPIRED";

        this.statistics.timedOutRounds++;

        if (round.block) {
            try {
                this.voting.expireRound(roundId);
            } catch (error) {
                this.emitSafe("cleanup:error", {
                    roundId,
                    message: error.message
                });
            }
        }

        round.result = {
            approved: false,
            rejected: false,
            finalized: false,
            status: "EXPIRED",
            roundId,
            blockHash: round.block?.hash ?? null
        };

        this.emitSafe("round:expired", {
            roundId,
            proposerId: round.proposerId
        });

        return true;
    }

    // =================================================
    // EXPIRE OVERDUE ROUNDS
    // =================================================

    expireOverdueRounds(now = Date.now()) {
        if (!Number.isFinite(now)) {
            throw new TypeError(
                "now must be a finite timestamp"
            );
        }

        const expired = [];

        for (const [roundId, round] of this.rounds) {
            if (
                !TERMINAL_STATUSES.has(round.status) &&
                now >= round.expiresAt &&
                !round.finalizing &&
                !this.operationLocks.has(roundId)
            ) {
                if (this.expireRound(roundId)) {
                    expired.push(roundId);
                }
            }
        }

        return expired;
    }

    // =================================================
    // CLEANUP
    // =================================================

    cleanupRounds() {
        let removed = 0;

        for (const [roundId, round] of this.rounds) {
            if (
                !TERMINAL_STATUSES.has(round.status) ||
                round.finalizing ||
                round.processing ||
                this.operationLocks.has(roundId)
            ) {
                continue;
            }

            /*
             * Clear voting state first. If it is still processing
             * a signature, voting.js may reject this operation.
             */

            if (round.block) {
                try {
                    this.voting.clearRound(roundId);
                } catch (error) {
                    this.emitSafe("cleanup:error", {
                        roundId,
                        message: error.message
                    });

                    continue;
                }
            }

            this.rounds.delete(roundId);
            removed++;
        }

        if (
            this.currentRound &&
            !this.rounds.has(this.currentRound)
        ) {
            this.currentRound = null;
        }

        return removed;
    }

    // =================================================
    // ROUND STATUS
    // =================================================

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
            finalizedAt: round.finalizedAt,
            finalizing: round.finalizing,
            processing: round.processing
        };
    }

    getCurrentRound() {
        if (!this.currentRound) {
            return null;
        }

        return this.getRoundStatus(this.currentRound);
    }

    // =================================================
    // CHAIN STATE
    // =================================================

    getChainState() {
        if (
            !this.finality ||
            typeof this.finality.chainState !== "function"
        ) {
            return null;
        }

        return this.finality.chainState();
    }

    // =================================================
    // HEALTH
    // =================================================

    health() {
        const activeRounds = this.countActiveRounds();

        return {
            version: VERSION,
            networkId: this.config.networkId,
            epoch: this.config.epoch,
            status: this.closed ? "STOPPED" : "RUNNING",

            activeRounds,
            storedRounds: this.rounds.size,
            pendingOperations: this.operationLocks.size,
            currentRound: this.currentRound,

            certificateProviderConfigured:
                typeof this.config.certificateProvider === "function",

            proposer:
                typeof this.proposer.health === "function"
                    ? this.proposer.health([])
                    : null,

            voting:
                typeof this.voting.health === "function"
                    ? this.voting.health()
                    : null,

            finality:
                typeof this.finality.health === "function"
                    ? this.finality.health()
                    : null
        };
    }

    // =================================================
    // STATISTICS
    // =================================================

    statisticsReport() {
        return {
            version: VERSION,
            ...this.statistics,
            activeRounds: this.countActiveRounds(),
            storedRounds: this.rounds.size,
            pendingOperations: this.operationLocks.size
        };
    }

    // =================================================
    // SHUTDOWN
    // =================================================

    shutdown() {
        if (this.operationLocks.size > 0) {
            throw new Error(
                "Cannot shut down while consensus operations are pending"
            );
        }

        for (const [roundId, round] of this.rounds) {
            if (
                round.block &&
                typeof this.voting.clearRound === "function"
            ) {
                try {
                    this.voting.clearRound(roundId);
                } catch (error) {
                    this.emitSafe("cleanup:error", {
                        roundId,
                        message: error.message
                    });
                }
            }
        }

        this.rounds.clear();
        this.currentRound = null;
        this.closed = true;

        this.emitSafe("consensus:shutdown", {
            networkId: this.config.networkId,
            timestamp: Date.now()
        });

        this.removeAllListeners();

        return true;
    }
}

// =====================================================
// EXPORT
// =====================================================

const consensus = new BXConsensusEngine();

module.exports = consensus;
module.exports.BXConsensusEngine = BXConsensusEngine;
