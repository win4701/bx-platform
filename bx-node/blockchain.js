"use strict";

/*
====================================================
BXS NETWORK
NODE BLOCKCHAIN
Version: 3.0.0
====================================================
*/

class NodeBlockchain {

    constructor() {

        this.blockchain =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.blockchain =

            await NodeAPI.blockchain();

        return this.blockchain;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return this.blockchain;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.blockchain

            .height ||

            0;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash() {

        return this.blockchain

            .hash ||

            "";

    }

    /*
    ==========================================
    CHAIN ID
    ==========================================
    */

    chainId() {

        return this.blockchain

            .chainId ||

            0;

    }

    /*
    ==========================================
    DIFFICULTY
    ==========================================
    */

    difficulty() {

        return this.blockchain

            .difficulty ||

            0;

    }

    /*
    ==========================================
    TOTAL BLOCKS
    ==========================================
    */

    blocks() {

        return this.blockchain

            .blocks ||

            0;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return this.blockchain

            .validators ||

            [];

    }

    /*
    ==========================================
    GENESIS
    ==========================================
    */

    genesis() {

        return this.blockchain

            .genesis ||

            {};

    }

    /*
    ==========================================
    SYNCHRONIZE
    ==========================================
    */

    async synchronize() {

        return NodeAPI.request(

            "POST",

            "/blockchain/sync"

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify() {

        return NodeAPI.request(

            "POST",

            "/blockchain/verify"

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

                "blockchain",

            height:

                this.height(),

            blocks:

                this.blocks()

        };

    }

}

window.NodeBlockchain = new NodeBlockchain();
