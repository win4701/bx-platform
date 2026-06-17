"use strict";

/*
==================================================
BXS NETWORK
ASSET MANAGEMENT ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXAssets extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;

    }

    /*
    ==========================================
    CREATE ASSET
    ==========================================
    */

    async create(payload) {

        const asset = {

            id: crypto.randomUUID(),

            symbol: payload.symbol,

            name: payload.name,

            decimals: payload.decimals || 18,

            maxSupply: payload.maxSupply,

            circulatingSupply: 0,

            totalMinted: 0,

            totalBurned: 0,

            owner: payload.owner,

            status: "ACTIVE",

            bridgeEnabled: false,

            metadata: payload.metadata || {},

            createdAt: Date.now()

        };

        await this.db.assets.insert(asset);

        await this.auditLog(
            "ASSET_CREATED",
            asset
        );

        return asset;

    }

    /*
    ==========================================
    GET ASSET
    ==========================================
    */

    async get(symbol) {

        return this.db.assets.findOne({
            symbol
        });

    }

    /*
    ==========================================
    LIST ASSETS
    ==========================================
    */

    async list() {

        return this.db.assets.findMany();

    }

    /*
    ==========================================
    UPDATE ASSET
    ==========================================
    */

    async update(symbol, updates) {

        await this.db.assets.update(
            { symbol },
            updates
        );

        await this.auditLog(
            "ASSET_UPDATED",
            {
                symbol,
                updates
            }
        );

        return this.get(symbol);

    }

    /*
    ==========================================
    MINT
    ==========================================
    */

    async mint(payload) {

        const asset =
            await this.get(
                payload.symbol
            );

        if (!asset) {

            throw new Error(
                "Asset not found"
            );

        }

        const nextSupply =

            Number(
                asset.circulatingSupply
            ) +

            Number(
                payload.amount
            );

        if (

            asset.maxSupply &&
            nextSupply >
            asset.maxSupply

        ) {

            throw new Error(
                "Max supply exceeded"
            );

        }

        await this.db.assets.update(

            {
                symbol:
                    payload.symbol
            },

            {

                circulatingSupply:
                    nextSupply,

                totalMinted:

                    Number(
                        asset.totalMinted
                    ) +

                    Number(
                        payload.amount
                    )

            }

        );

        await this.auditLog(
            "ASSET_MINT",
            payload
        );

        return true;

    }

    /*
    ==========================================
    BURN
    ==========================================
    */

    async burn(payload) {

        const asset =
            await this.get(
                payload.symbol
            );

        if (!asset) {

            throw new Error(
                "Asset not found"
            );

        }

        const nextSupply =

            Number(
                asset.circulatingSupply
            ) -

            Number(
                payload.amount
            );

        if (nextSupply < 0) {

            throw new Error(
                "Invalid burn amount"
            );

        }

        await this.db.assets.update(

            {
                symbol:
                    payload.symbol
            },

            {

                circulatingSupply:
                    nextSupply,

                totalBurned:

                    Number(
                        asset.totalBurned
                    ) +

                    Number(
                        payload.amount
                    )

            }

        );

        await this.auditLog(
            "ASSET_BURN",
            payload
        );

        return true;

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    async freeze(symbol) {

        return this.update(
            symbol,
            {
                status:
                    "FROZEN"
            }
        );

    }

    async unfreeze(symbol) {

        return this.update(
            symbol,
            {
                status:
                    "ACTIVE"
            }
        );

    }

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    async enableBridge(symbol) {

        return this.update(
            symbol,
            {
                bridgeEnabled:
                    true
            }
        );

    }

    async disableBridge(symbol) {

        return this.update(
            symbol,
            {
                bridgeEnabled:
                    false
            }
        );

    }

    /*
    ==========================================
    OWNERSHIP
    ==========================================
    */

    async transferOwnership(
        symbol,
        owner
    ) {

        return this.update(
            symbol,
            {
                owner
            }
        );

    }

    /*
    ==========================================
    SUPPLY
    ==========================================
    */

    async supply(symbol) {

        const asset =
            await this.get(symbol);

        if (!asset)
            return null;

        return {

            circulating:
                asset.circulatingSupply,

            max:
                asset.maxSupply,

            minted:
                asset.totalMinted,

            burned:
                asset.totalBurned

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const assets =
            await this.list();

        return {

            totalAssets:
                assets.length,

            activeAssets:

                assets.filter(

                    a =>
                        a.status ===
                        "ACTIVE"

                ).length,

            frozenAssets:

                assets.filter(

                    a =>
                        a.status ===
                        "FROZEN"

                ).length

        };

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit)
            return;

        await this.audit.log({

            category:
                "ASSET",

            action,

            severity:
                "HIGH",

            metadata

        });

    }

}

module.exports = BXAssets;
