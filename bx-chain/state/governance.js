"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STATE ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class GovernanceState {

    constructor() {

        this.proposals =
            new Map();

    }

    /*
    ==========================================
    CREATE PROPOSAL
    ==========================================
    */

    createProposal(
        proposal = {}
    ) {

        const id =
            proposal.id ||
            crypto.randomUUID();

        if (
            this.proposals.has(id)
        ) {

            throw new Error(
                "Proposal already exists"
            );

        }

        const record = {

            id,

            title:
                proposal.title || "",

            description:
                proposal.description || "",

            proposer:
                proposal.proposer || "",

            type:
                proposal.type || "GENERAL",

            status:
                "PENDING",

            quorum:
                proposal.quorum || 0,

            yesVotes: "0",

            noVotes: "0",

            abstainVotes: "0",

            totalVotes: "0",

            executed: false,

            executionHeight:
                null,

            metadata:
                proposal.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.proposals.set(
            id,
            record
        );

        return record;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        proposalId
    ) {

        return this.proposals.has(
            proposalId
        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        proposalId
    ) {

        return (

            this.proposals.get(
                proposalId
            ) ||

            null

        );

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

    /*
    ==========================================
    OPEN PROPOSALS
    ==========================================
    */

    open() {

        return this.list().filter(

            proposal =>

                proposal.status ===
                "ACTIVE"

        );

    }

    /*
    ==========================================
    ACTIVATE
    ==========================================
    */

    activate(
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
            "ACTIVE";

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    CAST VOTE
    ==========================================
    */

    vote(
        proposalId,
        option,
        votingPower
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

        const power =
            BigInt(
                votingPower
            );

        switch (
            option
        ) {

            case "YES":

                proposal.yesVotes = (

                    BigInt(
                        proposal.yesVotes
                    ) +

                    power

                ).toString();

                break;

            case "NO":

                proposal.noVotes = (

                    BigInt(
                        proposal.noVotes
                    ) +

                    power

                ).toString();

                break;

            case "ABSTAIN":

                proposal.abstainVotes = (

                    BigInt(
                        proposal.abstainVotes
                    ) +

                    power

                ).toString();

                break;

            default:

                throw new Error(
                    "Invalid vote option"
                );

        }

        proposal.totalVotes = (

            BigInt(
                proposal.totalVotes
            ) +

            power

        ).toString();

        proposal.updatedAt =
            Date.now();

        return proposal;

    }

    /*
    ==========================================
    RESULT
    ==========================================
    */

    result(
        proposalId
    ) {

        const proposal =
            this.get(
                proposalId
            );

        if (!proposal) {

            return null;

        }

        return {

            yes:
                proposal.yesVotes,

            no:
                proposal.noVotes,

            abstain:
                proposal.abstainVotes,

            total:
                proposal.totalVotes

        };

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    approve(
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
            "APPROVED";

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    reject(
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
            "REJECTED";

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    execute(
        proposalId,
        blockHeight
    ) {

        const proposal =
            this.get(
                proposalId
            );

        if (!proposal) {

            return false;

        }

        proposal.executed =
            true;

        proposal.status =
            "EXECUTED";

        proposal.executionHeight =
            blockHeight;

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    CLOSE
    ==========================================
    */

    close(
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
            "CLOSED";

        proposal.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return Array.from(
            this.proposals.entries()
        );

    }

    restore(
        snapshot
    ) {

        this.proposals =
            new Map(
                snapshot
            );

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        const proposals =
            this.list();

        return {

            total:
                proposals.length,

            active:

                proposals.filter(
                    p =>
                        p.status ===
                        "ACTIVE"
                ).length,

            approved:

                proposals.filter(
                    p =>
                        p.status ===
                        "APPROVED"
                ).length,

            executed:

                proposals.filter(
                    p =>
                        p.executed
                ).length

        };

    }

}

module.exports = GovernanceState;
