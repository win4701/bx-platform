"use strict";

/*
====================================================
BXS NETWORK
NODE NETWORK
Version: 3.0.0
====================================================
*/

class NodeNetwork {

    constructor() {

        this.network =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.network =

            await NodeAPI.network();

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

        return this.network;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.network

            .status ||

            "offline";

    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    chain() {

        return this.network

            .chain ||

            {};

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.network

            .peers ||

            0;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.network

            .height ||

            0;

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    tps() {

        return this.network

            .tps ||

            0;

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    latency() {

        return this.network

            .latency ||

            0;

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(data = {}) {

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

            module:

                "network",

            status:

                this.status(),

            peers:

                this.peers(),

            height:

                this.height()

        };

    }

}

window.NodeNetwork = new NodeNetwork();
