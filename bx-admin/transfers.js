"use strict";

/* =====================================================
   BXS NETWORK
   ADMIN TRANSFER MANAGER
   Version: 1.0.0
===================================================== */

class BXTransferManager {

    constructor() {

        this.transfers = [];
        this.pending = [];
        this.completed = [];

    }

    /* =====================================================
       LOAD TRANSFERS
    ===================================================== */

    async loadTransfers(filters = {}) {

        try {

            const query =
            new URLSearchParams(
                filters
            );

            const response =
            await fetch(
                `/api/admin/transfers?${query}`
            );

            const data =
            await response.json();

            this.transfers =
            data.transfers || [];

            return this.transfers;

        } catch (error) {

            console.error(
                "Load Transfers Error",
                error
            );

            return [];

        }

    }

    async getTransfer(txId) {

        try {

            const response =
            await fetch(
                `/api/admin/transfers/${txId}`
            );

            const data =
            await response.json();

            return data;

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       INTERNAL TRANSFER
    ===================================================== */

    async createTransfer({

        from,
        to,
        asset,
        amount,
        memo = ""

    }) {

        return this.request(

            "/api/admin/transfers/create",

            {
                from,
                to,
                asset,
                amount,
                memo
            }

        );

    }

    /* =====================================================
       TREASURY TRANSFER
    ===================================================== */

    async treasuryTransfer({

        destination,
        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/transfers/treasury",

            {
                destination,
                asset,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       REWARD TRANSFER
    ===================================================== */

    async rewardTransfer({

        wallet,
        asset,
        amount,
        campaign

    }) {

        return this.request(

            "/api/admin/transfers/reward",

            {
                wallet,
                asset,
                amount,
                campaign
            }

        );

    }

    /* =====================================================
       BULK TRANSFER
    ===================================================== */

    async bulkTransfer({

        recipients,
        asset,
        memo

    }) {

        return this.request(

            "/api/admin/transfers/bulk",

            {
                recipients,
                asset,
                memo
            }

        );

    }

    /* =====================================================
       APPROVALS
    ===================================================== */

    async approveTransfer(txId) {

        return this.request(

            "/api/admin/transfers/approve",

            {
                txId
            }

        );

    }

    async rejectTransfer(txId) {

        return this.request(

            "/api/admin/transfers/reject",

            {
                txId
            }

        );

    }

    /* =====================================================
       REVERSE TRANSFER
    ===================================================== */

    async reverseTransfer({

        txId,
        reason

    }) {

        return this.request(

            "/api/admin/transfers/reverse",

            {
                txId,
                reason
            }

        );

    }

    /* =====================================================
       CANCEL TRANSFER
    ===================================================== */

    async cancelTransfer({

        txId,
        reason

    }) {

        return this.request(

            "/api/admin/transfers/cancel",

            {
                txId,
                reason
            }

        );

    }

    /* =====================================================
       HOLD TRANSFER
    ===================================================== */

    async holdTransfer({

        txId,
        reason

    }) {

        return this.request(

            "/api/admin/transfers/hold",

            {
                txId,
                reason
            }

        );

    }

    async releaseTransfer(txId) {

        return this.request(

            "/api/admin/transfers/release",

            {
                txId
            }

        );

    }

    /* =====================================================
       INVESTIGATION
    ===================================================== */

    async flagTransfer({

        txId,
        reason

    }) {

        return this.request(

            "/api/admin/transfers/flag",

            {
                txId,
                reason
            }

        );

    }

    async unflagTransfer(txId) {

        return this.request(

            "/api/admin/transfers/unflag",

            {
                txId
            }

        );

    }

    async investigateTransfer(txId) {

        try {

            const response =
            await fetch(

                `/api/admin/transfers/${txId}/investigation`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportTransferReport({

        startDate,
        endDate,
        asset

    }) {

        return this.request(

            "/api/admin/transfers/report",

            {
                startDate,
                endDate,
                asset
            }

        );

    }

    async getStatistics() {

        try {

            const response =
            await fetch(
                "/api/admin/transfers/stats"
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

                `/api/admin/transfers/search?q=${encodeURIComponent(keyword)}`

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

window.BXTransferManager =
new BXTransferManager();

console.log(
    "BX Transfer Manager Ready"
);
