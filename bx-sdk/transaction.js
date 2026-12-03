"use strict";

/*
====================================================
BXS NETWORK
SDK TRANSACTION
Version: 4.2.0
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

            `/transactions/${encodeURIComponent(String(hash))}`

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(hash) {

        return this.sdk.client.get(

            `/transactions/${encodeURIComponent(String(hash))}/status`

        );

    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(hash) {

        return this.sdk.client.get(

            `/transactions/${encodeURIComponent(String(hash))}/receipt`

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

            `/transactions/${encodeURIComponent(String(hash))}/cancel`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.sdk.client.get(

            `/transactions/history/${encodeURIComponent(String(address))}`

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
