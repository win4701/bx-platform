"use strict";

/* =====================================================
   BXS NETWORK
   BRIDGE ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXBridgeManager {

    constructor() {

        this.networks = [];
        this.transfers = [];
        this.assets = [];

    }

    /* =====================================================
       OVERVIEW
    ===================================================== */

    async getOverview() {

        const response =
        await fetch(
            "/api/admin/bridge"
        );

        return await response.json();

    }

    async getStatus() {

        const response =
        await fetch(
            "/api/admin/bridge/status"
        );

        return await response.json();

    }

    /* =====================================================
       NETWORKS
    ===================================================== */

    async getNetworks() {

        const response =
        await fetch(
            "/api/admin/bridge/networks"
        );

        return await response.json();

    }

    async addNetwork({

        name,
        symbol,
        chainId,
        rpc

    }) {

        return this.request(

            "/api/admin/bridge/network/add",

            {
                name,
                symbol,
                chainId,
                rpc
            }

        );

    }

    async updateNetwork(data) {

        return this.request(

            "/api/admin/bridge/network/update",

            data

        );

    }

    async removeNetwork(networkId) {

        return this.request(

            "/api/admin/bridge/network/remove",

            {
                networkId
            }

        );

    }

    /* =====================================================
       WRAPPED ASSETS
    ===================================================== */

    async registerWrappedAsset({

        asset,
        wrappedAsset,
        network

    }) {

        return this.request(

            "/api/admin/bridge/assets/register",

            {
                asset,
                wrappedAsset,
                network
            }

        );

    }

    async suspendWrappedAsset(symbol) {

        return this.request(

            "/api/admin/bridge/assets/suspend",

            {
                symbol
            }

        );

    }

    async resumeWrappedAsset(symbol) {

        return this.request(

            "/api/admin/bridge/assets/resume",

            {
                symbol
            }

        );

    }

    /* =====================================================
       LOCK / MINT
    ===================================================== */

    async lockAsset({

        asset,
        amount,
        wallet,
        network

    }) {

        return this.request(

            "/api/admin/bridge/lock",

            {
                asset,
                amount,
                wallet,
                network
            }

        );

    }

    async mintWrapped({

        asset,
        amount,
        wallet

    }) {

        return this.request(

            "/api/admin/bridge/mint",

            {
                asset,
                amount,
                wallet
            }

        );

    }

    /* =====================================================
       BURN / RELEASE
    ===================================================== */

    async burnWrapped({

        asset,
        amount,
        wallet

    }) {

        return this.request(

            "/api/admin/bridge/burn",

            {
                asset,
                amount,
                wallet
            }

        );

    }

    async releaseAsset({

        asset,
        amount,
        wallet,
        network

    }) {

        return this.request(

            "/api/admin/bridge/release",

            {
                asset,
                amount,
                wallet,
                network
            }

        );

    }

    /* =====================================================
       TRANSFERS
    ===================================================== */

    async getTransfers(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/bridge/transfers?${query}`

        );

        return await response.json();

    }

    async getTransfer(id) {

        const response =
        await fetch(

            `/api/admin/bridge/transfers/${id}`

        );

        return await response.json();

    }

    async approveTransfer(id) {

        return this.request(

            "/api/admin/bridge/transfers/approve",

            {
                id
            }

        );

    }

    async rejectTransfer({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/bridge/transfers/reject",

            {
                id,
                reason
            }

        );

    }

    /* =====================================================
       HOLD / RELEASE
    ===================================================== */

    async holdTransfer({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/bridge/transfers/hold",

            {
                id,
                reason
            }

        );

    }

    async releaseTransfer(id) {

        return this.request(

            "/api/admin/bridge/transfers/release",

            {
                id
            }

        );

    }

    /* =====================================================
       LIQUIDITY
    ===================================================== */

    async addLiquidity({

        asset,
        amount,
        network

    }) {

        return this.request(

            "/api/admin/bridge/liquidity/add",

            {
                asset,
                amount,
                network
            }

        );

    }

    async removeLiquidity({

        asset,
        amount,
        network

    }) {

        return this.request(

            "/api/admin/bridge/liquidity/remove",

            {
                asset,
                amount,
                network
            }

        );

    }

    async getLiquidity() {

        const response =
        await fetch(

            "/api/admin/bridge/liquidity"

        );

        return await response.json();

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async flagTransfer({

        id,
        reason

    }) {

        return this.request(

            "/api/admin/bridge/security/flag",

            {
                id,
                reason
            }

        );

    }

    async investigateTransfer(id) {

        const response =
        await fetch(

            `/api/admin/bridge/security/${id}`

        );

        return await response.json();

    }

    /* =====================================================
       BRIDGE CONTROL
    ===================================================== */

    async pauseBridge() {

        return this.request(

            "/api/admin/bridge/pause"

        );

    }

    async resumeBridge() {

        return this.request(

            "/api/admin/bridge/resume"

        );

    }

    async emergencyShutdown(reason) {

        return this.request(

            "/api/admin/bridge/emergency",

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

            "/api/admin/bridge/statistics"

        );

        return await response.json();

    }

    async networkStatistics(network) {

        const response =
        await fetch(

            `/api/admin/bridge/statistics/${network}`

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/bridge/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/bridge/search?q=${encodeURIComponent(keyword)}`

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

window.BXBridgeManager =
new BXBridgeManager();

console.log(
    "BXS Bridge Manager Ready"
);
