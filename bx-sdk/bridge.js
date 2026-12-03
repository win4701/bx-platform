"use strict";

/*
====================================================
BXS NETWORK
SDK BRIDGE
Version: 4.2.0
====================================================
*/

class Bridge {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    NETWORKS
    ==========================================
    */

    async networks() {

        return this.sdk.client.get(

            "/bridge/networks"

        );

    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    async assets(network = null) {

        return this.sdk.client.get(

            network

                ? `/bridge/assets/${network}`

                : "/bridge/assets"

        );

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(data = {}) {

        return this.sdk.client.post(

            "/bridge/transfer",

            data

        );

    }

    /*
    ==========================================
    TRANSFER STATUS
    ==========================================
    */

    async status(id) {

        return this.sdk.client.get(

            `/bridge/status/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.sdk.client.get(

            `/bridge/history/${encodeURIComponent(String(address))}`

        );

    }

    /*
    ==========================================
    ESTIMATE FEES
    ==========================================
    */

    async estimate(data = {}) {

        return this.sdk.client.post(

            "/bridge/estimate",

            data

        );

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validators() {

        return this.sdk.client.get(

            "/bridge/validators"

        );

    }

    /*
    ==========================================
    RELAYERS
    ==========================================
    */

    async relayers() {

        return this.sdk.client.get(

            "/bridge/relayers"

        );

    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof(id) {

        return this.sdk.client.get(

            `/bridge/proof/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/bridge/statistics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/bridge/health"

        );

    }

}

module.exports = Bridge;
