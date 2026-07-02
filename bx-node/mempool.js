"use strict";

/*
====================================================
BXS NETWORK
NODE MEMPOOL
Version: 3.0.0
====================================================
*/

class NodeMempool {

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

            await NodeAPI.mempool();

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

            `/mempool/${hash}`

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

        return NodeAPI.request(

            "DELETE",

            `/mempool/${hash}`

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        return NodeAPI.request(

            "DELETE",

            "/mempool"

        );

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

            module:

                "mempool",

            transactions:

                this.size()

        };

    }

}

window.NodeMempool = new NodeMempool();
