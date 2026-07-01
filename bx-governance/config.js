"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE CONFIG
Version: 3.0.0
====================================================
*/

const GovernanceConfig = Object.freeze({

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BX Governance",

    version:
        "3.0.0",

    module:
        "governance",

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        endpoint:
            "/api/governance",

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
    VOTING
    ==========================================
    */

    voting: {

        minimumVotes:
            1,

        quorum:
            50,

        duration:
            604800

    },

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    treasury: {

        enabled:
            true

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
            "bx-governance"

    },

    /*
    ==========================================
    FEATURES
    ==========================================
    */

    features: {

        proposals:
            true,

        voting:
            true,

        delegates:
            true,

        treasury:
            true,

        execution:
            true,

        analytics:
            true,

        statistics:
            true,

        notifications:
            true

    }

});

window.GovernanceConfig = GovernanceConfig;
