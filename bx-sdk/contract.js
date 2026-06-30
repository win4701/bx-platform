"use strict";

/*
====================================================
BXS NETWORK
SDK CONTRACT
Version: 3.0.0
====================================================
*/

class Contract {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(data = {}) {

        return this.sdk.client.post(

            "/contracts/deploy",

            data

        );

    }

    /*
    ==========================================
    CALL
    ==========================================
    */

    async call(data = {}) {

        return this.sdk.client.post(

            "/contracts/call",

            data

        );

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(data = {}) {

        return this.sdk.client.post(

            "/contracts/execute",

            data

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(address) {

        return this.sdk.client.get(

            `/contracts/${address}`

        );

    }

    /*
    ==========================================
    ABI
    ==========================================
    */

    async abi(address) {

        return this.sdk.client.get(

            `/contracts/${address}/abi`

        );

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    async events(address) {

        return this.sdk.client.get(

            `/contracts/${address}/events`

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        return this.sdk.client.post(

            "/contracts/verify",

            data

        );

    }

    /*
    ==========================================
    SOURCE
    ==========================================
    */

    async source(address) {

        return this.sdk.client.get(

            `/contracts/${address}/source`

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.sdk.client.get(

            "/contracts"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/contracts/health"

        );

    }

}

module.exports = Contract;
