"use strict";

/*
====================================================
BXS NETWORK
NODE WALLET
Version: 3.0.0
====================================================
*/

class NodeWallet {

    constructor() {

        this.wallet =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.wallet =

            await NodeAPI.request(

                "GET",

                "/wallet"

            );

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

        return this.wallet;

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    address() {

        return this.wallet

            .address ||

            "";

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance() {

        return this.wallet

            .balance ||

            0;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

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

        return NodeAPI.request(

            "POST",

            "/wallet/verify",

            data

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

                "wallet",

            address:

                this.address(),

            balance:

                this.balance()

        };

    }

}

window.NodeWallet = new NodeWallet();
