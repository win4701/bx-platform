"use strict";

/*
====================================================
BXS NETWORK
SDK CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    GENERAL
    ==========================================
    */

    version:
        "3.0.0",

    name:
        "BXS SDK",

    network:
        "mainnet",

    provider:
        "local",

    endpoint:
        "http://localhost:3000",

    timeout:
        30000,

    retries:
        3,

    /*
    ==========================================
    AUTHENTICATION
    ==========================================
    */

    authentication: {

        enabled:
            true,

        token:
            null

    },

    /*
    ==========================================
    CACHE
    ==========================================
    */

    cache: {

        enabled:
            true,

        ttl:
            300

    },

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    events: {

        enabled:
            true,

        reconnect:
            true

    },

    /*
    ==========================================
    LOGGING
    ==========================================
    */

    logging: {

        enabled:
            false,

        level:
            "info"

    },

    /*
    ==========================================
    HEADERS
    ==========================================
    */

    headers: {

        "Content-Type":
            "application/json"

    }

};
