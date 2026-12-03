"use strict";

/*
====================================================
BXS NETWORK
MULTISIG ENGINE
Version: 4.2.0
====================================================

Multi-signature approval engine.

Security:
- Validated signer membership.
- Validated threshold.
- Duplicate approval prevention.
- Approval/rejection exclusivity.
- Proposal signer snapshot.
- Proposal threshold snapshot.
- Rejected/cancelled proposal protection.
- Immutable public snapshots.
- Integer-only financial amounts.
- Safe event notification.
- Execution state protection.

IMPORTANT:
This implementation uses in-memory storage.
It is NOT a production signing or custody system.

Real-money deployment requires:
- Durable database transactions.
- Cryptographic signer authentication.
- Hardware-backed private-key custody.
- Distributed locking.
- Persistent idempotency.
- Independent audit.
- Verified settlement.
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class MultisigEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.proposals = new Map();

        this.signers = new Set();

        this.config = options.config || {};

        this.version = "4.2.0";

        this.storageMode = "IN_MEMORY_ONLY";

        this.createdAt = Date.now();

        this.updatedAt = this.createdAt;

        this.operationSequence = 0;

        const initialSigners = options.signers || [];

        if (!Array.isArray(initialSigners)) {
            throw new TypeError("Signers must be an array");
        }

        for (const signer of initialSigners) {

            this.signers.add(
                this._validateSigner(signer)
            );

        }

        const threshold =
            options.threshold === undefined
                ? 5
                : options.threshold;

        this.threshold = this._validateThreshold(
            threshold,
            this.signers.size
        );

        if (
            this.signers.size === 0 &&
            options.threshold !== undefined &&
            options.threshold !== 0
        ) {

            throw new Error(
                "Cannot configure a positive threshold without signers"
            );

        }

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateSigner(address) {

        if (
            typeof address !== "string" ||
            !address.trim()
        ) {

            throw new TypeError(
                "Invalid signer address"
            );

        }

        return address.trim();

    }

    _validateThreshold(threshold, signerCount) {

        if (
            !Number.isSafeInteger(threshold) ||
            threshold < 1
        ) {

            throw new RangeError(
                "Threshold must be a positive integer"
            );

        }

        if (threshold > signerCount) {

            throw new RangeError(
                "Threshold cannot exceed the number of signers"
            );

        }

        return threshold;

    }

    _validateProposalId(proposalId) {

        if (
            typeof proposalId !== "string" ||
            !proposalId.trim()
        ) {

            throw new TypeError(
                "Proposal ID is required"
            );

        }

        return proposalId.trim();

    }

    _normalizeAmount(amount) {

        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {

            throw new TypeError(
                "Proposal amount must be an integer"
            );

        }

        if (
            typeof amount === "number" &&
            !Number.isSafeInteger(amount)
        ) {

            throw new TypeError(
                "Unsafe amount: use integer string or BigInt"
            );

        }

        const value = String(amount);

        if (!/^(0|[1-9][0-9]*)$/.test(value)) {

            throw new TypeError(
                "Invalid amount: expected non-negative integer base units"
            );

        }

        return value;

    }

    _cloneObject(value, label = "Data") {

        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {

            throw new TypeError(
                `${label} must be an object`
            );

        }

        try {

            return structuredClone(value);

        } catch (_) {

            throw new TypeError(
                `${label} contains unsupported data`
            );

        }

    }

    _getProposal(proposalId) {

        const id = this._validateProposalId(proposalId);

        const proposal = this.proposals.get(id);

        if (!proposal) {

            throw new Error(
                "Proposal not found"
            );

        }

        return proposal;

    }

    _assertPending(proposal) {

        if (proposal.status !== "PENDING") {

            throw new Error(
                `Proposal is not pending: ${proposal.status}`
            );

        }

    }

    _touch(proposal) {

        const now = Date.now();

        proposal.updatedAt = now;

        this.updatedAt = now;

    }

    /*
    ==========================================
    SAFE EVENT EMISSION
    ==========================================
    */

    _emitSafe(event, payload) {

        this.operationSequence += 1;

        const eventData = Object.freeze({

            ...payload,

            sequence: this.operationSequence,

            timestamp: Date.now()

        });

        for (const listener of this.rawListeners(event)) {

            try {

                listener.call(this, eventData);

            } catch (error) {

                try {

                    super.emit(
                        "multisig.listener.error",
                        {
                            event,
                            message: error.message
                        }
                    );

                } catch (_) {
                    // Do not reverse committed state.
                }

            }

        }

    }

    /*
    ==========================================
    PUBLIC SNAPSHOT
    ==========================================
    */

    _snapshot(proposal) {

        return {

            id: proposal.id,

            type: proposal.type,

            action: proposal.action,

            amount: proposal.amount,

            target: proposal.target,

            approvals: [...proposal.approvals],

            rejections: [...proposal.rejections],

            signers: [...proposal.signers],

            threshold: proposal.threshold,

            executed: proposal.executed,

            status: proposal.status,

            metadata: structuredClone(
                proposal.metadata
            ),

            createdAt: proposal.createdAt,

            updatedAt: proposal.updatedAt,

            executedAt: proposal.executedAt || null

        };

    }

    /*
    ==========================================
    SIGNERS
    ==========================================
    */

    addSigner(address) {

        const signer = this._validateSigner(address);

        if (this.signers.has(signer)) {

            return false;

        }

        const nextCount = this.signers.size + 1;

        if (this.threshold > nextCount) {

            throw new Error(
                "Invalid signer configuration"
            );

        }

        this.signers.add(signer);

        this.updatedAt = Date.now();

        this._emitSafe(
            "multisig.signer.added",
            {
                signer,
                signerCount: this.signers.size
            }
        );

        return true;

    }

    removeSigner(address) {

        const signer = this._validateSigner(address);

        if (!this.signers.has(signer)) {
            return false;
        }

        if (this.signers.size - 1 < this.threshold) {

            throw new Error(
                "Cannot remove signer: threshold would become invalid"
            );

        }

        this.signers.delete(signer);

        this.updatedAt = Date.now();

        this._emitSafe(
            "multisig.signer.removed",
            {
                signer,
                signerCount: this.signers.size
            }
        );

        return true;

    }

    listSigners() {

        return Array.from(this.signers);

    }

    isSigner(address) {

        if (typeof address !== "string") {
            return false;
        }

        return this.signers.has(address.trim());

    }

    /*
    ==========================================
    UPDATE THRESHOLD
    ==========================================
    */

    setThreshold(threshold) {

        const validated = this._validateThreshold(
            threshold,
            this.signers.size
        );

        this.threshold = validated;

        this.updatedAt = Date.now();

        this._emitSafe(
            "multisig.threshold.updated",
            {
                threshold: validated
            }
        );

        return this.threshold;

    }

    /*
    ==========================================
    CREATE PROPOSAL
    ==========================================
    */

    createProposal(payload) {

        if (
            !payload ||
            typeof payload !== "object" ||
            Array.isArray(payload)
        ) {

            throw new TypeError(
                "Invalid proposal payload"
            );

        }

        if (
            typeof payload.type !== "string" ||
            !payload.type.trim()
        ) {

            throw new TypeError(
                "Proposal type is required"
            );

        }

        if (
            typeof payload.action !== "string" ||
            !payload.action.trim()
        ) {

            throw new TypeError(
                "Proposal action is required"
            );

        }

        if (this.signers.size === 0) {

            throw new Error(
                "No authorized signers configured"
            );

        }

        this._validateThreshold(
            this.threshold,
            this.signers.size
        );

        const amount = this._normalizeAmount(
            payload.amount === undefined
                ? "0"
                : payload.amount
        );

        const metadata =
            payload.metadata === undefined
                ? {}
                : this._cloneObject(
                    payload.metadata,
                    "Proposal metadata"
                );

        const now = Date.now();

        const proposal = {

            id: crypto.randomUUID(),

            type: payload.type.trim(),

            action: payload.action.trim(),

            amount,

            target:
                payload.target === undefined
                    ? null
                    : payload.target,

            approvals: [],

            rejections: [],

            /*
            Freeze the signer set and threshold at creation.
            Later signer changes do not alter existing proposals.
            */

            signers: Array.from(this.signers),

            threshold: this.threshold,

            executed: false,

            status: "PENDING",

            metadata,

            createdAt: now,

            updatedAt: now,

            executedAt: null

        };

        this.proposals.set(
            proposal.id,
            proposal
        );

        this.updatedAt = now;

        this._emitSafe(
            "multisig.proposal.created",
            {
                proposalId: proposal.id,
                type: proposal.type,
                action: proposal.action,
                amount: proposal.amount
            }
        );

        return this._snapshot(proposal);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(proposalId) {

        const id = this._validateProposalId(proposalId);

        const proposal = this.proposals.get(id);

        return proposal
            ? this._snapshot(proposal)
            : null;

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    approve(proposalId, signer) {

        const id = this._validateProposalId(proposalId);

        const address = this._validateSigner(signer);

        const proposal = this._getProposal(id);

        this._assertPending(proposal);

        if (!proposal.signers.includes(address)) {

            throw new Error(
                "Unauthorized signer for this proposal"
            );

        }

        if (proposal.rejections.includes(address)) {

            throw new Error(
                "Signer has already rejected this proposal"
            );

        }

        if (proposal.approvals.includes(address)) {

            throw new Error(
                "Signer has already approved this proposal"
            );

        }

        proposal.approvals.push(address);

        this._touch(proposal);

        if (
            proposal.approvals.length >= proposal.threshold
        ) {

            proposal.status = "APPROVED";

        }

        this._emitSafe(
            "multisig.approved",
            {
                proposalId: id,
                signer: address,
                approvals: proposal.approvals.length,
                threshold: proposal.threshold,
                status: proposal.status
            }
        );

        return this._snapshot(proposal);

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    reject(proposalId, signer) {

        const id = this._validateProposalId(proposalId);

        const address = this._validateSigner(signer);

        const proposal = this._getProposal(id);

        this._assertPending(proposal);

        if (!proposal.signers.includes(address)) {

            throw new Error(
                "Unauthorized signer for this proposal"
            );

        }

        if (proposal.approvals.includes(address)) {

            throw new Error(
                "Signer has already approved this proposal"
            );

        }

        if (proposal.rejections.includes(address)) {

            throw new Error(
                "Signer has already rejected this proposal"
            );

        }

        proposal.rejections.push(address);

        /*
        A rejection immediately blocks this proposal.
        A new proposal must be created for reconsideration.
        */

        proposal.status = "REJECTED";

        this._touch(proposal);

        this._emitSafe(
            "multisig.rejected",
            {
                proposalId: id,
                signer: address,
                rejections: proposal.rejections.length,
                status: proposal.status
            }
        );

        return this._snapshot(proposal);

    }

    /*
    ==========================================
    THRESHOLD
    ==========================================
    */

    thresholdReached(proposalId) {

        const proposal = this.proposals.get(
            this._validateProposalId(proposalId)
        );

        if (!proposal) {
            return false;
        }

        return (
            proposal.approvals.length >= proposal.threshold &&
            proposal.status === "APPROVED"
        );

    }

    /*
    ==========================================
    READY
    ==========================================
    */

    ready(proposalId) {

        return this.thresholdReached(proposalId);

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    execute(proposalId) {

        const id = this._validateProposalId(proposalId);

        const proposal = this._getProposal(id);

        if (proposal.executed) {

            throw new Error(
                "Proposal already executed"
            );

        }

        if (proposal.status !== "APPROVED") {

            throw new Error(
                "Proposal is not approved"
            );

        }

        if (!this.thresholdReached(id)) {

            throw new Error(
                "Threshold not reached"
            );

        }

        proposal.executed = true;

        proposal.status = "EXECUTED";

        proposal.executedAt = Date.now();

        this._touch(proposal);

        this._emitSafe(
            "multisig.executed",
            {
                proposalId: id,
                type: proposal.type,
                action: proposal.action,
                amount: proposal.amount
            }
        );

        return this._snapshot(proposal);

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    cancel(proposalId) {

        const id = this._validateProposalId(proposalId);

        const proposal = this.proposals.get(id);

        if (!proposal) {
            return false;
        }

        if (
            proposal.status === "EXECUTED" ||
            proposal.executed
        ) {

            throw new Error(
                "Executed proposal cannot be cancelled"
            );

        }

        if (
            proposal.status === "CANCELLED" ||
            proposal.status === "REJECTED"
        ) {

            return false;

        }

        proposal.status = "CANCELLED";

        this._touch(proposal);

        this._emitSafe(
            "multisig.cancelled",
            {
                proposalId: id
            }
        );

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(
            this.proposals.values(),
            proposal => this._snapshot(proposal)
        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {

        return this.list().filter(
            proposal => proposal.status === "PENDING"
        );

    }

    /*
    ==========================================
    EXECUTED
    ==========================================
    */

    executed() {

        return this.list().filter(
            proposal => proposal.status === "EXECUTED"
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        let pending = 0;

        let approved = 0;

        let rejected = 0;

        let cancelled = 0;

        let executed = 0;

        for (const proposal of this.proposals.values()) {

            switch (proposal.status) {

                case "PENDING":
                    pending++;
                    break;

                case "APPROVED":
                    approved++;
                    break;

                case "REJECTED":
                    rejected++;
                    break;

                case "CANCELLED":
                    cancelled++;
                    break;

                case "EXECUTED":
                    executed++;
                    break;

            }

        }

        return {

            signers: this.signers.size,

            threshold: this.threshold,

            proposals: this.proposals.size,

            pending,

            approved,

            rejected,

            cancelled,

            executed,

            storageMode: this.storageMode,

            updatedAt: this.updatedAt

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            version: this.version,

            signers: this.signers.size,

            threshold: this.threshold,

            proposals: this.proposals.size,

            storageMode: this.storageMode,

            durable: false,

            timestamp: Date.now()

        };

    }

}

module.exports = MultisigEngine;
