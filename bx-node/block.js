"use strict";

/*
====================================================
BXS NETWORK
NODE BLOCK
Version: 3.0.0
====================================================
*/

class NodeBlock {

    constructor() {

        this.blocks =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.blocks =

            await NodeAPI.request(

                "GET",

                "/blocks"

            );

        return this.blocks;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(height) {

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

        return NodeAPI.request(

            "GET",

            `/blocks/hash/${hash}`

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(height) {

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

        return NodeAPI.request(

            "POST",

            `/blocks/${height}/verify`

        );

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

            module:

                "block",

            blocks:

                this.count()

        };

    }

}

window.NodeBlock = new NodeBlock();
