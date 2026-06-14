"use strict";

/* =====================================================
   BXS NETWORK
   ADMIN ASSET MANAGER
   Version: 1.0.0
===================================================== */

class BXAssetManager {

    constructor() {

        this.assets = [];
        this.registry = [];

    }

    /* =====================================================
       ASSET REGISTRY
    ===================================================== */

    async loadAssets() {

        try {

            const response =
            await fetch(
                "/api/admin/assets"
            );

            const data =
            await response.json();

            this.assets =
            data.assets || [];

            return this.assets;

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    async getAsset(symbol) {

        try {

            const response =
            await fetch(
                `/api/admin/assets/${symbol}`
            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return null;

        }

    }

    /* =====================================================
       CREATE ASSET
    ===================================================== */

    async createAsset({

        name,
        symbol,
        decimals = 18,
        maxSupply = null,
        mintable = true,
        burnable = true

    }) {

        return this.request(

            "/api/admin/assets/create",

            {
                name,
                symbol,
                decimals,
                maxSupply,
                mintable,
                burnable
            }

        );

    }

    /* =====================================================
       SUPPLY
    ===================================================== */

    async mint({

        symbol,
        amount,
        receiver,
        reason

    }) {

        return this.request(

            "/api/admin/assets/mint",

            {
                symbol,
                amount,
                receiver,
                reason
            }

        );

    }

    async burn({

        symbol,
        amount,
        reason

    }) {

        return this.request(

            "/api/admin/assets/burn",

            {
                symbol,
                amount,
                reason
            }

        );

    }

    /* =====================================================
       FREEZE
    ===================================================== */

    async freeze(symbol) {

        return this.request(

            "/api/admin/assets/freeze",

            {
                symbol
            }

        );

    }

    async unfreeze(symbol) {

        return this.request(

            "/api/admin/assets/unfreeze",

            {
                symbol
            }

        );

    }

    /* =====================================================
       PAUSE
    ===================================================== */

    async pause(symbol) {

        return this.request(

            "/api/admin/assets/pause",

            {
                symbol
            }

        );

    }

    async resume(symbol) {

        return this.request(

            "/api/admin/assets/resume",

            {
                symbol
            }

        );

    }

    /* =====================================================
       FEES
    ===================================================== */

    async updateFees({

        symbol,
        transferFee,
        withdrawalFee,
        bridgeFee

    }) {

        return this.request(

            "/api/admin/assets/fees",

            {
                symbol,
                transferFee,
                withdrawalFee,
                bridgeFee
            }

        );

    }

    /* =====================================================
       LIMITS
    ===================================================== */

    async updateLimits({

        symbol,
        dailyLimit,
        monthlyLimit

    }) {

        return this.request(

            "/api/admin/assets/limits",

            {
                symbol,
                dailyLimit,
                monthlyLimit
            }

        );

    }

    /* =====================================================
       TREASURY
    ===================================================== */

    async reserve({

        symbol,
        amount

    }) {

        return this.request(

            "/api/admin/assets/reserve",

            {
                symbol,
                amount
            }

        );

    }

    async releaseReserve({

        symbol,
        amount

    }) {

        return this.request(

            "/api/admin/assets/release",

            {
                symbol,
                amount
            }

        );

    }

    /* =====================================================
       WRAPPED ASSETS
    ===================================================== */

    async registerWrappedAsset({

        symbol,
        network,
        contract

    }) {

        return this.request(

            "/api/admin/assets/wrapped/register",

            {
                symbol,
                network,
                contract
            }

        );

    }

    async suspendWrappedAsset(symbol) {

        return this.request(

            "/api/admin/assets/wrapped/suspend",

            {
                symbol
            }

        );

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async lockAsset({

        symbol,
        reason

    }) {

        return this.request(

            "/api/admin/assets/lock",

            {
                symbol,
                reason
            }

        );

    }

    async unlockAsset(symbol) {

        return this.request(

            "/api/admin/assets/unlock",

            {
                symbol
            }

        );

    }

    /* =====================================================
       ANALYTICS
    ===================================================== */

    async statistics(symbol) {

        try {

            const response =
            await fetch(

                `/api/admin/assets/${symbol}/stats`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return {};

        }

    }

    async holders(symbol) {

        try {

            const response =
            await fetch(

                `/api/admin/assets/${symbol}/holders`

            );

            return await response.json();

        } catch (error) {

            console.error(error);

            return [];

        }

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport({

        symbol,
        startDate,
        endDate

    }) {

        return this.request(

            "/api/admin/assets/report",

            {
                symbol,
                startDate,
                endDate
            }

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        try {

            const response =
            await fetch(

                `/api/admin/assets/search?q=${encodeURIComponent(keyword)}`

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

window.BXAssetManager =
new BXAssetManager();

console.log(
    "BX Asset Manager Ready"
);
