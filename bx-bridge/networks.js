"use strict";

/*
====================================================
BXS NETWORK
BRIDGE NETWORKS ENGINE
Version: 3.0.0
====================================================
*/

class Networks {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.networks =
            new Map();

        this.metrics = {

            registered: 0,

            enabled: 0,

            disabled: 0,

            connected: 0

        };

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        const defaults = [

            {
                id: "bxs",
                name: "BXS",
                chainId: 1001,
                nativeAsset: "BX",
                rpc: "http://localhost:8545"
            },

            {
                id: "ethereum",
                name: "Ethereum",
                chainId: 1,
                nativeAsset: "ETH"
            },

            {
                id: "bnb",
                name: "BNB Chain",
                chainId: 56,
                nativeAsset: "BNB"
            },

            {
                id: "polygon",
                name: "Polygon",
                chainId: 137,
                nativeAsset: "MATIC"
            }

        ];

        for (const network of defaults) {

            if (!this.exists(network.id)) {

                await this.register(network);

            }

        }

        return true;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data) {

        const network = {

            id:
                data.id,

            name:
                data.name,

            chainId:
                data.chainId,

            nativeAsset:
                data.nativeAsset,

            rpc:
                data.rpc ||

                null,

            explorer:
                data.explorer ||

                null,

            enabled:
                true,

            connected:
                false,

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.networks.set(

            network.id,

            network

        );

        this.metrics.registered++;

        this.metrics.enabled++;

        await this.persist();

        return network;

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(id) {

        const network =
            this.get(id);

        if (!network) {

            return false;

        }

        if (!network.connected) {

            network.connected = true;

            network.connectedAt =
                Date.now();

            this.metrics.connected++;

        }

        return true;

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect(id) {

        const network =
            this.get(id);

        if (!network) {

            return false;

        }

        if (network.connected) {

            network.connected = false;

            this.metrics.connected--;

        }

        return true;

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        const network =
            this.get(id);

        if (!network) {

            return false;

        }

        if (!network.enabled) {

            network.enabled = true;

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

    async disable(id) {

        const network =
            this.get(id);

        if (!network) {

            return false;

        }

        if (network.enabled) {

            network.enabled = false;

            this.metrics.enabled--;

            this.metrics.disabled++;

        }

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.networks.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.networks.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.networks.values()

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

                network =>

                    network.enabled

            );

    }

    /*
    ==========================================
    CONNECTED
    ==========================================
    */

    connected() {

        return this.list()

            .filter(

                network =>

                    network.connected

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

                network =>

                    network.id
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    network.name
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

            "bridge.networks",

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

            "bridge.networks",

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
                this.networks.size,

            enabled:
                this.enabled().length,

            connected:
                this.connected().length,

            disabled:

                this.networks.size -

                this.enabled().length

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
                "bridge-networks",

            networks:
                this.networks.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Networks;
