
"use strict";

/*
========================================================
BXS NETWORK
BRIDGE VALIDATORS ENGINE
Version: 4.2.0
========================================================

Module:
    bx-bridge/validators.js

Responsibilities:
    - Validator registration
    - Public key verification
    - Signed validator attestations
    - Weighted voting
    - Quorum verification
    - Duplicate vote prevention
    - Validator suspension
    - Validator activation
    - Validator slashing
    - Persistent recovery
    - Audit history
    - Validator statistics

Security:
    - No unsigned approvals
    - No duplicate votes
    - No suspended validator approvals
    - No automatic trust in voting power
    - No settlement based on votes alone

External requirements:
    - Signature verification service
    - Persistent storage with atomic claim support
    - Trusted validator enrollment process

========================================================
*/

const crypto = require("crypto");

/*
========================================================
CONSTANTS
========================================================
*/

const VERSION = "4.2.0";

const STORAGE_KEY = "bridge.validators";

const VOTES_STORAGE_KEY = "bridge.validator.votes";

const AUDIT_STORAGE_KEY = "bridge.validator.audit";

const STATUS = Object.freeze({

    ACTIVE: "ACTIVE",

    SUSPENDED: "SUSPENDED",

    SLASHED: "SLASHED",

    INACTIVE: "INACTIVE"

});

const VOTE = Object.freeze({

    APPROVE: "APPROVE",

    REJECT: "REJECT"

});

const VALID_STATUSES = Object.values(STATUS);

const VALID_VOTES = Object.values(VOTE);

/*
========================================================
ERROR HELPER
========================================================
*/

function createError(code, message = code) {

    const error = new Error(message);

    error.code = code;

    return error;

}

/*
========================================================
VALIDATION HELPERS
========================================================
*/

function requiredString(value, field) {

    if (
        typeof value !== "string" ||
        value.trim() === ""
    ) {

        throw createError(
            `INVALID_${field.toUpperCase()}`
        );

    }

    return value.trim();

}

function normalizeStake(value) {

    const stake = String(value ?? "0");

    if (!/^(0|[1-9][0-9]*)$/.test(stake)) {

        throw createError(
            "INVALID_VALIDATOR_STAKE"
        );

    }

    return stake;

}

function normalizeVotingPower(value) {

    const power = Number(value ?? 0);

    if (
        !Number.isSafeInteger(power) ||
        power < 0
    ) {

        throw createError(
            "INVALID_VOTING_POWER"
        );

    }

    return power;

}

function clone(value) {

    if (value === undefined) {
        return undefined;
    }

    return JSON.parse(
        JSON.stringify(value)
    );

}

/*
========================================================
VALIDATOR ENGINE
========================================================
*/

class BridgeValidators {

    constructor(options = {}) {

        this.storage = options.storage;

        this.cache = options.cache;

        this.consensus = options.consensus;

        this.config = options.config || {};

        /*
        ----------------------------------------
        CRYPTOGRAPHIC SERVICES
        ----------------------------------------
        */

        this.signatureVerifier =
            options.signatureVerifier;

        this.publicKeyVerifier =
            options.publicKeyVerifier;

        /*
        ----------------------------------------
        STATE
        ----------------------------------------
        */

        this.validators = new Map();

        this.votes = new Map();

        this.auditLog = [];

        this.initialized = false;

        this.paused = false;

        this.locks = new Map();

        /*
        ----------------------------------------
        METRICS
        ----------------------------------------
        */

        this.metrics = {

            registered: 0,

            active: 0,

            suspended: 0,

            slashed: 0,

            approvals: 0,

            rejected: 0,

            duplicateVotesBlocked: 0,

            invalidSignatures: 0,

            failedVerifications: 0

        };

    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _setting(key, fallback) {

        return (
            this.config[key] !== undefined
                ? this.config[key]
                : fallback
        );

    }

    _assertOperational() {

        if (this.paused) {

            throw createError(
                "VALIDATOR_ENGINE_PAUSED"
            );

        }

    }

    /*
    ==========================================
    INITIALIZATION
    ==========================================
    */

    async initialize() {

        if (this.initialized) {
            return this.health();
        }

        if (this.storage?.get) {

            const [
                savedValidators,
                savedVotes,
                savedAudit
            ] = await Promise.all([

                this.storage.get(STORAGE_KEY),

                this.storage.get(VOTES_STORAGE_KEY),

                this.storage.get(AUDIT_STORAGE_KEY)

            ]);

            if (Array.isArray(savedValidators)) {

                for (const validator of savedValidators) {

                    if (
                        validator?.address &&
                        VALID_STATUSES.includes(
                            validator.status
                        )
                    ) {

                        this.validators.set(
                            validator.address,
                            validator
                        );

                    }

                }

            }

            if (Array.isArray(savedVotes)) {

                for (const vote of savedVotes) {

                    if (
                        vote?.proposalId &&
                        vote?.address
                    ) {

                        const key = this._voteKey(
                            vote.proposalId,
                            vote.address
                        );

                        this.votes.set(key, vote);

                    }

                }

            }

            if (Array.isArray(savedAudit)) {

                this.auditLog = savedAudit;

            }

        }

        this.initialized = true;

        this._recalculateMetrics();

        await this.warmCache();

        return this.health();

    }

    async _ensureInitialized() {

        if (!this.initialized) {

            await this.initialize();

        }

    }

    /*
    ==========================================
    LOCKING
    ==========================================
    */

    async _withLock(key, callback) {

        const previous =
            this.locks.get(key) ||
            Promise.resolve();

        let release;

        const current = new Promise(resolve => {

            release = resolve;

        });

        this.locks.set(key, current);

        await previous;

        try {

            return await callback();

        } finally {

            release();

            if (
                this.locks.get(key) === current
            ) {

                this.locks.delete(key);

            }

        }

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage?.set) {

            throw createError(
                "VALIDATOR_PERSISTENCE_UNAVAILABLE"
            );

        }

        await this.storage.set(
            STORAGE_KEY,
            this.list()
        );

        await this.storage.set(
            VOTES_STORAGE_KEY,
            Array.from(this.votes.values())
        );

        await this.storage.set(
            AUDIT_STORAGE_KEY,
            this.auditLog
        );

        return true;

    }

    async warmCache() {

        if (!this.cache?.set) {
            return false;
        }

        await this.cache.set(
            STORAGE_KEY,
            this.list()
        );

        await this.cache.set(
            VOTES_STORAGE_KEY,
            Array.from(this.votes.values())
        );

        return true;

    }

    /*
    ==========================================
    AUDIT LOG
    ==========================================
    */

    async _audit(action, address, details = {}) {

        const entry = {

            id: crypto.randomUUID(),

            action,

            address: address || null,

            details: clone(details),

            timestamp: Date.now()

        };

        this.auditLog.push(entry);

        const maxEntries =
            this._setting(
                "maxAuditEntries",
                10000
            );

        if (
            this.auditLog.length > maxEntries
        ) {

            this.auditLog =
                this.auditLog.slice(-maxEntries);

        }

        return entry;

    }

    /*
    ==========================================
    PUBLIC KEY VALIDATION
    ==========================================
    */

    async _validatePublicKey(publicKey) {

        requiredString(
            publicKey,
            "public_key"
        );

        if (
            typeof this.publicKeyVerifier !==
            "function"
        ) {

            throw createError(
                "PUBLIC_KEY_VERIFIER_UNAVAILABLE"
            );

        }

        const valid =
            await this.publicKeyVerifier(
                publicKey
            );

        if (valid !== true) {

            throw createError(
                "INVALID_PUBLIC_KEY"
            );

        }

        return true;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data = {}) {

        await this._ensureInitialized();

        this._assertOperational();

        const address = requiredString(
            data.address,
            "address"
        );

        const publicKey = requiredString(
            data.publicKey,
            "public_key"
        );

        return this._withLock(
            `validator:${address}`,
            async () => {

                if (this.validators.has(address)) {

                    throw createError(
                        "VALIDATOR_ALREADY_REGISTERED"
                    );

                }

                await this._validatePublicKey(
                    publicKey
                );

                const validator = {

                    id: crypto.randomUUID(),

                    address,

                    publicKey,

                    name:
                        typeof data.name === "string"
                            ? data.name.trim()
                            : "Unnamed Validator",

                    stake: normalizeStake(
                        data.stake
                    ),

                    votingPower: normalizeVotingPower(
                        data.votingPower
                    ),

                    status: STATUS.ACTIVE,

                    approvals: 0,

                    rejected: 0,

                    slashed: 0,

                    joinedAt: Date.now(),

                    updatedAt: Date.now()

                };

                this.validators.set(
                    address,
                    validator
                );

                await this._audit(
                    "VALIDATOR_REGISTERED",
                    address,
                    {
                        validatorId: validator.id
                    }
                );

                this._recalculateMetrics();

                await this.persist();

                return clone(validator);

            }
        );

    }

    /*
    ==========================================
    APPROVAL SIGNATURE VERIFICATION
    ==========================================
    */

    async _verifySignature(
        validator,
        voteData
    ) {

        if (
            typeof this.signatureVerifier !==
            "function"
        ) {

            throw createError(
                "SIGNATURE_VERIFIER_UNAVAILABLE"
            );

        }

        const valid = await this.signatureVerifier({

            publicKey: validator.publicKey,

            address: validator.address,

            message: voteData.message,

            signature: voteData.signature,

            algorithm: voteData.algorithm

        });

        if (valid !== true) {

            this.metrics.invalidSignatures++;

            throw createError(
                "INVALID_VALIDATOR_SIGNATURE"
            );

        }

        return true;

    }

    /*
    ==========================================
    VOTE KEY
    ==========================================
    */

    _voteKey(proposalId, address) {

        return `${proposalId}:${address}`;

    }

    /*
    ==========================================
    ATOMIC VOTE CLAIM
    ==========================================
    */

    async _claimVote(proposalId, address) {

        const key = this._voteKey(
            proposalId,
            address
        );

        if (this.storage?.claim) {

            const claimed =
                await this.storage.claim(
                    `bridge:validator:vote:${key}`,
                    true
                );

            if (!claimed) {

                throw createError(
                    "DUPLICATE_VALIDATOR_VOTE"
                );

            }

            return true;

        }

        if (this.storage?.setIfAbsent) {

            const claimed =
                await this.storage.setIfAbsent(
                    `bridge:validator:vote:${key}`,
                    true
                );

            if (!claimed) {

                throw createError(
                    "DUPLICATE_VALIDATOR_VOTE"
                );

            }

            return true;

        }

        if (this.votes.has(key)) {

            throw createError(
                "DUPLICATE_VALIDATOR_VOTE"
            );

        }

        return true;

    }

    /*
    ==========================================
    CAST VOTE
    ==========================================
    */

    async castVote(
        address,
        proposalId,
        decision,
        signatureData = {}
    ) {

        await this._ensureInitialized();

        this._assertOperational();

        address = requiredString(
            address,
            "address"
        );

        proposalId = requiredString(
            proposalId,
            "proposal_id"
        );

        if (!VALID_VOTES.includes(decision)) {

            throw createError(
                "INVALID_VOTE_DECISION"
            );

        }

        return this._withLock(
            `vote:${this._voteKey(proposalId, address)}`,
            async () => {

                const validator = this.get(address);

                if (!validator) {

                    throw createError(
                        "VALIDATOR_NOT_FOUND"
                    );

                }

                if (
                    validator.status !== STATUS.ACTIVE
                ) {

                    throw createError(
                        "VALIDATOR_NOT_ACTIVE"
                    );

                }

                if (
                    validator.votingPower <= 0
                ) {

                    throw createError(
                        "VALIDATOR_HAS_NO_VOTING_POWER"
                    );

                }

                const message = {

                    domain: "BXS_BRIDGE_VALIDATOR_VOTE",

                    version: VERSION,

                    validatorAddress: address,

                    proposalId,

                    decision,

                    timestamp: signatureData.timestamp,

                    nonce: signatureData.nonce

                };

                if (
                    !Number.isSafeInteger(message.timestamp) ||
                    !message.nonce
                ) {

                    throw createError(
                        "INVALID_VOTE_SIGNING_DATA"
                    );

                }

                const maxClockDrift =
                    this._setting(
                        "maxClockDrift",
                        30000
                    );

                if (
                    Math.abs(
                        Date.now() - message.timestamp
                    ) > maxClockDrift
                ) {

                    throw createError(
                        "VOTE_TIMESTAMP_EXPIRED"
                    );

                }

                await this._verifySignature(
                    validator,
                    {
                        message,
                        signature: signatureData.signature,
                        algorithm: signatureData.algorithm
                    }
                );

                const voteKey = this._voteKey(
                    proposalId,
                    address
                );

                if (this.votes.has(voteKey)) {

                    this.metrics.duplicateVotesBlocked++;

                    throw createError(
                        "DUPLICATE_VALIDATOR_VOTE"
                    );

                }

                await this._claimVote(
                    proposalId,
                    address
                );

                const vote = {

                    id: crypto.randomUUID(),

                    proposalId,

                    address,

                    decision,

                    votingPower: validator.votingPower,

                    signature: signatureData.signature,

                    nonce: message.nonce,

                    timestamp: message.timestamp,

                    createdAt: Date.now()

                };

                this.votes.set(
                    voteKey,
                    vote
                );

                if (decision === VOTE.APPROVE) {

                    validator.approvals++;

                    this.metrics.approvals++;

                } else {

                    validator.rejected++;

                    this.metrics.rejected++;

                }

                validator.updatedAt = Date.now();

                await this._audit(
                    "VALIDATOR_VOTE_CAST",
                    address,
                    {
                        proposalId,
                        decision,
                        votingPower: validator.votingPower
                    }
                );

                await this.persist();

                return clone(vote);

            }
        );

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    async approve(
        address,
        proposalId,
        signatureData = {}
    ) {

        return this.castVote(
            address,
            proposalId,
            VOTE.APPROVE,
            signatureData
        );

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    async reject(
        address,
        proposalId,
        signatureData = {}
    ) {

        return this.castVote(
            address,
            proposalId,
            VOTE.REJECT,
            signatureData
        );

    }

    /*
    ==========================================
    PROPOSAL VOTES
    ==========================================
    */

    getProposalVotes(proposalId) {

        const votes = Array.from(
            this.votes.values()
        ).filter(
            vote => vote.proposalId === proposalId
        );

        const approvals = votes.filter(
            vote => vote.decision === VOTE.APPROVE
        );

        const rejections = votes.filter(
            vote => vote.decision === VOTE.REJECT
        );

        const totalVotingPower =
            this.active().reduce(
                (total, validator) =>
                    total + BigInt(validator.votingPower),
                0n
            );

        const approvalPower =
            approvals.reduce(
                (total, vote) =>
                    total + BigInt(vote.votingPower),
                0n
            );

        const rejectionPower =
            rejections.reduce(
                (total, vote) =>
                    total + BigInt(vote.votingPower),
                0n
            );

        return {

            proposalId,

            totalVotingPower:
                totalVotingPower.toString(),

            approvalPower:
                approvalPower.toString(),

            rejectionPower:
                rejectionPower.toString(),

            approvalCount: approvals.length,

            rejectionCount: rejections.length,

            totalVotes: votes.length

        };

    }

    /*
    ==========================================
    QUORUM VERIFICATION
    ==========================================
    */

    verifyQuorum(proposalId) {

        const result =
            this.getProposalVotes(proposalId);

        const threshold =
            this._setting(
                "approvalThreshold",
                0.67
            );

        const minimumValidators =
            this._setting(
                "minimumValidators",
                3
            );

        const total =
            BigInt(result.totalVotingPower);

        const approval =
            BigInt(result.approvalPower);

        const rejection =
            BigInt(result.rejectionPower);

        const minimum =
            BigInt(minimumValidators);

        if (
            BigInt(result.approvalCount) < minimum
        ) {

            return {
                approved: false,
                reason: "INSUFFICIENT_VALIDATOR_COUNT",
                ...result
            };

        }

        if (total <= 0n) {

            return {
                approved: false,
                reason: "NO_ACTIVE_VOTING_POWER",
                ...result
            };

        }

        /*
        Integer-safe weighted threshold.
        */

        const scale = 1000000n;

        const thresholdScaled =
            BigInt(
                Math.ceil(threshold * Number(scale))
            );

        const approved =
            approval * scale >=
            (total * thresholdScaled);

        const rejected =
            rejection * 2n > total;

        return {

            approved: approved && !rejected,

            reason: rejected
                ? "REJECTION_THRESHOLD_REACHED"
                : approved
                    ? "QUORUM_REACHED"
                    : "INSUFFICIENT_APPROVAL_POWER",

            ...result

        };

    }

    /*
    ==========================================
    VERIFY ATTESTATIONS
    ==========================================
    */

    async verifyAttestations(
        proposal,
        attestations
    ) {

        await this._ensureInitialized();

        if (
            !proposal ||
            !proposal.id
        ) {

            throw createError(
                "INVALID_PROPOSAL"
            );

        }

        if (!Array.isArray(attestations)) {

            throw createError(
                "INVALID_ATTESTATIONS"
            );

        }

        const seen = new Set();

        const expectedHash =
            proposal.hash;

        for (const attestation of attestations) {

            if (
                !attestation ||
                !attestation.address ||
                !attestation.signature
            ) {

                throw createError(
                    "INVALID_ATTESTATION"
                );

            }

            if (seen.has(attestation.address)) {

                throw createError(
                    "DUPLICATE_ATTESTATION"
                );

            }

            seen.add(attestation.address);

            const validator = this.get(
                attestation.address
            );

            if (
                !validator ||
                validator.status !== STATUS.ACTIVE
            ) {

                throw createError(
                    "UNAUTHORIZED_VALIDATOR"
                );

            }

            if (
                attestation.proposalId !== proposal.id ||
                attestation.proposalHash !== expectedHash ||
                attestation.decision !== VOTE.APPROVE
            ) {

                throw createError(
                    "ATTESTATION_CONTEXT_MISMATCH"
                );

            }

            const message = {

                domain: "BXS_BRIDGE_VALIDATOR_ATTESTATION",

                version: VERSION,

                proposalId: proposal.id,

                proposalHash: expectedHash,

                validatorAddress: validator.address,

                decision: VOTE.APPROVE

            };

            await this._verifySignature(
                validator,
                {
                    message,
                    signature: attestation.signature,
                    algorithm: attestation.algorithm
                }
            );

        }

        const activePower =
            this.active().reduce(
                (total, validator) =>
                    total + BigInt(validator.votingPower),
                0n
            );

        const approvalPower =
            Array.from(seen).reduce(
                (total, address) =>
                    total + BigInt(
                        this.get(address).votingPower
                    ),
                0n
            );

        const threshold =
            this._setting(
                "approvalThreshold",
                0.67
            );

        const minimum =
            this._setting(
                "minimumValidators",
                3
            );

        const scale = 1000000n;

        const thresholdScaled =
            BigInt(
                Math.ceil(threshold * Number(scale))
            );

        const approved =
            seen.size >= minimum &&
            activePower > 0n &&
            approvalPower * scale >=
                activePower * thresholdScaled;

        if (!approved) {

            this.metrics.failedVerifications++;

            return {
                approved: false,
                reason: "ATTESTATION_QUORUM_NOT_REACHED"
            };

        }

        return {

            approved: true,

            proposalId: proposal.id,

            validatorCount: seen.size,

            approvalPower: approvalPower.toString(),

            totalVotingPower: activePower.toString()

        };

    }

    /*
    ==========================================
    SUSPEND
    ==========================================
    */

    async suspend(address, reason = "ADMINISTRATIVE_ACTION") {

        await this._ensureInitialized();

        this._assertOperational();

        const validator = this.get(address);

        if (!validator) {
            return false;
        }

        if (validator.status === STATUS.SLASHED) {

            throw createError(
                "CANNOT_SUSPEND_SLASHED_VALIDATOR"
            );

        }

        if (validator.status === STATUS.SUSPENDED) {
            return true;
        }

        validator.status = STATUS.SUSPENDED;

        validator.reason = reason;

        validator.suspendedAt = Date.now();

        validator.updatedAt = Date.now();

        await this._audit(
            "VALIDATOR_SUSPENDED",
            address,
            { reason }
        );

        this._recalculateMetrics();

        await this.persist();

        return clone(validator);

    }

    /*
    ==========================================
    ACTIVATE
    ==========================================
    */

    async activate(address) {

        await this._ensureInitialized();

        this._assertOperational();

        const validator = this.get(address);

        if (!validator) {
            return false;
        }

        if (validator.status === STATUS.SLASHED) {

            throw createError(
                "SLASHED_VALIDATOR_CANNOT_BE_ACTIVATED"
            );

        }

        if (validator.status === STATUS.ACTIVE) {
            return true;
        }

        validator.status = STATUS.ACTIVE;

        validator.activatedAt = Date.now();

        validator.updatedAt = Date.now();

        delete validator.reason;

        await this._audit(
            "VALIDATOR_ACTIVATED",
            address
        );

        this._recalculateMetrics();

        await this.persist();

        return true;

    }

    /*
    ==========================================
    DEACTIVATE
    ==========================================
    */

    async deactivate(address, reason = "VOLUNTARY_EXIT") {

        await this._ensureInitialized();

        this._assertOperational();

        const validator = this.get(address);

        if (!validator) {
            return false;
        }

        if (validator.status === STATUS.SLASHED) {

            throw createError(
                "CANNOT_DEACTIVATE_SLASHED_VALIDATOR"
            );

        }

        validator.status = STATUS.INACTIVE;

        validator.reason = reason;

        validator.updatedAt = Date.now();

        await this._audit(
            "VALIDATOR_DEACTIVATED",
            address,
            { reason }
        );

        this._recalculateMetrics();

        await this.persist();

        return true;

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    async slash(address, reason) {

        await this._ensureInitialized();

        this._assertOperational();

        reason = requiredString(
            reason,
            "slash_reason"
        );

        const validator = this.get(address);

        if (!validator) {
            return false;
        }

        if (validator.status === STATUS.SLASHED) {
            return clone(validator);
        }

        validator.status = STATUS.SLASHED;

        validator.slashed++;

        validator.reason = reason;

        validator.slashedAt = Date.now();

        validator.updatedAt = Date.now();

        await this._audit(
            "VALIDATOR_SLASHED",
            address,
            { reason }
        );

        this._recalculateMetrics();

        await this.persist();

        return clone(validator);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(address) {

        const validator =
            this.validators.get(address);

        return validator
            ? clone(validator)
            : null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(address) {

        return this.validators.has(address);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(
            this.validators.values()
        ).map(clone);

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {

        return this.list().filter(
            validator =>
                validator.status === STATUS.ACTIVE
        );

    }

    /*
    ==========================================
    SUSPENDED
    ==========================================
    */

    suspended() {

        return this.list().filter(
            validator =>
                validator.status === STATUS.SUSPENDED
        );

    }

    /*
    ==========================================
    SLASHED
    ==========================================
    */

    slashed() {

        return this.list().filter(
            validator =>
                validator.status === STATUS.SLASHED
        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword = String(keyword)
            .toLowerCase();

        return this.list().filter(validator => {

            return (
                validator.address.toLowerCase()
                    .includes(keyword) ||

                validator.name.toLowerCase()
                    .includes(keyword)
            );

        });

    }

    /*
    ==========================================
    VOTE LOOKUP
    ==========================================
    */

    getVote(proposalId, address) {

        const vote = this.votes.get(
            this._voteKey(proposalId, address)
        );

        return vote
            ? clone(vote)
            : null;

    }

    /*
    ==========================================
    AUDIT HISTORY
    ==========================================
    */

    getAuditLog(address = null) {

        const entries = address
            ? this.auditLog.filter(
                entry => entry.address === address
            )
            : this.auditLog;

        return clone(entries);

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    _recalculateMetrics() {

        const validators = this.list();

        this.metrics.registered =
            validators.length;

        this.metrics.active =
            validators.filter(
                item => item.status === STATUS.ACTIVE
            ).length;

        this.metrics.suspended =
            validators.filter(
                item => item.status === STATUS.SUSPENDED
            ).length;

        this.metrics.slashed =
            validators.filter(
                item => item.status === STATUS.SLASHED
            ).length;

    }

    statistics() {

        this._recalculateMetrics();

        return {

            total: this.validators.size,

            active: this.metrics.active,

            suspended: this.metrics.suspended,

            slashed: this.metrics.slashed,

            approvals: this.metrics.approvals,

            rejected: this.metrics.rejected,

            duplicateVotesBlocked:
                this.metrics.duplicateVotesBlocked,

            invalidSignatures:
                this.metrics.invalidSignatures,

            failedVerifications:
                this.metrics.failedVerifications

        };

    }

    /*
    ==========================================
    PAUSE / RESUME
    ==========================================
    */

    pause() {

        this.paused = true;

        return true;

    }

    resume() {

        this.paused = false;

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: this.initialized,

            service: "bridge-validators",

            version: VERSION,

            paused: this.paused,

            validators: this.validators.size,

            votes: this.votes.size,

            signatureVerifierAvailable:
                typeof this.signatureVerifier === "function",

            publicKeyVerifierAvailable:
                typeof this.publicKeyVerifier === "function",

            persistentStorageAvailable:
                Boolean(this.storage),

            statistics: this.statistics(),

            timestamp: Date.now()

        };

    }

}

/*
========================================================
STATIC EXPORTS
========================================================
*/

BridgeValidators.VERSION = VERSION;

BridgeValidators.STATUS = STATUS;

BridgeValidators.VOTE = VOTE;

/*
========================================================
MODULE EXPORT
========================================================
*/

module.exports = BridgeValidators;
