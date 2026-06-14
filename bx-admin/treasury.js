"use strict";

/* =====================================================
   BXS NETWORK
   TREASURY ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXTreasuryManager {

    constructor() {

        this.treasury = {};
        this.reserves = {};
        this.liquidity = {};
        this.funds = {};

    }

    /* =====================================================
       TREASURY OVERVIEW
    ===================================================== */

    async loadOverview() {

        const response =
        await fetch(
            "/api/admin/treasury"
        );

        return await response.json();

    }

    async getBalances() {

        const response =
        await fetch(
            "/api/admin/treasury/balances"
        );

        return await response.json();

    }

    /* =====================================================
       RESERVES
    ===================================================== */

    async reserveFunds({

        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/treasury/reserve",

            {
                asset,
                amount,
                reason
            }

        );

    }

    async releaseReserve({

        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/treasury/release",

            {
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       TREASURY TRANSFERS
    ===================================================== */

    async transfer({

        asset,
        amount,
        destination,
        memo

    }) {

        return this.request(

            "/api/admin/treasury/transfer",

            {
                asset,
                amount,
                destination,
                memo
            }

        );

    }

    async bulkTransfer({

        asset,
        recipients,
        memo

    }) {

        return this.request(

            "/api/admin/treasury/bulk-transfer",

            {
                asset,
                recipients,
                memo
            }

        );

    }

    /* =====================================================
       VALIDATOR REWARDS
    ===================================================== */

    async rewardValidator({

        validatorId,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/validator-reward",

            {
                validatorId,
                asset,
                amount
            }

        );

    }

    async distributeValidatorRewards() {

        return this.request(

            "/api/admin/treasury/distribute-validator-rewards"

        );

    }

    /* =====================================================
       GOVERNANCE REWARDS
    ===================================================== */

    async rewardGovernance({

        proposalId,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/governance-reward",

            {
                proposalId,
                asset,
                amount
            }

        );

    }

    /* =====================================================
       ECOSYSTEM FUND
    ===================================================== */

    async ecosystemGrant({

        wallet,
        asset,
        amount,
        project

    }) {

        return this.request(

            "/api/admin/treasury/ecosystem-grant",

            {
                wallet,
                asset,
                amount,
                project
            }

        );

    }

    /* =====================================================
       ISSUANCE
    ===================================================== */

    async issueAsset({

        asset,
        amount,
        receiver,
        reason

    }) {

        return this.request(

            "/api/admin/treasury/issue",

            {
                asset,
                amount,
                receiver,
                reason
            }

        );

    }

    /* =====================================================
       BURN
    ===================================================== */

    async burnAsset({

        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/treasury/burn",

            {
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       LIQUIDITY
    ===================================================== */

    async addLiquidity({

        asset,
        amount,
        pool

    }) {

        return this.request(

            "/api/admin/treasury/liquidity/add",

            {
                asset,
                amount,
                pool
            }

        );

    }

    async removeLiquidity({

        asset,
        amount,
        pool

    }) {

        return this.request(

            "/api/admin/treasury/liquidity/remove",

            {
                asset,
                amount,
                pool
            }

        );

    }

    /* =====================================================
       BRIDGE RESERVES
    ===================================================== */

    async bridgeReserve({

        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/bridge/reserve",

            {
                asset,
                amount
            }

        );

    }

    async bridgeRelease({

        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/bridge/release",

            {
                asset,
                amount
            }

        );

    }

    /* =====================================================
       COLD STORAGE
    ===================================================== */

    async moveToColdStorage({

        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/cold-storage/move",

            {
                asset,
                amount
            }

        );

    }

    async restoreFromColdStorage({

        asset,
        amount

    }) {

        return this.request(

            "/api/admin/treasury/cold-storage/restore",

            {
                asset,
                amount
            }

        );

    }

    /* =====================================================
       EMERGENCY FUND
    ===================================================== */

    async activateEmergencyFund({

        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/treasury/emergency",

            {
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       AUDIT
    ===================================================== */

    async auditTrail(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/treasury/audit?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       ANALYTICS
    ===================================================== */

    async statistics() {

        const response =
        await fetch(

            "/api/admin/treasury/statistics"

        );

        return await response.json();

    }

    async assetStatistics(asset) {

        const response =
        await fetch(

            `/api/admin/treasury/statistics/${asset}`

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport({

        startDate,
        endDate,
        asset

    }) {

        return this.request(

            "/api/admin/treasury/report",

            {
                startDate,
                endDate,
                asset
            }

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/treasury/search?q=${encodeURIComponent(keyword)}`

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

window.BXTreasuryManager =
new BXTreasuryManager();

console.log(
    "BXS Treasury Manager Ready"
);
