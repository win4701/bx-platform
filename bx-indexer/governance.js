"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE INDEX ENGINE
Version: 3.0.0
====================================================
*/

class GovernanceIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.proposals =
            new Map();

        this.votes =
            new Map();

        this.byStatus =
            new Map();

        this.byCreator =
            new Map();

        this.metrics = {

            proposals: 0,

            active: 0,

            approved: 0,

            rejected: 0,

            executed: 0,

            cancelled: 0,

            totalVotes: 0

        };

    }

    /*
    ==========================================
    INDEX PROPOSAL
    ==========================================
    */

    async index(
        proposal
    ) {

        if (!proposal?.id) {

            return false;

        }

        const record = {

            id:
                proposal.id,

            title:
                proposal.title,

            description:
                proposal.description,

            type:
                proposal.type ||

                "GENERAL",

            creator:
                proposal.creator,

            status:

                proposal.status ||

                "ACTIVE",

            startHeight:

                proposal.startHeight || 0,

            endHeight:

                proposal.endHeight || 0,

            executionHeight:

                proposal.executionHeight ||

                null,

            yes:
                BigInt(
                    proposal.yes || 0
                ),

            no:
                BigInt(
                    proposal.no || 0
                ),

            abstain:
                BigInt(
                    proposal.abstain || 0
                ),

            quorum:
                proposal.quorum || 0,

            threshold:

                proposal.threshold || 0,

            createdAt:

                proposal.createdAt ||

                Date.now(),

            updatedAt:
                Date.now()

        };

        this.proposals.set(
            record.id,
            record
        );

        await this.indexStatus(
            record
        );

        await this.indexCreator(
            record
        );

        await this.persist(
            record
        );

        this.metrics.proposals++;

        return record;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async indexStatus(
        proposal
    ) {

        if (

            !this.byStatus.has(
                proposal.status
            )

        ) {

            this.byStatus.set(

                proposal.status,

                []

            );

        }

        this.byStatus
            .get(
                proposal.status
            )
            .push(
                proposal.id
            );

    }

    /*
    ==========================================
    CREATOR
    ==========================================
    */

    async indexCreator(
        proposal
    ) {

        if (

            !proposal.creator

        ) {

            return;
        }

        if (

            !this.byCreator.has(
                proposal.creator
            )

        ) {

            this.byCreator.set(

                proposal.creator,

                []

            );

        }

        this.byCreator
            .get(
                proposal.creator
            )
            .push(
                proposal.id
            );

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(
        proposalId,
        vote
    ) {

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            return false;

        }

        const key =

            `${proposalId}:${vote.voter}`;

        this.votes.set(

            key,

            {

                proposalId,

                voter:
                    vote.voter,

                option:
                    vote.option,

                votingPower:

                    BigInt(
                        vote.votingPower || 0
                    ),

                timestamp:
                    Date.now()

            }

        );

        switch (

            vote.option

        ) {

            case "YES":

                proposal.yes +=

                    BigInt(
                        vote.votingPower
                    );

                break;

            case "NO":

                proposal.no +=

                    BigInt(
                        vote.votingPower
                    );

                break;

            case "ABSTAIN":

                proposal.abstain +=

                    BigInt(
                        vote.votingPower
                    );

                break;

        }

        proposal.updatedAt =
            Date.now();

        this.metrics.totalVotes++;

        return true;

    }

    /*
    ==========================================
    STATUS UPDATE
    ==========================================
    */

    updateStatus(
        proposalId,
        status
    ) {

        const proposal =

            this.get(
                proposalId
            );

        if (!proposal) {

            return false;

        }

        proposal.status =
            status;

        proposal.updatedAt =
            Date.now();

        switch (status) {

            case "ACTIVE":

                this.metrics.active++;

                break;

            case "APPROVED":

                this.metrics.approved++;

                break;

            case "REJECTED":

                this.metrics.rejected++;

                break;

            case "EXECUTED":

                this.metrics.executed++;

                break;

            case "CANCELLED":

                this.metrics.cancelled++;

                break;

        }

        return true;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(
        proposalId
    ) {

        return this.proposals.get(
            proposalId
        ) || null;

    }

    list() {

        return Array.from(

            this.proposals.values()

        );

    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    byProposalStatus(
        status
    ) {

        return this.list()

            .filter(

                proposal =>

                    proposal.status ===
                    status

            );

    }

    creatorProposals(
        creator
    ) {

        return this.list()

            .filter(

                proposal =>

                    proposal.creator ===
                    creator

            );

    }

    votesForProposal(
        proposalId
    ) {

        return Array.from(

            this.votes.values()

        )

        .filter(

            vote =>

                vote.proposalId ===
                proposalId

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        keyword =
            keyword.toLowerCase();

        return this.list()

            .filter(

                proposal =>

                    proposal.title

                        ?.toLowerCase()

                        .includes(keyword)

                    ||

                    proposal.description

                        ?.toLowerCase()

                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        proposal
    ) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `proposal:${proposal.id}`,

            proposal

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;
        }

        await this.cache.set(

            "governance.active",

            this.byProposalStatus(
                "ACTIVE"
            )

        );

        await this.cache.set(

            "governance.statistics",

            this.statistics()

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        proposalId
    ) {

        return this.proposals.delete(
            proposalId
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            proposals:
                this.proposals.size,

            active:

                this.byProposalStatus(
                    "ACTIVE"
                ).length,

            approved:

                this.byProposalStatus(
                    "APPROVED"
                ).length,

            rejected:

                this.byProposalStatus(
                    "REJECTED"
                ).length,

            executed:

                this.byProposalStatus(
                    "EXECUTED"
                ).length,

            cancelled:

                this.byProposalStatus(
                    "CANCELLED"
                ).length,

            votes:
                this.votes.size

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

            proposals:
                this.proposals.size,

            votes:
                this.votes.size,

            active:

                this.byProposalStatus(
                    "ACTIVE"
                ).length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = GovernanceIndex;
