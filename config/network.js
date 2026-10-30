
"use strict";

/*
====================================================
BXS NETWORK
NETWORK CONFIGURATION
Version: 4.2.0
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
        process.env.NODE_ENV || "development",

    /*
    ==========================================
    NETWORK IDENTITY
    ==========================================
    */

    network: {
        id:
            process.env.BXS_NETWORK_ID || "bxs-mainnet",

        name:
            process.env.BXS_NETWORK || "mainnet",

        chainId: Number(
            process.env.BXS_CHAIN_ID || 7777
        ),

        symbol:
            process.env.BXS_SYMBOL || "BX",

        decimals: 18,

        nativeCurrency: {
            name: "BX",
            symbol:
                process.env.BXS_SYMBOL || "BX",
            decimals: 18
        }
    },

    /*
    ==========================================
    RPC
    ==========================================
    */

    rpc: {
        host:
            process.env.BXS_RPC_HOST || "0.0.0.0",

        port: Number(
            process.env.BXS_RPC_PORT || 8545
        ),

        websocket: Number(
            process.env.BXS_WS_PORT || 8546
        ),

        enabled:
            process.env.BXS_RPC_ENABLED !== "false",

        cors: {
            enabled: true,
            origin:
                process.env.BXS_RPC_CORS || "*"
        }
    },

    /*
    ==========================================
    API
    ==========================================
    */

    api: {
        host:
            process.env.BXS_API_HOST || "0.0.0.0",

        port: Number(
            process.env.BXS_API_PORT || 3000
        ),

        prefix:
            process.env.BXS_API_PREFIX || "/api",

        version:
            process.env.BXS_API_VERSION || "v1"
    },

    /*
    ==========================================
    EXPLORER
    ==========================================
    */

    explorer: {
        host:
            process.env.BXS_EXPLORER_HOST || "0.0.0.0",

        port: Number(
            process.env.BXS_EXPLORER_PORT || 8080
        ),

        enabled:
            process.env.BXS_EXPLORER_ENABLED !== "false"
    },

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    validator: {
        enabled:
            process.env.BXS_VALIDATOR === "true"
    },

    /*
    ==========================================
    STORAGE PATHS
    ==========================================
    */

    storage: {
        data:
            process.env.BXS_DATA || "./data",

        logs:
            process.env.BXS_LOGS || "./logs",

        backups:
            process.env.BXS_BACKUPS || "./backups"
    },

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    security: {
        tls:
            process.env.BXS_TLS === "true",

        cors: true,

        trustedProxy:
            process.env.BXS_TRUSTED_PROXY === "true"
    },

    /*
    ==========================================
    NETWORK OPERATIONS
    ==========================================
    */

    operations: {
        gracefulShutdown: true,

        healthCheck: true,

        metrics:
            process.env.BXS_METRICS_ENABLED === "true"
    }
};

/*
==========================================
VALIDATION
==========================================
*/

function validateNetworkConfig(config) {
    const validEnvironments = [
        "development",
        "test",
        "production"
    ];

    if (!validEnvironments.includes(config.environment)) {
        throw new Error(
            `Invalid BXS environment: ${config.environment}`
        );
    }

    if (
        !Number.isSafeInteger(config.network.chainId) ||
        config.network.chainId < 1
    ) {
        throw new Error("Invalid BXS chain ID");
    }

    const ports = [
        config.rpc.port,
        config.rpc.websocket,
        config.api.port,
        config.explorer.port
    ];

    for (const port of ports) {
        if (
            !Number.isInteger(port) ||
            port < 1 ||
            port > 65535
        ) {
            throw new Error(
                `Invalid BXS network port: ${port}`
            );
        }
    }

    if (
        !Number.isInteger(config.network.decimals) ||
        config.network.decimals < 0 ||
        config.network.decimals > 255
    ) {
        throw new Error(
            "Invalid BXS currency decimals"
        );
    }

    return true;
}

validateNetworkConfig(network);

module.exports = network;
