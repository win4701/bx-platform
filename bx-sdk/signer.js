"use strict";

/*
====================================================
BXS NETWORK
SDK SIGNER
Version: 4.2.0
====================================================
*/

class Signer {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    async sign(data = {}) {

        return this.sdk.client.post(

            "/signer/sign",

            data

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        return this.sdk.client.post(

            "/signer/verify",

            data

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    async hash(data = {}) {

        return this.sdk.client.post(

            "/signer/hash",

            data

        );

    }

    /*
    ==========================================
    RECOVER
    ==========================================
    */

    async recover(data = {}) {

        return this.sdk.client.post(

            "/signer/recover",

            data

        );

    }

    /*
    ==========================================
    PUBLIC KEY
    ==========================================
    */

    async publicKey(data = {}) {

        return this.sdk.client.post(

            "/signer/public-key",

            data

        );

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    async address(data = {}) {

        return this.sdk.client.post(

            "/signer/address",

            data

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/signer/health"

        );

    }

}

module.exports = Signer;
