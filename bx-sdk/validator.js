"use strict";

/*
====================================================
BXS NETWORK
SDK VALIDATOR
Version: 4.2.0
====================================================
*/

class Validator {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.sdk.client.get(

            "/validators"

        );

    }

    /*
    ==========================================
    INFO
    ==========================================
    */

    async info(address) {

        return this.sdk.client.get(

            `/validators/${encodeURIComponent(String(address))}`

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(address) {

        return this.sdk.client.get(

            `/validators/${encodeURIComponent(String(address))}/status`

        );

    }

    /*
    ==========================================
    STAKE
    ==========================================
    */

    async stake(data = {}) {

        return this.sdk.client.post(

            "/validators/stake",

            data

        );

    }

    /*
    ==========================================
    UNSTAKE
    ==========================================
    */

    async unstake(data = {}) {

        return this.sdk.client.post(

            "/validators/unstake",

            data

        );

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async rewards(address) {

        return this.sdk.client.get(

            `/validators/${encodeURIComponent(String(address))}/rewards`

        );

    }

    /*
    ==========================================
    CLAIM
    ==========================================
    */

    async claim(data = {}) {

        return this.sdk.client.post(

            "/validators/claim",

            data

        );

    }

    /*
    ==========================================
    DELEGATE
    ==========================================
    */

    async delegate(data = {}) {

        return this.sdk.client.post(

            "/validators/delegate",

            data

        );

    }

    /*
    ==========================================
    UNDELEGATE
    ==========================================
    */

    async undelegate(data = {}) {

        return this.sdk.client.post(

            "/validators/undelegate",

            data

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/validators/statistics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/validators/health"

        );

    }

}

module.exports = Validator;
