"use strict";

/*
====================================================
BXS NETWORK
SDK NETWORK
Version: 4.2.0
====================================================
*/

class Network {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    INFO
    ==========================================
    */

    async info() {

        return this.sdk.client.get(

            "/network"

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status() {

        return this.sdk.client.get(

            "/network/status"

        );

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    async peers() {

        return this.sdk.client.get(

            "/network/peers"

        );

    }

    /*
    ==========================================
    NODES
    ==========================================
    */

    async nodes() {

        return this.sdk.client.get(

            "/network/nodes"

        );

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validators() {

        return this.sdk.client.get(

            "/network/validators"

        );

    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    async version() {

        return this.sdk.client.get(

            "/network/version"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/network/statistics"

        );

    }

    /*
    ==========================================
    SYNC
    ==========================================
    */

    async sync() {

        return this.sdk.client.get(

            "/network/sync"

        );

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    async latency() {

        return this.sdk.client.get(

            "/network/latency"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/network/health"

        );

    }

}

module.exports = Network;
