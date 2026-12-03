
"use strict";

/*
====================================================
BXS NETWORK
NODE TRANSACTION
Version: 4.2.0
====================================================
*/

class NodeTransaction {

    constructor() {

        this.transactions = [];

        this.lastUpdated = null;

    }

    /*
    ==========================================
    VALIDATE HASH INPUT
    ==========================================
    */

    validateHash(hash) {

        if (
            typeof hash !== "string" ||
            !hash.trim()
        ) {
            throw new TypeError(
                "Transaction hash or ID is required."
            );
        }

        return encodeURIComponent(hash);

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.request(
            "GET",
            "/transactions"
        );

        const transactions = Array.isArray(result)
            ? result
            : result?.transactions;

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                "Invalid transactions response from Node API."
            );
        }

        this.transactions = transactions;

        this.lastUpdated = Date.now();

        return this.transactions;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(hash) {

        const id = this.validateHash(hash);

        return NodeAPI.request(
            "GET",
            `/transactions/${id}`
        );

    }

    /*
    ==========================================
    SUBMIT
    ==========================================
    */

    async submit(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Transaction data must be an object."
            );
        }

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

        const id = this.validateHash(hash);

        return NodeAPI.request(
            "POST",
            `/transactions/${id}/broadcast`
        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    async validate(hash) {

        const id = this.validateHash(hash);

        return NodeAPI.request(
            "POST",
            `/transactions/${id}/validate`
        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(hash) {

        const id = this.validateHash(hash);

        return NodeAPI.request(
            "POST",
            `/transactions/${id}/verify`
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

            module: "transaction",

            status: "ready",

            transactions: this.count(),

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

window.NodeTransaction = new NodeTransaction();
