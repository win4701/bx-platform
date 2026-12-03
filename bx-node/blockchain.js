
"use strict";

/*
====================================================
BXS NETWORK
NODE BLOCKCHAIN
Version: 4.2.0
====================================================
*/

class NodeBlockchain {

    constructor() {

        this.blockchain = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.blockchain();

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid blockchain response from Node API."
            );
        }

        this.blockchain = result;

        this.lastUpdated = Date.now();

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

        return { ...this.blockchain };

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.blockchain.height ?? 0;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash() {

        return this.blockchain.hash ?? "";

    }

    /*
    ==========================================
    CHAIN ID
    ==========================================
    */

    chainId() {

        return this.blockchain.chainId ?? 0;

    }

    /*
    ==========================================
    DIFFICULTY
    ==========================================
    */

    difficulty() {

        return this.blockchain.difficulty ?? 0;

    }

    /*
    ==========================================
    TOTAL BLOCKS
    ==========================================
    */

    blocks() {

        return this.blockchain.blocks ?? 0;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return Array.isArray(this.blockchain.validators)
            ? [...this.blockchain.validators]
            : [];

    }

    /*
    ==========================================
    GENESIS
    ==========================================
    */

    genesis() {

        const genesis = this.blockchain.genesis;

        return (
            genesis &&
            typeof genesis === "object" &&
            !Array.isArray(genesis)
        )
            ? { ...genesis }
            : {};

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

            module: "blockchain",

            status: "ready",

            height: this.height(),

            blocks: this.blocks(),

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

window.NodeBlockchain = new NodeBlockchain();
