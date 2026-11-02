
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE INDEX ENGINE
Version: 4.2.0
====================================================
*/

class GovernanceIndexError extends Error {
    constructor(message, code = "GOVERNANCE_INDEX_ERROR") {
        super(message);
        this.name = "GovernanceIndexError";
        this.code = code;
    }
}

class GovernanceIndex {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.proposals = new Map();
        this.votes = new Map();

        this.byStatus = new Map();
        this.byCreator = new Map();

        this.pending = new Map();
        this.destroyed = false;

        this.metrics = {
            proposals: 0,
            active: 0,
            approved: 0,
            rejected: 0,
            executed: 0,
            cancelled: 0,
            totalVotes: 0,
            errors: 0,
            indexed: 0,
            updated: 0,
            removed: 0
        };

        this.validStatuses = new Set([
            "ACTIVE",
            "APPROVED",
            "REJECTED",
            "EXECUTED",
            "CANCELLED"
        ]);

        this.validVoteOptions = new Set([
            "YES",
            "NO",
            "ABSTAIN"
        ]);
    }

    /*
    ==========================================
    CORE
    ==========================================
    */

    assertActive() {
        if (this.destroyed) {
            throw new GovernanceIndexError(
                "GovernanceIndex has been destroyed",
                "INDEXER_DESTROYED"
            );
        }
    }

    clone(value) {
        if (value === null || value === undefined) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        if (typeof value === "bigint") {
            return BigInt(value.toString());
        }

        if (Array.isArray(value)) {
            return value.map(item => this.clone(item));
        }

        if (value instanceof Date) {
            return new Date(value.getTime());
        }

        if (value instanceof Map) {
            return new Map(
                Array.from(value.entries()).map(
                    ([key, item]) => [
                        this.clone(key),
                        this.clone(item)
                    ]
                )
            );
        }

        if (value instanceof Set) {
            return new Set(
                Array.from(value).map(
                    item => this.clone(item)
                )
            );
        }

        if (typeof value === "object") {
            const result = {};

            for (const key of Object.keys(value)) {
                result[key] = this.clone(value[key]);
            }

            return result;
        }

        return value;
    }

    validateId(value, field = "id") {
        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new GovernanceIndexError(
                `Invalid ${field}`,
                "INVALID_IDENTIFIER"
            );
        }

        return value;
    }

    validateText(value, field, optional = true) {
        if (value === undefined || value === null) {
            if (optional) return null;

            throw new GovernanceIndexError(
                `Missing ${field}`,
                "MISSING_FIELD"
            );
        }

        if (typeof value !== "string" || !value.trim()) {
            throw new GovernanceIndexError(
                `Invalid ${field}`,
                "INVALID_FIELD"
            );
        }

        return value;
    }

    toBigInt(value, field = "value") {
        try {
            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error("Unsafe integer");
            }

            if (
                typeof value === "string" &&
                !/^\d+$/.test(value)
            ) {
                throw new Error("Invalid integer");
            }

            const result = BigInt(value ?? 0);

            if (result < 0n) {
                throw new Error("Negative value");
            }

            return result;
        } catch {
            throw new GovernanceIndexError(
                `Invalid ${field}`,
                "INVALID_BIGINT"
            );
        }
    }

    validateNumber(value, field, fallback = 0) {
        const number = Number(value ?? fallback);

        if (!Number.isFinite(number) || number < 0) {
            throw new GovernanceIndexError(
                `Invalid ${field}`,
                "INVALID_NUMBER"
            );
        }

        return number;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    validateStatus(status) {
        if (
            typeof status !== "string" ||
            !this.validStatuses.has(status)
        ) {
            throw new GovernanceIndexError(
                "Invalid proposal status",
                "INVALID_PROPOSAL_STATUS"
            );
        }

        return status;
    }

    /*
    ==========================================
    NORMALIZE PROPOSAL
    ==========================================
    */

    normalizeProposal(proposal) {
        this.assertActive();

        if (
            !proposal ||
            typeof proposal !== "object" ||
            Array.isArray(proposal)
        ) {
            throw new GovernanceIndexError(
                "Proposal must be an object",
                "INVALID_PROPOSAL"
            );
        }

        const now = Date.now();

        return {
            id: this.validateId(proposal.id),

            title: this.validateText(
                proposal.title,
                "title"
            ),

            description: this.validateText(
                proposal.description,
                "description"
            ),

            type: this.validateText(
                proposal.type,
                "type"
            ) || "GENERAL",

            creator: this.validateText(
                proposal.creator,
                "creator"
            ),

            status: this.validateStatus(
                proposal.status || "ACTIVE"
            ),

            startHeight: this.validateNumber(
                proposal.startHeight,
                "startHeight"
            ),

            endHeight: this.validateNumber(
                proposal.endHeight,
                "endHeight"
            ),

            executionHeight:
                proposal.executionHeight === null ||
                proposal.executionHeight === undefined
                    ? null
                    : this.validateNumber(
                        proposal.executionHeight,
                        "executionHeight"
                    ),

            yes: this.toBigInt(
                proposal.yes ?? 0,
                "yes votes"
            ),

            no: this.toBigInt(
                proposal.no ?? 0,
                "no votes"
            ),

            abstain: this.toBigInt(
                proposal.abstain ?? 0,
                "abstain votes"
            ),

            quorum: this.validateNumber(
                proposal.quorum,
                "quorum"
            ),

            threshold: this.validateNumber(
                proposal.threshold,
                "threshold"
            ),

            createdAt: this.validateNumber(
                proposal.createdAt,
                "createdAt",
                now
            ),

            updatedAt: now
        };
    }

    /*
    ==========================================
    SERIALIZATION
    ==========================================
    */

    serializeProposal(proposal) {
        return {
            ...this.clone(proposal),
            yes: proposal.yes.toString(),
            no: proposal.no.toString(),
            abstain: proposal.abstain.toString()
        };
    }

    serializeVote(vote) {
        return {
            ...this.clone(vote),
            votingPower: vote.votingPower.toString()
        };
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(proposal) {
        this.assertActive();

        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.set !== "function") {
            throw new GovernanceIndexError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `proposal:${proposal.id}`,
            this.serializeProposal(proposal)
        );

        return true;
    }

    async persistVote(vote) {
        this.assertActive();

        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.set !== "function") {
            throw new GovernanceIndexError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `vote:${vote.proposalId}:${vote.voter}`,
            this.serializeVote(vote)
        );

        return true;
    }

    /*
    ==========================================
    OPERATION LOCK
    ==========================================
    */

    async runExclusive(key, operation) {
        this.assertActive();

        if (this.pending.has(key)) {
            throw new GovernanceIndexError(
                "Operation already pending",
                "OPERATION_PENDING"
            );
        }

        const task = Promise.resolve().then(operation);

        this.pending.set(key, task);

        try {
            return await task;
        } finally {
            if (this.pending.get(key) === task) {
                this.pending.delete(key);
            }
        }
    }

    /*
    ==========================================
    STATUS INDEX
    ==========================================
    */

    addStatusIndex(proposal) {
        if (!this.byStatus.has(proposal.status)) {
            this.byStatus.set(
                proposal.status,
                new Set()
            );
        }

        this.byStatus
            .get(proposal.status)
            .add(proposal.id);
    }

    removeStatusIndex(proposal) {
        const ids = this.byStatus.get(proposal.status);

        if (!ids) return;

        ids.delete(proposal.id);

        if (ids.size === 0) {
            this.byStatus.delete(proposal.status);
        }
    }

    /*
    ==========================================
    CREATOR INDEX
    ==========================================
    */

    addCreatorIndex(proposal) {
        if (!proposal.creator) return;

        if (!this.byCreator.has(proposal.creator)) {
            this.byCreator.set(
                proposal.creator,
                new Set()
            );
        }

        this.byCreator
            .get(proposal.creator)
            .add(proposal.id);
    }

    removeCreatorIndex(proposal) {
        if (!proposal.creator) return;

        const ids = this.byCreator.get(proposal.creator);

        if (!ids) return;

        ids.delete(proposal.id);

        if (ids.size === 0) {
            this.byCreator.delete(proposal.creator);
        }
    }

    /*
    ==========================================
    INDEX PROPOSAL
    ==========================================
    */

    async index(proposal) {
        this.assertActive();

        const record = this.normalizeProposal(proposal);
        const key = `proposal:${record.id}`;

        return this.runExclusive(key, async () => {
            const existing = this.proposals.get(record.id);

            await this.persist(record);

            this.assertActive();

            if (existing) {
                this.removeStatusIndex(existing);
                this.removeCreatorIndex(existing);
            }

            this.proposals.set(
                record.id,
                record
            );

            this.addStatusIndex(record);
            this.addCreatorIndex(record);

            if (existing) {
                this.metrics.updated++;
            } else {
                this.metrics.indexed++;
            }

            this.recalculateMetrics();

            return this.clone(record);
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    INDEX STATUS
    ==========================================
    */

    async indexStatus(proposal) {
        this.assertActive();

        if (!proposal?.id) {
            return false;
        }

        const current = this.proposals.get(proposal.id);

        if (!current) {
            throw new GovernanceIndexError(
                "Proposal is not indexed",
                "PROPOSAL_NOT_FOUND"
            );
        }

        this.removeStatusIndex(current);

        const updated = {
            ...current,
            status: this.validateStatus(proposal.status)
        };

        this.proposals.set(updated.id, updated);
        this.addStatusIndex(updated);

        this.recalculateMetrics();

        return true;
    }

    /*
    ==========================================
    INDEX CREATOR
    ==========================================
    */

    async indexCreator(proposal) {
        this.assertActive();

        if (!proposal?.id) {
            return false;
        }

        const current = this.proposals.get(proposal.id);

        if (!current) {
            throw new GovernanceIndexError(
                "Proposal is not indexed",
                "PROPOSAL_NOT_FOUND"
            );
        }

        this.removeCreatorIndex(current);

        const updated = {
            ...current,
            creator: this.validateText(
                proposal.creator,
                "creator"
            )
        };

        this.proposals.set(updated.id, updated);
        this.addCreatorIndex(updated);

        return true;
    }

    /*
    ==========================================
    VOTE NORMALIZATION
    ==========================================
    */

    normalizeVote(proposalId, vote) {
        if (
            !vote ||
            typeof vote !== "object" ||
            Array.isArray(vote)
        ) {
            throw new GovernanceIndexError(
                "Vote must be an object",
                "INVALID_VOTE"
            );
        }

        const voter = this.validateId(
            vote.voter,
            "voter"
        );

        if (!this.validVoteOptions.has(vote.option)) {
            throw new GovernanceIndexError(
                "Invalid vote option",
                "INVALID_VOTE_OPTION"
            );
        }

        return {
            proposalId,
            voter,
            option: vote.option,
            votingPower: this.toBigInt(
                vote.votingPower,
                "voting power"
            ),
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    ADJUST VOTE TOTALS
    ==========================================
    */

    adjustVoteTotal(proposal, option, power, direction) {
        const amount = BigInt(power) * BigInt(direction);

        switch (option) {
            case "YES":
                proposal.yes += amount;
                break;

            case "NO":
                proposal.no += amount;
                break;

            case "ABSTAIN":
                proposal.abstain += amount;
                break;

            default:
                throw new GovernanceIndexError(
                    "Invalid vote option",
                    "INVALID_VOTE_OPTION"
                );
        }

        if (
            proposal.yes < 0n ||
            proposal.no < 0n ||
            proposal.abstain < 0n
        ) {
            throw new GovernanceIndexError(
                "Vote totals cannot be negative",
                "INVALID_VOTE_TOTAL"
            );
        }
    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(proposalId, vote) {
        this.assertActive();

        this.validateId(proposalId, "proposalId");

        const key = `proposal:${proposalId}`;

        return this.runExclusive(key, async () => {
            const current = this.proposals.get(proposalId);

            if (!current) {
                return false;
            }

            if (current.status !== "ACTIVE") {
                throw new GovernanceIndexError(
                    "Proposal is not active",
                    "PROPOSAL_NOT_ACTIVE"
                );
            }

            const record = this.normalizeVote(
                proposalId,
                vote
            );

            const voteKey = `${proposalId}:${record.voter}`;
            const previous = this.votes.get(voteKey);

            const updatedProposal = this.clone(current);

            /*
             * Replace the previous vote instead of
             * counting the same voter twice.
             */
            if (previous) {
                this.adjustVoteTotal(
                    updatedProposal,
                    previous.option,
                    previous.votingPower,
                    -1
                );
            }

            this.adjustVoteTotal(
                updatedProposal,
                record.option,
                record.votingPower,
                1
            );

            updatedProposal.updatedAt = Date.now();

            /*
             * Persist the proposal and vote before
             * committing the in-memory records.
             */
            await this.persist(updatedProposal);
            await this.persistVote(record);

            this.assertActive();

            this.proposals.set(
                proposalId,
                updatedProposal
            );

            this.votes.set(
                voteKey,
                record
            );

            if (!previous) {
                this.metrics.totalVotes++;
            }

            return true;
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    STATUS UPDATE
    ==========================================
    */

    updateStatus(proposalId, status) {
        this.assertActive();

        this.validateId(proposalId, "proposalId");

        const nextStatus = this.validateStatus(status);
        const current = this.proposals.get(proposalId);

        if (!current) {
            return false;
        }

        if (current.status === nextStatus) {
            return true;
        }

        this.removeStatusIndex(current);

        const updated = {
            ...current,
            status: nextStatus,
            updatedAt: Date.now()
        };

        this.proposals.set(
            proposalId,
            updated
        );

        this.addStatusIndex(updated);

        this.recalculateMetrics();

        return true;
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(proposalId) {
        this.assertActive();

        const proposal = this.proposals.get(proposalId);

        return proposal
            ? this.clone(proposal)
            : null;
    }

    list() {
        this.assertActive();

        return Array.from(
            this.proposals.values()
        ).map(proposal => this.clone(proposal));
    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    byProposalStatus(status) {
        this.assertActive();

        this.validateStatus(status);

        const ids = this.byStatus.get(status);

        if (!ids) return [];

        return Array.from(ids)
            .map(id => this.proposals.get(id))
            .filter(Boolean)
            .map(proposal => this.clone(proposal));
    }

    creatorProposals(creator) {
        this.assertActive();

        if (typeof creator !== "string") {
            throw new GovernanceIndexError(
                "Invalid creator",
                "INVALID_CREATOR"
            );
        }

        const ids = this.byCreator.get(creator);

        if (!ids) return [];

        return Array.from(ids)
            .map(id => this.proposals.get(id))
            .filter(Boolean)
            .map(proposal => this.clone(proposal));
    }

    votesForProposal(proposalId) {
        this.assertActive();

        return Array.from(this.votes.values())
            .filter(vote => vote.proposalId === proposalId)
            .map(vote => this.clone(vote));
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        this.assertActive();

        if (typeof keyword !== "string") {
            throw new GovernanceIndexError(
                "Search keyword must be a string",
                "INVALID_SEARCH"
            );
        }

        const query = keyword.trim().toLowerCase();

        if (!query) return [];

        return this.list().filter(proposal => {
            return (
                proposal.title?.toLowerCase().includes(query) ||
                proposal.description?.toLowerCase().includes(query) ||
                proposal.id.toLowerCase().includes(query) ||
                proposal.creator?.toLowerCase().includes(query)
            );
        });
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(proposalId) {
        this.assertActive();

        const proposal = this.proposals.get(proposalId);

        if (!proposal) {
            return false;
        }

        const operationKey = `proposal:${proposalId}`;

        if (this.pending.has(operationKey)) {
            throw new GovernanceIndexError(
                "Cannot remove proposal during an active operation",
                "OPERATION_PENDING"
            );
        }

        this.removeStatusIndex(proposal);
        this.removeCreatorIndex(proposal);

        this.proposals.delete(proposalId);

        for (const [key, vote] of this.votes.entries()) {
            if (vote.proposalId === proposalId) {
                this.votes.delete(key);
            }
        }

        this.recalculateMetrics();
        this.metrics.removed++;

        return true;
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    recalculateMetrics() {
        const counts = {
            proposals: this.proposals.size,
            active: 0,
            approved: 0,
            rejected: 0,
            executed: 0,
            cancelled: 0,
            totalVotes: this.votes.size
        };

        for (const proposal of this.proposals.values()) {
            switch (proposal.status) {
                case "ACTIVE":
                    counts.active++;
                    break;

                case "APPROVED":
                    counts.approved++;
                    break;

                case "REJECTED":
                    counts.rejected++;
                    break;

                case "EXECUTED":
                    counts.executed++;
                    break;

                case "CANCELLED":
                    counts.cancelled++;
                    break;
            }
        }

        Object.assign(this.metrics, counts);

        return counts;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        this.assertActive();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new GovernanceIndexError(
                "Cache adapter must implement set()",
                "INVALID_CACHE_ADAPTER"
            );
        }

        await this.cache.set(
            "governance.active",
            this.byProposalStatus("ACTIVE")
        );

        await this.cache.set(
            "governance.statistics",
            this.statistics()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this.assertActive();

        this.recalculateMetrics();

        return {
            proposals: this.metrics.proposals,
            active: this.metrics.active,
            approved: this.metrics.approved,
            rejected: this.metrics.rejected,
            executed: this.metrics.executed,
            cancelled: this.metrics.cancelled,
            votes: this.metrics.totalVotes,
            indexed: this.metrics.indexed,
            updated: this.metrics.updated,
            removed: this.metrics.removed,
            errors: this.metrics.errors,
            pendingOperations: this.pending.size
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: !this.destroyed,
            proposals: this.proposals.size,
            votes: this.votes.size,
            active: this.byStatus.get("ACTIVE")?.size || 0,
            pendingOperations: this.pending.size,
            errors: this.metrics.errors,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.pending.size > 0) {
            throw new GovernanceIndexError(
                "Cannot destroy while operations are pending",
                "OPERATIONS_PENDING"
            );
        }

        this.proposals.clear();
        this.votes.clear();
        this.byStatus.clear();
        this.byCreator.clear();

        this.recalculateMetrics();

        this.destroyed = true;

        return true;
    }
}

module.exports = GovernanceIndex;
module.exports.GovernanceIndexError = GovernanceIndexError;
