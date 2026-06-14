"use strict";

/* =====================================================
   BXS NETWORK
   GOVERNANCE ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXGovernanceManager {

    constructor() {

        this.proposals = [];
        this.votes = [];
        this.executions = [];

    }

    /* =====================================================
       PROPOSALS
    ===================================================== */

    async getProposals(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(
            `/api/admin/governance/proposals?${query}`
        );

        return await response.json();

    }

    async getProposal(id) {

        const response =
        await fetch(
            `/api/admin/governance/proposals/${id}`
        );

        return await response.json();

    }

    async createProposal({

        title,
        description,
        category,
        startDate,
        endDate

    }) {

        return this.request(

            "/api/admin/governance/proposals/create",

            {
                title,
                description,
                category,
                startDate,
                endDate
            }

        );

    }

    async updateProposal(data) {

        return this.request(

            "/api/admin/governance/proposals/update",

            data

        );

    }

    async deleteProposal(id) {

        return this.request(

            "/api/admin/governance/proposals/delete",

            {
                id
            }

        );

    }

    /* =====================================================
       APPROVALS
    ===================================================== */

    async approveProposal(id) {

        return this.request(

            "/api/admin/governance/proposals/approve",

            {
                id
            }

        );

    }

    async rejectProposal({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/governance/proposals/reject",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       VOTING
    ===================================================== */

    async getVotes(proposalId) {

        const response =
        await fetch(

            `/api/admin/governance/votes/${proposalId}`

        );

        return await response.json();

    }

    async resetVotes(proposalId) {

        return this.request(

            "/api/admin/governance/votes/reset",

            {
                proposalId
            }

        );

    }

    async closeVoting(proposalId) {

        return this.request(

            "/api/admin/governance/votes/close",

            {
                proposalId
            }

        );

    }

    /* =====================================================
       EXECUTION
    ===================================================== */

    async executeProposal({

        proposalId,
        executionType

    }) {

        return this.request(

            "/api/admin/governance/execute",

            {
                proposalId,
                executionType
            }

        );

    }

    async cancelExecution({

        proposalId,
        reason

    }) {

        return this.request(

            "/api/admin/governance/cancel",

            {
                proposalId,
                reason
            }

        );

    }

    /* =====================================================
       GOVERNANCE REWARDS
    ===================================================== */

    async rewardParticipant({

        wallet,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/governance/reward",

            {
                wallet,
                asset,
                amount
            }

        );

    }

    async distributeRewards() {

        return this.request(

            "/api/admin/governance/rewards/distribute"

        );

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async flagProposal({

        proposalId,
        reason

    }) {

        return this.request(

            "/api/admin/governance/security/flag",

            {
                proposalId,
                reason
            }

        );

    }

    async suspendProposal({

        proposalId,
        reason

    }) {

        return this.request(

            "/api/admin/governance/security/suspend",

            {
                proposalId,
                reason
            }

        );

    }

    async resumeProposal(proposalId) {

        return this.request(

            "/api/admin/governance/security/resume",

            {
                proposalId
            }

        );

    }

    /* =====================================================
       GOVERNANCE CONTROL
    ===================================================== */

    async pauseGovernance() {

        return this.request(

            "/api/admin/governance/pause"

        );

    }

    async resumeGovernance() {

        return this.request(

            "/api/admin/governance/resume"

        );

    }

    async emergencyShutdown(reason) {

        return this.request(

            "/api/admin/governance/emergency",

            {
                reason
            }

        );

    }

    /* =====================================================
       ANALYTICS
    ===================================================== */

    async statistics() {

        const response =
        await fetch(

            "/api/admin/governance/statistics"

        );

        return await response.json();

    }

    async participationMetrics() {

        const response =
        await fetch(

            "/api/admin/governance/participation"

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/governance/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/governance/search?q=${encodeURIComponent(keyword)}`

        );

        return await response.json();

    }

    /* =====================================================
       CORE REQUEST
    ===================================================== */

    async request(url, payload = {}) {

        const response =
        await fetch(url, {

            method: "POST",

            headers: {
                "Content-Type":
                "application/json"
            },

            body:
            JSON.stringify(payload)

        });

        return await response.json();

    }

}

/* =====================================================
   GLOBAL INSTANCE
===================================================== */

window.BXGovernanceManager =
new BXGovernanceManager();

console.log(
    "BXS Governance Manager Ready"
);
