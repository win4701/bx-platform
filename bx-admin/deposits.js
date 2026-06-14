"use strict";

/* =====================================================
   BXS NETWORK
   ADMIN DEPOSIT MANAGER
   Version: 1.0.0
===================================================== */

class BXDepositManager {

    constructor() {

        this.deposits = [];
        this.pending = [];
        this.confirmed = [];
        this.rejected = [];

    }

    /* =====================================================
       LOAD
    ===================================================== */

    async loadDeposits(filters = {}) {

        try {

            const query =
            new URLSearchParams(filters);

            const response =
            await fetch(
                `/api/admin/deposits?${query}`
            );

            const data =
            await response.json();

            this.deposits =
            data.deposits || [];

            return this.deposits;

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    async getDeposit(id) {

        try {

            const response =
            await fetch(
                `/api/admin/deposits/${id}`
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

            "/api/admin/deposits/approve",

            { id }

        );

    }

    async reject(id, reason = "") {

        return this.request(

            "/api/admin/deposits/reject",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       MANUAL CREDIT
    ===================================================== */

    async manualDeposit({

        wallet,
        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/deposits/manual",

            {
                wallet,
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       BULK CREDIT
    ===================================================== */

    async bulkDeposit({

        recipients,
        asset,
        note

    }) {

        return this.request(

            "/api/admin/deposits/bulk",

            {
                recipients,
                asset,
                note
            }

        );

    }

    /* =====================================================
       VERIFY TX
    ===================================================== */

    async verifyTransaction({

        txHash,
        network

    }) {

        return this.request(

            "/api/admin/deposits/verify",

            {
                txHash,
                network
            }

        );

    }

    async recheckTransaction({

        txHash,
        network

    }) {

        return this.request(

            "/api/admin/deposits/recheck",

            {
                txHash,
                network
            }

        );

    }

    /* =====================================================
       HOLD
    ===================================================== */

    async holdDeposit({

        depositId,
        reason

    }) {

        return this.request(

            "/api/admin/deposits/hold",

            {
                depositId,
                reason
            }

        );

    }

    async releaseDeposit(depositId) {

        return this.request(

            "/api/admin/deposits/release",

            {
                depositId
            }

        );

    }

    /* =====================================================
       FRAUD
    ===================================================== */

    async flagDeposit({

        depositId,
        reason

    }) {

        return this.request(

            "/api/admin/deposits/flag",

            {
                depositId,
                reason
            }

        );

    }

    async unflagDeposit(depositId) {

        return this.request(

            "/api/admin/deposits/unflag",

            {
                depositId
            }

        );

    }

    async investigateDeposit(depositId) {

        try {

            const response =
            await fetch(

                `/api/admin/deposits/${depositId}/investigation`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       NETWORK SYNC
    ===================================================== */

    async syncNetwork(network) {

        return this.request(

            "/api/admin/deposits/network/sync",

            {
                network
            }

        );

    }

    async syncAllNetworks() {

        return this.request(

            "/api/admin/deposits/network/sync-all"

        );

    }

    /* =====================================================
       HOT WALLETS
    ===================================================== */

    async getHotWallets() {

        const response =
        await fetch(

            "/api/admin/deposits/hot-wallets"

        );

        return response.json();

    }

    async rotateHotWallet(address) {

        return this.request(

            "/api/admin/deposits/hot-wallets/rotate",

            {
                address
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

            "/api/admin/deposits/cold-storage",

            {
                asset,
                amount
            }

        );

    }

    /* =====================================================
       STATUS
    ===================================================== */

    async markConfirmed(depositId) {

        return this.request(

            "/api/admin/deposits/confirmed",

            {
                depositId
            }

        );

    }

    async markFailed({

        depositId,
        reason

    }) {

        return this.request(

            "/api/admin/deposits/failed",

            {
                depositId,
                reason
            }

        );

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/deposits/report",

            filters

        );

    }

    async statistics() {

        try {

            const response =
            await fetch(

                "/api/admin/deposits/stats"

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

                `/api/admin/deposits/search?q=${encodeURIComponent(keyword)}`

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

window.BXDepositManager =
new BXDepositManager();

console.log(
    "BX Deposit Manager Ready"
);
