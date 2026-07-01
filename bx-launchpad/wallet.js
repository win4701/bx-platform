"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD WALLET
Version: 3.0.0
====================================================
*/

class LaunchpadWallet {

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

            await LaunchpadAPI.request(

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
    CONNECT
    ==========================================
    */

    async connect() {

        return LaunchpadAPI.request(

            "POST",

            "/wallet/connect"

        );

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        return LaunchpadAPI.request(

            "POST",

            "/wallet/disconnect"

        );

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    async sign(data = {}) {

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

            "POST",

            "/wallet/verify",

            data

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions() {

        return LaunchpadAPI.request(

            "GET",

            "/wallet/transactions"

        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.wallet =
            {};

        return true;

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

            connected:

                Boolean(

                    this.wallet.address

                )

        };

    }

}

window.LaunchpadWallet = new LaunchpadWallet();
