"use strict";

/*
====================================================
BXS NETWORK
NODE TRANSACTION
Version: 3.0.0
====================================================
*/

class NodeTransaction {

    constructor() {

        this.transactions =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.transactions =

            await NodeAPI.request(

                "GET",

                "/transactions"

            );

        return this.transactions;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(hash) {

        return NodeAPI.request(

            "GET",

            `/transactions/${hash}`

        );

    }

    /*
    ==========================================
    SUBMIT
    ==========================================
    */

    async submit(data = {}) {

        return NodeAPI.request(

            "POST",

            "/transactions",

            data

        );

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(hash) {

        return NodeAPI.request(

            "POST",

            `/transactions/${hash}/broadcast`

        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    async validate(hash) {

        return NodeAPI.request(

            "POST",

            `/transactions/${hash}/validate`

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(hash) {

        return NodeAPI.request(

            "POST",

            `/transactions/${hash}/verify`

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        return NodeAPI.request(

            "GET",

            "/transactions/pending"

        );

    }

    /*
    ==========================================
    CONFIRMED
    ==========================================
    */

    async confirmed() {

        return NodeAPI.request(

            "GET",

            "/transactions/confirmed"

        );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    async failed() {

        return NodeAPI.request(

            "GET",

            "/transactions/failed"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return NodeAPI.request(

            "GET",

            "/transactions/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.transactions.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "transaction",

            transactions:

                this.count()

        };

    }

}

window.NodeTransaction = new NodeTransaction();
