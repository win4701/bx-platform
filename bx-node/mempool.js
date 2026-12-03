
"use strict";

/*
====================================================
BXS NETWORK
NODE MEMPOOL
Version: 4.2.0
====================================================
*/

class NodeMempool {

    constructor() {

        this.transactions = [];

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.mempool();

        const transactions = Array.isArray(result)
            ? result
            : result?.transactions;

        if (!Array.isArray(transactions)) {
            throw new TypeError(
                "Invalid mempool response from Node API."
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

        if (
            typeof hash !== "string" ||
            !hash.trim()
        ) {
            throw new TypeError(
                "Transaction hash is required."
            );
        }

        return NodeAPI.request(
            "GET",
            `/mempool/${encodeURIComponent(hash)}`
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
            "/mempool/pending"
        );

    }

    /*
    ==========================================
    ADD
    ==========================================
    */

    async add(data = {}) {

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
            "/mempool",
            data
        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(hash) {

        if (
            typeof hash !== "string" ||
            !hash.trim()
        ) {
            throw new TypeError(
                "Transaction hash is required."
            );
        }

        return NodeAPI.request(
            "DELETE",
            `/mempool/${encodeURIComponent(hash)}`
        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        const result = await NodeAPI.request(
            "DELETE",
            "/mempool"
        );

        this.transactions = [];

        this.lastUpdated = Date.now();

        return result;

    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    size() {

        return this.transactions.length;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return NodeAPI.request(
            "GET",
            "/mempool/statistics"
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "mempool",

            status: "ready",

            transactions: this.size(),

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

window.NodeMempool = new NodeMempool();
