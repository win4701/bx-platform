"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ASSETS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Assets {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.networks =
            options.networks;

        this.config =
            options.config || {};

        this.assets =
            new Map();

        this.metrics = {

            registered: 0,

            enabled: 0,

            disabled: 0,

            wrapped: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data) {

        const asset = {

            id:
                crypto.randomUUID(),

            symbol:
                data.symbol,

            name:
                data.name,

            network:
                data.network,

            address:
                data.address ||

                null,

            decimals:
                data.decimals ||

                18,

            wrapped:
                Boolean(data.wrapped),

            native:
                Boolean(data.native),

            enabled:
                true,

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.assets.set(

            asset.symbol,

            asset

        );

        this.metrics.registered++;

        this.metrics.enabled++;

        if (asset.wrapped) {

            this.metrics.wrapped++;

        }

        await this.persist();

        return asset;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(

        symbol,

        changes = {}

    ) {

        const asset =
            this.get(symbol);

        if (!asset) {

            return null;

        }

        Object.assign(

            asset,

            changes,

            {

                updatedAt:
                    Date.now()

            }

        );

        await this.persist();

        return asset;

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(symbol) {

        const asset =
            this.get(symbol);

        if (!asset) {

            return false;

        }

        if (!asset.enabled) {

            asset.enabled = true;

            this.metrics.enabled++;

            this.metrics.disabled--;

        }

        return true;

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(symbol) {

        const asset =
            this.get(symbol);

        if (!asset) {

            return false;

        }

        if (asset.enabled) {

            asset.enabled = false;

            this.metrics.enabled--;

            this.metrics.disabled++;

        }

        return true;

    }

    /*
    ==========================================
    WRAP
    ==========================================
    */

    async wrap(symbol) {

        const asset =
            this.get(symbol);

        if (!asset) {

            return null;

        }

        asset.wrapped = true;

        asset.updatedAt =
            Date.now();

        this.metrics.wrapped++;

        await this.persist();

        return asset;

    }

    /*
    ==========================================
    UNWRAP
    ==========================================
    */

    async unwrap(symbol) {

        const asset =
            this.get(symbol);

        if (!asset) {

            return null;

        }

        asset.wrapped = false;

        asset.updatedAt =
            Date.now();

        if (

            this.metrics.wrapped > 0

        ) {

            this.metrics.wrapped--;

        }

        await this.persist();

        return asset;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(symbol) {

        return this.assets.get(symbol)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(symbol) {

        return this.assets.has(symbol);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.assets.values()

        );

    }

    /*
    ==========================================
    BY NETWORK
    ==========================================
    */

    byNetwork(network) {

        return this.list()

            .filter(

                asset =>

                    asset.network ===
                    network

            );

    }

    /*
    ==========================================
    ENABLED
    ==========================================
    */

    enabled() {

        return this.list()

            .filter(

                asset =>

                    asset.enabled

            );

    }

    /*
    ==========================================
    WRAPPED
    ==========================================
    */

    wrapped() {

        return this.list()

            .filter(

                asset =>

                    asset.wrapped

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            String(keyword)
                .toLowerCase();

        return this.list()

            .filter(

                asset =>

                    asset.symbol
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    asset.name
                        .toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "bridge.assets",

            this.list()

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;

        }

        await this.cache.set(

            "bridge.assets",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.assets.size,

            enabled:
                this.enabled().length,

            wrapped:
                this.wrapped().length,

            networks:

                new Set(

                    this.list()

                        .map(

                            asset =>

                                asset.network

                        )

                ).size

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            service:
                "bridge-assets",

            assets:
                this.assets.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Assets;
