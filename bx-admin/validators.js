"use strict";

/* =====================================================
   BXS NETWORK
   VALIDATOR ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXValidatorManager {

    constructor() {

        this.validators = [];
        this.activeValidators = [];
        this.jailedValidators = [];

    }

    /* =====================================================
       LOAD
    ===================================================== */

    async getValidators(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(
            `/api/admin/validators?${query}`
        );

        return await response.json();

    }

    async getValidator(id) {

        const response =
        await fetch(
            `/api/admin/validators/${id}`
        );

        return await response.json();

    }

    /* =====================================================
       REGISTRATION
    ===================================================== */

    async registerValidator({

        wallet,
        nodeAddress,
        publicKey,
        stake

    }) {

        return this.request(

            "/api/admin/validators/register",

            {
                wallet,
                nodeAddress,
                publicKey,
                stake
            }

        );

    }

    async approveValidator(id) {

        return this.request(

            "/api/admin/validators/approve",

            {
                id
            }

        );

    }

    async rejectValidator({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/validators/reject",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       STATUS
    ===================================================== */

    async activateValidator(id) {

        return this.request(

            "/api/admin/validators/activate",

            {
                id
            }

        );

    }

    async deactivateValidator(id) {

        return this.request(

            "/api/admin/validators/deactivate",

            {
                id
            }

        );

    }

    async suspendValidator({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/validators/suspend",

            {
                id,
                reason
            }

        );

    }

    async removeValidator({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/validators/remove",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       JAIL SYSTEM
    ===================================================== */

    async jailValidator({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/validators/jail",

            {
                id,
                reason
            }

        );

    }

    async unjailValidator(id) {

        return this.request(

            "/api/admin/validators/unjail",

            {
                id
            }

        );

    }

    /* =====================================================
       STAKING
    ===================================================== */

    async increaseStake({

        id,
        amount

    }) {

        return this.request(

            "/api/admin/validators/stake/add",

            {
                id,
                amount
            }

        );

    }

    async decreaseStake({

        id,
        amount

    }) {

        return this.request(

            "/api/admin/validators/stake/remove",

            {
                id,
                amount
            }

        );

    }

    async getStake(id) {

        const response =
        await fetch(

            `/api/admin/validators/${id}/stake`

        );

        return await response.json();

    }

    /* =====================================================
       REWARDS
    ===================================================== */

    async rewardValidator({

        id,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/validators/reward",

            {
                id,
                asset,
                amount
            }

        );

    }

    async distributeRewards() {

        return this.request(

            "/api/admin/validators/rewards/distribute"

        );

    }

    /* =====================================================
       SLASHING
    ===================================================== */

    async slashValidator({

        id,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/validators/slash",

            {
                id,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       CONSENSUS
    ===================================================== */

    async forceSync(id) {

        return this.request(

            "/api/admin/validators/sync",

            {
                id
            }

        );

    }

    async restartNode(id) {

        return this.request(

            "/api/admin/validators/restart",

            {
                id
            }

        );

    }

    async stopNode(id) {

        return this.request(

            "/api/admin/validators/stop",

            {
                id
            }

        );

    }

    /* =====================================================
       PERFORMANCE
    ===================================================== */

    async performance(id) {

        const response =
        await fetch(

            `/api/admin/validators/${id}/performance`

        );

        return await response.json();

    }

    async statistics() {

        const response =
        await fetch(

            "/api/admin/validators/statistics"

        );

        return await response.json();

    }

    /* =====================================================
       VOTING
    ===================================================== */

    async votingPower(id) {

        const response =
        await fetch(

            `/api/admin/validators/${id}/voting-power`

        );

        return await response.json();

    }

    async updateVotingPower({

        id,
        power

    }) {

        return this.request(

            "/api/admin/validators/voting-power",

            {
                id,
                power
            }

        );

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async investigate(id) {

        const response =
        await fetch(

            `/api/admin/validators/security/${id}`

        );

        return await response.json();

    }

    async flagValidator({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/validators/security/flag",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       EMERGENCY
    ===================================================== */

    async emergencyPause() {

        return this.request(

            "/api/admin/validators/emergency/pause"

        );

    }

    async emergencyResume() {

        return this.request(

            "/api/admin/validators/emergency/resume"

        );

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/validators/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/validators/search?q=${encodeURIComponent(keyword)}`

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
   INSTANCE
===================================================== */

window.BXValidatorManager =
new BXValidatorManager();

console.log(
    "BXS Validator Manager Ready"
);
