"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY
Version: 3.0.0
====================================================
*/

class GovernanceTreasury {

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

            await GovernanceAPI.treasury();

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

        return GovernanceAPI.request(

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

        return GovernanceAPI.request(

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

        return GovernanceAPI.request(

            "GET",

            "/treasury/transactions"

        );

    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    async assets() {

        return GovernanceAPI.request(

            "GET",

            "/treasury/assets"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return GovernanceAPI.request(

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

window.GovernanceTreasury = new GovernanceTreasury();
