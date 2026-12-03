"use strict";

/*
====================================================
BXS NETWORK
SDK CONFIGURATION
Version: 4.2.0
====================================================
*/

module.exports = Object.freeze({
    version: "4.2.0",
    name: "BXS SDK",
    network: "mainnet",
    provider: "local",
    endpoint: "http://localhost:3000",
    timeout: 30000,
    retries: 2,
    authentication: {
        enabled: true,
        token: null
    },
    cache: {
        enabled: true,
        ttl: 300
    },
    events: {
        enabled: true,
        reconnect: true
    },
    logging: {
        enabled: false,
        level: "info"
    },
    headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
    }
});
