"use strict";

/* =====================================================
   BXS NETWORK
   ADMIN WALLET MANAGER
   Version: 1.0.0
===================================================== */

class BXWalletManager {

    constructor() {

        this.wallets = [];
        this.selectedWallet = null;

    }

    /* =====================================================
       LOAD
    ===================================================== */

    async loadWallets() {

        try {

            const response =
            await fetch(
                "/api/admin/wallets"
            );

            const data =
            await response.json();

            this.wallets =
            data.wallets || [];

            return this.wallets;

        } catch (error) {

            console.error(
                "Load Wallets Error",
                error
            );

            return [];

        }

    }

    async getWallet(address) {

        try {

            const response =
            await fetch(
                `/api/admin/wallet/${address}`
            );

            const data =
            await response.json();

            this.selectedWallet =
            data.wallet;

            return data.wallet;

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       CREATE
    ===================================================== */

    async createWallet(payload = {}) {

        return this.request(

            "/api/admin/wallet/create",

            payload

        );

    }

    /* =====================================================
       STATUS
    ===================================================== */

    async freezeWallet(address) {

        return this.request(

            "/api/admin/wallet/freeze",

            { address }

        );

    }

    async unfreezeWallet(address) {

        return this.request(

            "/api/admin/wallet/unfreeze",

            { address }

        );

    }

    async blacklistWallet(address) {

        return this.request(

            "/api/admin/wallet/blacklist",

            { address }

        );

    }

    async whitelistWallet(address) {

        return this.request(

            "/api/admin/wallet/whitelist",

            { address }

        );

    }

    async lockWallet(address) {

        return this.request(

            "/api/admin/wallet/lock",

            { address }

        );

    }

    async unlockWallet(address) {

        return this.request(

            "/api/admin/wallet/unlock",

            { address }

        );

    }

    /* =====================================================
       BALANCES
    ===================================================== */

    async getBalances(address) {

        try {

            const response =
            await fetch(
                `/api/admin/wallet/${address}/balances`
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    async adjustBalance({

        address,
        asset,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/wallet/balance/adjust",

            {
                address,
                asset,
                amount,
                reason
            }

        );

    }

    async creditBalance({

        address,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/wallet/balance/credit",

            {
                address,
                asset,
                amount
            }

        );

    }

    async debitBalance({

        address,
        asset,
        amount

    }) {

        return this.request(

            "/api/admin/wallet/balance/debit",

            {
                address,
                asset,
                amount
            }

        );

    }

    /* =====================================================
       TRANSFERS
    ===================================================== */

    async transfer({

        from,
        to,
        asset,
        amount,
        memo

    }) {

        return this.request(

            "/api/admin/wallet/transfer",

            {
                from,
                to,
                asset,
                amount,
                memo
            }

        );

    }

    async reverseTransfer(txId) {

        return this.request(

            "/api/admin/wallet/transfer/reverse",

            {
                txId
            }

        );

    }

    /* =====================================================
       WITHDRAWALS
    ===================================================== */

    async approveWithdrawal(id) {

        return this.request(

            "/api/admin/withdraw/approve",

            { id }

        );

    }

    async rejectWithdrawal(id) {

        return this.request(

            "/api/admin/withdraw/reject",

            { id }

        );

    }

    async emergencyWithdrawal(data) {

        return this.request(

            "/api/admin/withdraw/emergency",

            data

        );

    }

    /* =====================================================
       DEPOSITS
    ===================================================== */

    async approveDeposit(id) {

        return this.request(

            "/api/admin/deposit/approve",

            { id }

        );

    }

    async rejectDeposit(id) {

        return this.request(

            "/api/admin/deposit/reject",

            { id }

        );

    }

    async manualDeposit(data) {

        return this.request(

            "/api/admin/deposit/manual",

            data

        );

    }

    /* =====================================================
       HISTORY
    ===================================================== */

    async getTransactions(address) {

        try {

            const response =
            await fetch(

                `/api/admin/wallet/${address}/transactions`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    async getActivity(address) {

        try {

            const response =
            await fetch(

                `/api/admin/wallet/${address}/activity`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async flagWallet({

        address,
        reason

    }) {

        return this.request(

            "/api/admin/wallet/flag",

            {
                address,
                reason
            }

        );

    }

    async removeFlag(address) {

        return this.request(

            "/api/admin/wallet/unflag",

            {
                address
            }

        );

    }

    async investigateWallet(address) {

        try {

            const response =
            await fetch(

                `/api/admin/wallet/${address}/investigation`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       EXPORT
    ===================================================== */

    async exportWalletReport(address) {

        return this.request(

            "/api/admin/wallet/export",

            {
                address
            }

        );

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

window.BXWalletManager =
new BXWalletManager();

console.log(
    "BX Wallet Manager Ready"
);
