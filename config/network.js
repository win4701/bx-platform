
"use strict";

/*
====================================================
BXS NETWORK
NETWORK CONFIGURATION
Version: 4.2.0
====================================================

Native Currency:
    Name: Bloxio
    Symbol: BX
    Decimals: 12

Network:
    Name: BXS Mainnet
    Chain ID: 7777

====================================================
*/

const NATIVE_CURRENCY = Object.freeze({
    name: "Bloxio",
    symbol: "BX",
    decimals: 12
});

/*
====================================================
ENVIRONMENT HELPERS
====================================================
*/

function envString(name, fallback) {

    const value = process.env[name];

    if (
        value === undefined ||
        value.trim() === ""
    ) {
        return fallback;
    }

    return value.trim();

}

function envNumber(name, fallback) {

    const value = process.env[name];

    if (
        value === undefined ||
        value.trim() === ""
    ) {
        return fallback;
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number)) {

        throw new Error(
            `INVALID_ENV_NUMBER: ${name}`
        );

    }

    return number;

}

function envBoolean(name, fallback) {

    const value = process.env[name];

    if (
        value === undefined ||
        value.trim() === ""
    ) {
        return fallback;
    }

    const normalized =
        value.trim().toLowerCase();

    if (
        ["true", "1", "yes", "on"]
            .includes(normalized)
    ) {
        return true;
    }

    if (
        ["false", "0", "no", "off"]
            .includes(normalized)
    ) {
        return false;
    }

    throw new Error(
        `INVALID_ENV_BOOLEAN: ${name}`
    );

}

/*
====================================================
NETWORK CONFIGURATION
====================================================
*/

const network = {

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name: "BXS Network",

    version: "4.2.0",

    environment:
        envString(
            "NODE_ENV",
            "development"
        ),

    /*
    ==========================================
    NETWORK IDENTITY
    ==========================================
    */

    network: {

        id:
            envString(
                "BXS_NETWORK_ID",
                "bxs-mainnet"
            ),

        name:
            envString(
                "BXS_NETWORK",
                "mainnet"
            ),

        chainId:
            envNumber(
                "BXS_CHAIN_ID",
                7777
            ),

        symbol:
            NATIVE_CURRENCY.symbol,

        decimals:
            NATIVE_CURRENCY.decimals,

        nativeCurrency: {
            ...NATIVE_CURRENCY
        }

    },

    /*
    ==========================================
    RPC
    ==========================================
    */

    rpc: {

        host:
            envString(
                "BXS_RPC_HOST",
                "0.0.0.0"
            ),

        port:
            envNumber(
                "BXS_RPC_PORT",
                8545
            ),

        websocket:
            envNumber(
                "BXS_WS_PORT",
                8546
            ),

        enabled:
            envBoolean(
                "BXS_RPC_ENABLED",
                true
            ),

        cors: {

            enabled: true,

            origin:
                envString(
                    "BXS_RPC_CORS",
                    "*"
                )

        }

    },

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        host:
            envString(
                "BXS_API_HOST",
                "0.0.0.0"
            ),

        port:
            envNumber(
                "BXS_API_PORT",
                3000
            ),

        prefix:
            envString(
                "BXS_API_PREFIX",
                "/api"
            ),

        version:
            envString(
                "BXS_API_VERSION",
                "v1"
            )

    },

    /*
    ==========================================
    EXPLORER
    ==========================================
    */

    explorer: {

        host:
            envString(
                "BXS_EXPLORER_HOST",
                "0.0.0.0"
            ),

        port:
            envNumber(
                "BXS_EXPLORER_PORT",
                8080
            ),

        enabled:
            envBoolean(
                "BXS_EXPLORER_ENABLED",
                true
            )

    },

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    validator: {

        enabled:
            envBoolean(
                "BXS_VALIDATOR",
                false
            )

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        data:
            envString(
                "BXS_DATA",
                "./data"
            ),

        logs:
            envString(
                "BXS_LOGS",
                "./logs"
            ),

        backups:
            envString(
                "BXS_BACKUPS",
                "./backups"
            )

    },

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    security: {

        tls:
            envBoolean(
                "BXS_TLS",
                false
            ),

        cors: true,

        trustedProxy:
            envBoolean(
                "BXS_TRUSTED_PROXY",
                false
            )

    },

    /*
    ==========================================
    OPERATIONS
    ==========================================
    */

    operations: {

        gracefulShutdown: true,

        healthCheck: true,

        metrics:
            envBoolean(
                "BXS_METRICS_ENABLED",
                false
            )

    }

};

/*
====================================================
CONFIGURATION VALIDATION
====================================================
*/

function validateNetworkConfig(config) {

    const environments = [
        "development",
        "test",
        "production"
    ];

    if (
        !environments.includes(
            config.environment
        )
    ) {

        throw new Error(
            `INVALID_ENVIRONMENT: ${config.environment}`
        );

    }

    /*
    ------------------------------------------
    NETWORK IDENTITY
    ------------------------------------------
    */

    if (
        !config.network.id ||
        !config.network.name ||
        !config.network.symbol
    ) {

        throw new Error(
            "INVALID_NETWORK_IDENTITY"
        );

    }

    if (
        !Number.isSafeInteger(
            config.network.chainId
        ) ||
        config.network.chainId < 1
    ) {

        throw new Error(
            "INVALID_CHAIN_ID"
        );

    }

    /*
    ------------------------------------------
    NATIVE CURRENCY
    ------------------------------------------
    */

    if (
        config.network.decimals !==
        NATIVE_CURRENCY.decimals
    ) {

        throw new Error(
            "INVALID_NATIVE_CURRENCY_DECIMALS"
        );

    }

    if (
        config.network.nativeCurrency.decimals !==
        config.network.decimals
    ) {

        throw new Error(
            "INCONSISTENT_CURRENCY_DECIMALS"
        );

    }

    if (
        config.network.symbol !==
        config.network.nativeCurrency.symbol
    ) {

        throw new Error(
            "INCONSISTENT_CURRENCY_SYMBOL"
        );

    }

    /*
    ------------------------------------------
    PORT VALIDATION
    ------------------------------------------
    */

    const ports = {

        RPC: config.rpc.port,

        WEBSOCKET: config.rpc.websocket,

        API: config.api.port,

        EXPLORER: config.explorer.port

    };

    for (
        const [service, port]
        of Object.entries(ports)
    ) {

        if (
            !Number.isInteger(port) ||
            port < 1 ||
            port > 65535
        ) {

            throw new Error(
                `INVALID_${service}_PORT: ${port}`
            );

        }

    }

    /*
    ------------------------------------------
    HOST VALIDATION
    ------------------------------------------
    */

    const hosts = [
        config.rpc.host,
        config.api.host,
        config.explorer.host
    ];

    if (
        hosts.some(
            host =>
                typeof host !== "string" ||
                host.trim() === ""
        )
    ) {

        throw new Error(
            "INVALID_SERVICE_HOST"
        );

    }

    /*
    ------------------------------------------
    STORAGE VALIDATION
    ------------------------------------------
    */

    for (
        const [name, path]
        of Object.entries(config.storage)
    ) {

        if (
            typeof path !== "string" ||
            path.trim() === ""
        ) {

            throw new Error(
                `INVALID_STORAGE_PATH: ${name}`
            );

        }

    }

    return true;

}

/*
====================================================
INITIAL VALIDATION
====================================================
*/

validateNetworkConfig(network);

/*
====================================================
EXPORT
====================================================
*/

module.exports = network;
