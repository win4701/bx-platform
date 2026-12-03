
"use strict";

/*
====================================================
BXS NETWORK
NODE BLOCK
Version: 4.2.0
====================================================
*/

class NodeBlock {

    constructor() {

        this.blocks = [];

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.request(
            "GET",
            "/blocks"
        );

        const blocks = Array.isArray(result)
            ? result
            : result?.blocks;

        if (!Array.isArray(blocks)) {

            throw new TypeError(
                "Invalid blocks response from Node API."
            );

        }

        this.blocks = blocks;

        this.lastUpdated = Date.now();

        return this.blocks;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(height) {

        this.validateHeight(height);

        return NodeAPI.request(
            "GET",
            `/blocks/${height}`
        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    async latest() {

        return NodeAPI.request(
            "GET",
            "/blocks/latest"
        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    async hash(hash) {

        if (
            typeof hash !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(hash)
        ) {

            throw new TypeError(
                "Invalid block hash."
            );

        }

        return NodeAPI.request(
            "GET",
            `/blocks/hash/${encodeURIComponent(hash)}`
        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(height) {

        this.validateHeight(height);

        return NodeAPI.request(
            "GET",
            `/blocks/${height}/transactions`
        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    async validate(height) {

        this.validateHeight(height);

        return NodeAPI.request(
            "POST",
            `/blocks/${height}/validate`
        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(height) {

        this.validateHeight(height);

        return NodeAPI.request(
            "POST",
            `/blocks/${height}/verify`
        );

    }

    /*
    ==========================================
    HEIGHT VALIDATION
    ==========================================
    */

    validateHeight(height) {

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {

            throw new TypeError(
                "Block height must be a non-negative safe integer."
            );

        }

        return true;

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.blocks.length;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return NodeAPI.request(
            "GET",
            "/blocks/statistics"
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "block",

            status: "ready",

            blocks: this.count(),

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

window.NodeBlock = new NodeBlock();
