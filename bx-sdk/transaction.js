"use strict";

/*
====================================================
BXS NETWORK
SDK TRANSACTION
Version: 3.0.0
====================================================
*/

class Transaction {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send(data = {}) {

        return this.sdk.client.post(

            "/transactions/send",

            data

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(hash) {

        return this.sdk.client.get(

            `/transactions/${hash}`

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(hash) {

        return this.sdk.client.get(

            `/transactions/${hash}/status`

        );

    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(hash) {

        return this.sdk.client.get(

            `/transactions/${hash}/receipt`

        );

    }

    /*
    ==========================================
    ESTIMATE
    ==========================================
    */

    async estimate(data = {}) {

        return this.sdk.client.post(

            "/transactions/estimate",

            data

        );

    }

    /*
    ==========================================
    SIMULATE
    ==========================================
    */

    async simulate(data = {}) {

        return this.sdk.client.post(

            "/transactions/simulate",

            data

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(hash) {

        return this.sdk.client.post(

            `/transactions/${hash}/cancel`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.sdk.client.get(

            `/transactions/history/${address}`

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        return this.sdk.client.get(

            "/transactions/pending"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/transactions/health"

        );

    }

}

module.exports = Transaction;
