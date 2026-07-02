"use strict";

/*
====================================================
BXS NETWORK
NODE CONFIG
Version: 3.0.0
====================================================
*/

const NodeConfig = Object.freeze({

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BX Node",

    version:
        "3.0.0",

    module:
        "node",

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        endpoint:
            "/api/node",

        timeout:
            30000

    },

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network: {

        chain:
            "BXS",

        name:
            "BX Mainnet",

        token:
            "BX",

        port:
            30303

    },

    /*
    ==========================================
    NODE
    ==========================================
    */

    node: {

        autoStart:
            true,

        autoSync:
            true,

        validator:
            false

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        namespace:
            "bx-node"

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
    PAGINATION
    ==========================================
    */

    pagination: {

        size:
            20

    },

    /*
    ==========================================
    FEATURES
    ==========================================
    */

    features: {

        peers:
            true,

        blockchain:
            true,

        mempool:
            true,

        consensus:
            true,

        validator:
            true,

        wallet:
            true,

        monitoring:
            true,

        notifications:
            true

    }

});

window.NodeConfig = NodeConfig;
