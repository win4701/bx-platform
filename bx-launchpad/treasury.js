"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD TREASURY
Version: 3.0.0
====================================================
*/

class LaunchpadTreasury {

    constructor() {

        this.treasury =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.treasury =

            await LaunchpadAPI.request(

                "GET",

                "/treasury"

            );

        return this.treasury;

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

        return this.treasury;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance() {

        return this.treasury

            .balance ||

            0;

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {

        return LaunchpadAPI.request(

            "POST",

            "/treasury/deposit",

            data

        );

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(data = {}) {

        return LaunchpadAPI.request(

            "POST",

            "/treasury/withdraw",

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

            "/treasury/transactions"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return LaunchpadAPI.request(

            "GET",

            "/treasury/statistics"

        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.treasury =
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

                "treasury",

            loaded:

                Object.keys(

                    this.treasury

                ).length

        };

    }

}

window.LaunchpadTreasury = new LaunchpadTreasury();
