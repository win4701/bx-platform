"use strict";

/*
====================================================
BXS NETWORK
NETWORK CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BXS Network",

    version:
        "3.0.0",

    environment:

        process.env.NODE_ENV ||

        "development",

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network: {

        id:

            process.env.BXS_NETWORK_ID ||

            "bxs-mainnet",

        name:

            process.env.BXS_NETWORK ||

            "mainnet",

        chainId:

            Number(

                process.env.BXS_CHAIN_ID ||

                7777

            ),

        symbol:

            process.env.BXS_SYMBOL ||

            "BX",

        decimals: 18

    },

    /*
    ==========================================
    RPC
    ==========================================
    */

    rpc: {

        host:

            process.env.BXS_RPC_HOST ||

            "0.0.0.0",

        port:

            Number(

                process.env.BXS_RPC_PORT ||

                8545

            ),

        websocket:

            Number(

                process.env.BXS_WS_PORT ||

                8546

            )

    },

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        host:

            process.env.BXS_API_HOST ||

            "0.0.0.0",

        port:

            Number(

                process.env.BXS_API_PORT ||

                3000

            )

    },

    /*
    ==========================================
    EXPLORER
    ==========================================
    */

    explorer: {

        host:

            process.env.BXS_EXPLORER_HOST ||

            "0.0.0.0",

        port:

            Number(

                process.env.BXS_EXPLORER_PORT ||

                8080

            )

    },

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    validator: {

        enabled:

            process.env.BXS_VALIDATOR ===

            "true"

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        data:

            process.env.BXS_DATA ||

            "./data",

        logs:

            process.env.BXS_LOGS ||

            "./logs",

        backups:

            process.env.BXS_BACKUPS ||

            "./backups"

    },

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    security: {

        tls:

            process.env.BXS_TLS ===

            "true",

        cors: true

    }

};
