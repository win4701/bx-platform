"use strict";

/* =====================================================
   BXS NETWORK
   ADMIN WITHDRAWAL MANAGER
   Version: 1.0.0
===================================================== */

class BXWithdrawalManager {

    constructor() {

        this.withdrawals = [];
        this.pending = [];
        this.completed = [];
        this.failed = [];

    }

    /* =====================================================
       LOAD
    ===================================================== */

    async loadWithdrawals(filters = {}) {

        try {

            const query =
            new URLSearchParams(
                filters
            );

            const response =
            await fetch(
                `/api/admin/withdrawals?${query}`
            );

            const data =
            await response.json();

            this.withdrawals =
            data.withdrawals || [];

            return this.withdrawals;

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    async getWithdrawal(id) {

        try {

            const response =
            await fetch(
                `/api/admin/withdrawals/${id}`
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       APPROVALS
    ===================================================== */

    async approve(id) {

        return this.request(

            "/api/admin/withdrawals/approve",

            { id }

        );

    }

    async reject(id, reason = "") {

        return this.request(

            "/api/admin/withdrawals/reject",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       PAUSE
    ===================================================== */

    async pauseWithdrawals() {

        return this.request(

            "/api/admin/withdrawals/pause"

        );

    }

    async resumeWithdrawals() {

        return this.request(

            "/api/admin/withdrawals/resume"

        );

    }

    /* =====================================================
       MANUAL WITHDRAWAL
    ===================================================== */

    async manualWithdrawal({

        address,
        asset,
        amount,
        network,
        memo = ""

    }) {

        return this.request(

            "/api/admin/withdrawals/manual",

            {
                address,
                asset,
                amount,
                network,
                memo
            }

        );

    }

    /* =====================================================
       EMERGENCY
    ===================================================== */

    async emergencyWithdrawal({

        address,
        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/withdrawals/emergency",

            {
                address,
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       CANCEL
    ===================================================== */

    async cancel({

        withdrawalId,
        reason

    }) {

        return this.request(

            "/api/admin/withdrawals/cancel",

            {
                withdrawalId,
                reason
            }

        );

    }

    /* =====================================================
       HOLD
    ===================================================== */

    async hold({

        withdrawalId,
        reason

    }) {

        return this.request(

            "/api/admin/withdrawals/hold",

            {
                withdrawalId,
                reason
            }

        );

    }

    async release(withdrawalId) {

        return this.request(

            "/api/admin/withdrawals/release",

            {
                withdrawalId
            }

        );

    }

    /* =====================================================
       FRAUD
    ===================================================== */

    async flag({

        withdrawalId,
        reason

    }) {

        return this.request(

            "/api/admin/withdrawals/flag",

            {
                withdrawalId,
                reason
            }

        );

    }

    async unflag(withdrawalId) {

        return this.request(

            "/api/admin/withdrawals/unflag",

            {
                withdrawalId
            }

        );

    }

    async investigate(withdrawalId) {

        try {

            const response =
            await fetch(

                `/api/admin/withdrawals/${withdrawalId}/investigation`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       LIMITS
    ===================================================== */

    async getLimits() {

        try {

            const response =
            await fetch(
                "/api/admin/withdrawals/limits"
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return {};

        }

    }

    async updateLimits(data) {

        return this.request(

            "/api/admin/withdrawals/limits/update",

            data

        );

    }

    /* =====================================================
       NETWORKS
    ===================================================== */

    async getNetworks() {

        try {

            const response =
            await fetch(
                "/api/admin/withdrawals/networks"
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    /* =====================================================
       STATUS
    ===================================================== */

    async syncStatus(withdrawalId) {

        return this.request(

            "/api/admin/withdrawals/sync",

            {
                withdrawalId
            }

        );

    }

    async markCompleted(withdrawalId) {

        return this.request(

            "/api/admin/withdrawals/completed",

            {
                withdrawalId
            }

        );

    }

    async markFailed({

        withdrawalId,
        reason

    }) {

        return this.request(

            "/api/admin/withdrawals/failed",

            {
                withdrawalId,
                reason
            }

        );

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/withdrawals/report",

            filters

        );

    }

    async statistics() {

        try {

            const response =
            await fetch(
                "/api/admin/withdrawals/stats"
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return {};

        }

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        try {

            const response =
            await fetch(

                `/api/admin/withdrawals/search?q=${encodeURIComponent(keyword)}`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return [];

        }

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

window.BXWithdrawalManager =
new BXWithdrawalManager();

console.log(
    "BX Withdrawal Manager Ready"
);
