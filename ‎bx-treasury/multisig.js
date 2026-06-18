"use strict";

/*
====================================================
BXS NETWORK
MULTISIG ENGINE
Version: 2.0.0
====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class MultisigEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.proposals =
            new Map();

        this.signers =
            new Set(
                options.signers || []
            );

        this.threshold =

            options.threshold ||

            5;

        this.config =
            options.config;

    }

    /*
    ==========================================
    SIGNERS
    ==========================================
    */

    addSigner(
        address
    ) {

        this.signers.add(
            address
        );

        return true;
    }

    removeSigner(
        address
    ) {

        return this.signers.delete(
            address
        );

    }

    listSigners() {

        return Array.from(
            this.signers
        );

    }

    isSigner(
        address
    ) {

        return this.signers.has(
            address
        );

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    createProposal(
        payload
    ) {

        const proposal = {

            id:
                crypto.randomUUID(),

            type:
                payload.type,

            action:
                payload.action,

            amount:
                payload.amount ||

                "0",

            target:
                payload.target ||

                null,

            approvals:
                [],

            rejections:
                [],

            executed:
                false,

            status:
                "PENDING",

            metadata:
                payload.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.proposals.set(

            proposal.id,

            proposal

        );

        this.emit(
            "multisig.proposal.created",
            proposal
        );

        return proposal;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        proposalId
    ) {

        return this.proposals.get(
            proposalId
        ) || null;

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    approve(
        proposalId,
        signer
    ) {

        if (
            !this.isSigner(
                signer
            )
        ) {

            throw new Error(
                "Unauthorized signer"
            );

        }

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            throw new Error(
                "Proposal not found"
            );

        }

        if (

            proposal.executed

        ) {

            throw new Error(
                "Proposal executed"
            );

        }

        if (

            proposal.approvals.includes(
                signer
            )

        ) {

            return proposal;

        }

        proposal.approvals.push(
            signer
        );

        proposal.updatedAt =
            Date.now();

        this.emit(
            "multisig.approved",
            {
                proposalId,
                signer
            }
        );

        return proposal;

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    reject(
        proposalId,
        signer
    ) {

        if (
            !this.isSigner(
                signer
            )
        ) {

            throw new Error(
                "Unauthorized signer"
            );

        }

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            throw new Error(
                "Proposal not found"
            );

        }

        if (

            !proposal.rejections.includes(
                signer
            )

        ) {

            proposal.rejections.push(
                signer
            );

        }

        proposal.updatedAt =
            Date.now();

        return proposal;

    }

    /*
    ==========================================
    THRESHOLD
    ==========================================
    */

    thresholdReached(
        proposalId
    ) {

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            return false;

        }

        return (

            proposal.approvals.length >=

            this.threshold

        );

    }

    /*
    ==========================================
    READY
    ==========================================
    */

    ready(
        proposalId
    ) {

        return this.thresholdReached(
            proposalId
        );

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    execute(
        proposalId
    ) {

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            throw new Error(
                "Proposal not found"
            );

        }

        if (

            !this.thresholdReached(
                proposalId
            )

        ) {

            throw new Error(
                "Threshold not reached"
            );

        }

        proposal.executed =
            true;

        proposal.status =
            "EXECUTED";

        proposal.executedAt =
            Date.now();

        proposal.updatedAt =
            Date.now();

        this.emit(
            "multisig.executed",
            proposal
        );

        return proposal;

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    cancel(
        proposalId
    ) {

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            return false;

        }

        proposal.status =
            "CANCELLED";

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.proposals.values()

        );

    }

    pending() {

        return this.list().filter(

            proposal =>

                proposal.status ===
                "PENDING"

        );

    }

    executed() {

        return this.list().filter(

            proposal =>

                proposal.executed

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            signers:
                this.signers.size,

            threshold:
                this.threshold,

            proposals:
                this.proposals.size,

            pending:
                this.pending().length,

            executed:
                this.executed().length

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

            signers:
                this.signers.size,

            threshold:
                this.threshold,

            proposals:
                this.proposals.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    MultisigEngine;
