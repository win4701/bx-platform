"use strict";

/*
==================================================
BXS NETWORK
GOVERNANCE ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXGovernance extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.validators = dependencies.validators;

        this.defaultQuorum = 0.67;
        this.defaultThreshold = 0.51;

    }

    /*
    ==========================================
    CREATE PROPOSAL
    ==========================================
    */

    async createProposal(payload) {

        const proposal = {

            id: crypto.randomUUID(),

            title: payload.title,

            description:
                payload.description,

            category:
                payload.category,

            proposer:
                payload.proposer,

            status:
                "DRAFT",

            quorum:
                payload.quorum ||
                this.defaultQuorum,

            threshold:
                payload.threshold ||
                this.defaultThreshold,

            startTime:
                payload.startTime ||

                Date.now(),

            endTime:
                payload.endTime,

            votesFor: 0,
            votesAgainst: 0,
            votesAbstain: 0,

            createdAt:
                Date.now()

        };

        await this.db.proposals
            .insert(proposal);

        await this.auditLog(
            "GOVERNANCE_PROPOSAL_CREATED",
            proposal
        );

        return proposal;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async getProposal(id) {

        return this.db.proposals
            .findOne({ id });

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async proposals() {

        return this.db.proposals
            .findMany();

    }

    /*
    ==========================================
    OPEN VOTING
    ==========================================
    */

    async activateProposal(id) {

        await this.db.proposals
            .update(

                { id },

                {
                    status:
                        "ACTIVE"
                }

            );

        await this.auditLog(
            "GOVERNANCE_PROPOSAL_ACTIVE",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(payload) {

        const proposal =
            await this.getProposal(
                payload.proposalId
            );

        if (!proposal) {

            throw new Error(
                "Proposal not found"
            );

        }

        if (
            proposal.status !==
            "ACTIVE"
        ) {

            throw new Error(
                "Voting closed"
            );

        }

        const vote = {

            id: crypto.randomUUID(),

            proposalId:
                payload.proposalId,

            validatorId:
                payload.validatorId,

            choice:
                payload.choice,

            weight:
                payload.weight || 1,

            timestamp:
                Date.now()

        };

        await this.db.votes
            .insert(vote);

        switch (
            payload.choice
        ) {

            case "FOR":

                proposal.votesFor +=
                    vote.weight;

                break;

            case "AGAINST":

                proposal.votesAgainst +=
                    vote.weight;

                break;

            default:

                proposal.votesAbstain +=
                    vote.weight;

        }

        await this.db.proposals
            .update(

                {
                    id:
                        proposal.id
                },

                {

                    votesFor:
                        proposal.votesFor,

                    votesAgainst:
                        proposal.votesAgainst,

                    votesAbstain:
                        proposal.votesAbstain

                }

            );

        await this.auditLog(
            "GOVERNANCE_VOTE_CAST",
            vote
        );

        return vote;

    }

    /*
    ==========================================
    QUORUM
    ==========================================
    */

    async quorumReached(id) {

        const proposal =
            await this.getProposal(id);

        const stats =
            await this.validators
                .statistics();

        const totalVotingPower =
            stats.activeValidators;

        const participated =

            proposal.votesFor +

            proposal.votesAgainst +

            proposal.votesAbstain;

        return (

            participated /
            totalVotingPower

        ) >= proposal.quorum;

    }

    /*
    ==========================================
    RESULTS
    ==========================================
    */

    async results(id) {

        const proposal =
            await this.getProposal(id);

        const total =

            proposal.votesFor +

            proposal.votesAgainst;

        const passed =

            total > 0 &&

            (
                proposal.votesFor /
                total
            ) >= proposal.threshold;

        return {

            proposalId:
                id,

            passed,

            votesFor:
                proposal.votesFor,

            votesAgainst:
                proposal.votesAgainst,

            votesAbstain:
                proposal.votesAbstain

        };

    }

    /*
    ==========================================
    EXECUTION
    ==========================================
    */

    async executeProposal(id) {

        const proposal =
            await this.getProposal(id);

        const quorum =
            await this.quorumReached(
                id
            );

        if (!quorum) {

            throw new Error(
                "Quorum not reached"
            );

        }

        const result =
            await this.results(id);

        if (!result.passed) {

            throw new Error(
                "Proposal rejected"
            );

        }

        await this.db.proposals
            .update(

                { id },

                {
                    status:
                        "EXECUTED",

                    executedAt:
                        Date.now()
                }

            );

        await this.auditLog(
            "GOVERNANCE_PROPOSAL_EXECUTED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancelProposal(id) {

        await this.db.proposals
            .update(

                { id },

                {
                    status:
                        "CANCELLED"
                }

            );

        await this.auditLog(
            "GOVERNANCE_PROPOSAL_CANCELLED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    PARAMETERS
    ==========================================
    */

    async updateParameter(
        key,
        value
    ) {

        await this.db.parameters
            .upsert({

                key,
                value,

                updatedAt:
                    Date.now()

            });

        await this.auditLog(
            "GOVERNANCE_PARAMETER_UPDATED",
            {
                key,
                value
            }
        );

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const proposals =
            await this.proposals();

        return {

            totalProposals:
                proposals.length,

            activeProposals:

                proposals.filter(

                    p =>
                        p.status ===
                        "ACTIVE"

                ).length,

            executedProposals:

                proposals.filter(

                    p =>
                        p.status ===
                        "EXECUTED"

                ).length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const stats =
            await this.statistics();

        return {

            online: true,

            activeProposals:
                stats.activeProposals,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "GOVERNANCE",

            action,

            severity:
                "HIGH",

            metadata

        });

    }

}

module.exports =
    BXGovernance;
