"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD CONFIG
Version: 3.0.0
====================================================
*/

const LaunchpadConfig = Object.freeze({

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BX Launchpad",

    version:
        "3.0.0",

    module:
        "launchpad",

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        endpoint:
            "/api/launchpad",

        timeout:
            30000

    },

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network: {

        name:
            "BX Mainnet",

        token:
            "BX",

        currency:
            "USDC"

    },

    /*
    ==========================================
    INVESTMENT
    ==========================================
    */

    investment: {

        minimum:
            1,

        maximum:
            1000000000

    },

    /*
    ==========================================
    PAGINATION
    ==========================================
    */

    pagination: {

        size:
            20

    },

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    refresh: {

        interval:
            30000

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        namespace:
            "bx-launchpad"

    },

    /*
    ==========================================
    FEATURES
    ==========================================
    */

    features: {

        wallet:
            true,

        governance:
            true,

        analytics:
            true,

        whitelist:
            true,

        vesting:
            true,

        allocation:
            true,

        notifications:
            true

    }

});

window.LaunchpadConfig = LaunchpadConfig;
