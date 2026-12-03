
"use strict";

/*
====================================================
BXS NETWORK
NODE NETWORK
Version: 4.2.0
====================================================
*/

class NodeNetwork {

    constructor() {

        this.network = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.network();

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid network response from Node API."
            );
        }

        this.network = result;

        this.lastUpdated = Date.now();

        return this.network;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return { ...this.network };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.network.status || "offline";

    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    chain() {

        return this.network.chain || {};

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.network.peers ?? 0;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.network.height ?? 0;

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    tps() {

        return this.network.tps ?? 0;

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    latency() {

        return this.network.latency ?? 0;

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Network connection data must be an object."
            );
        }

        return NodeAPI.request(
            "POST",
            "/network/connect",
            data
        );

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        return NodeAPI.request(
            "POST",
            "/network/disconnect"
        );

    }

    /*
    ==========================================
    RECONNECT
    ==========================================
    */

    async reconnect() {

        return NodeAPI.request(
            "POST",
            "/network/reconnect"
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "network",

            status: this.status(),

            peers: this.peers(),

            height: this.height(),

            tps: this.tps(),

            latency: this.latency(),

            lastUpdated: this.lastUpdated,

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeNetwork = new NodeNetwork();
