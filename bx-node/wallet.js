
"use strict";

/*
====================================================
BXS NETWORK
NODE WALLET
Version: 4.2.0
====================================================
*/

class NodeWallet {

    constructor() {

        this.wallet = {};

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
            "/wallet"
        );

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid wallet response from Node API."
            );
        }

        this.wallet = result;

        this.lastUpdated = Date.now();

        return this.wallet;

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

        return { ...this.wallet };

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    address() {

        return this.wallet.address ?? "";

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance() {

        return this.wallet.balance ?? 0;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateData(data);

        return NodeAPI.request(
            "POST",
            "/wallet",
            data
        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(data = {}) {

        this.validateData(data);

        return NodeAPI.request(
            "POST",
            "/wallet/import",
            data
        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return NodeAPI.request(
            "GET",
            "/wallet/export"
        );

    }

    /*
    ==========================================
    LOCK
    ==========================================
    */

    async lock() {

        return NodeAPI.request(
            "POST",
            "/wallet/lock"
        );

    }

    /*
    ==========================================
    UNLOCK
    ==========================================
    */

    async unlock(data = {}) {

        this.validateData(data);

        return NodeAPI.request(
            "POST",
            "/wallet/unlock",
            data
        );

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    async sign(data = {}) {

        this.validateData(data);

        return NodeAPI.request(
            "POST",
            "/wallet/sign",
            data
        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        this.validateData(data);

        return NodeAPI.request(
            "POST",
            "/wallet/verify",
            data
        );

    }

    /*
    ==========================================
    VALIDATE DATA
    ==========================================
    */

    validateData(data) {

        if (
            data === null ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Wallet data must be an object."
            );
        }

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "wallet",

            status: "ready",

            address: this.address(),

            balance: this.balance(),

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

window.NodeWallet = new NodeWallet();
