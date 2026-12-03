
"use strict";

/*
====================================================
BXS NETWORK
SERVER CONFIGURATION
Version: 4.2.0
====================================================
*/

const server = {
    version: "4.2.0",

    /*
    ==========================================
    SERVER
    ==========================================
    */

    host:
        process.env.BXS_HOST || "0.0.0.0",

    port: Number(
        process.env.BXS_PORT || 3000
    ),

    protocol:
        process.env.BXS_PROTOCOL || "http",

    trustProxy:
        process.env.BXS_TRUST_PROXY === "true",

    /*
    ==========================================
    HTTPS / TLS
    ==========================================
    */

    https: {
        enabled:
            process.env.BXS_HTTPS === "true",

        key:
            process.env.BXS_SSL_KEY || "./certs/server.key",

        cert:
            process.env.BXS_SSL_CERT || "./certs/server.crt",

        minVersion: "TLSv1.2"
    },

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    request: {
        timeout: Number(
            process.env.BXS_REQUEST_TIMEOUT || 30000
        ),

        headersTimeout: Number(
            process.env.BXS_HEADERS_TIMEOUT || 35000
        ),

        keepAliveTimeout: Number(
            process.env.BXS_KEEP_ALIVE_TIMEOUT || 5000
        ),

        limit:
            process.env.BXS_REQUEST_LIMIT || "20mb"
    },

    /*
    ==========================================
    WEBSOCKET
    ==========================================
    */

    websocket: {
        enabled:
            process.env.BXS_WS_ENABLED !== "false",

        path:
            process.env.BXS_WS_PATH || "/ws",

        port: Number(
            process.env.BXS_WS_PORT || 8546
        ),

        heartbeat: {
            enabled: true,

            interval: Number(
                process.env.BXS_WS_HEARTBEAT || 30000
            )
        },

        maxPayload: Number(
            process.env.BXS_WS_MAX_PAYLOAD || 1048576
        )
    },

    /*
    ==========================================
    CORS
    ==========================================
    */

    cors: {
        enabled: true,

        origin:
            process.env.BXS_CORS || "*",

        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"
        ],

        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "X-API-Key"
        ],

        credentials:
            process.env.BXS_CORS_CREDENTIALS === "true"
    },

    /*
    ==========================================
    RATE LIMIT
    ==========================================
    */

    rateLimit: {
        enabled:
            process.env.BXS_RATE_ENABLED !== "false",

        window: Number(
            process.env.BXS_RATE_WINDOW || 60000
        ),

        max: Number(
            process.env.BXS_RATE_MAX || 1000
        ),

        standardHeaders: true,

        legacyHeaders: false
    },

    /*
    ==========================================
    COMPRESSION
    ==========================================
    */

    compression: {
        enabled:
            process.env.BXS_COMPRESSION !== "false",

        threshold: Number(
            process.env.BXS_COMPRESSION_THRESHOLD || 1024
        )
    },

    /*
    ==========================================
    LOGGING
    ==========================================
    */

    logging: {
        enabled:
            process.env.BXS_LOGGING !== "false",

        level:
            process.env.BXS_LOG_LEVEL || "info",

        requestLogging:
            process.env.BXS_REQUEST_LOGGING !== "false",

        errorLogging: true
    },

    /*
    ==========================================
    GRACEFUL SHUTDOWN
    ==========================================
    */

    shutdown: {
        enabled: true,

        timeout: Number(
            process.env.BXS_SHUTDOWN_TIMEOUT || 15000
        )
    },

    /*
    ==========================================
    HEALTH CHECK
    ==========================================
    */

    health: {
        enabled: true,

        path:
            process.env.BXS_HEALTH_PATH || "/health"
    }
};

/*
==========================================
CONFIGURATION VALIDATION
==========================================
*/

function validateServerConfig(config) {
    const validProtocols = ["http", "https"];

    if (!config.host || typeof config.host !== "string") {
        throw new Error("Invalid BXS server host");
    }

    if (
        !Number.isInteger(config.port) ||
        config.port < 1 ||
        config.port > 65535
    ) {
        throw new Error("Invalid BXS server port");
    }

    if (!validProtocols.includes(config.protocol)) {
        throw new Error("Invalid BXS server protocol");
    }

    if (config.https.enabled && config.protocol !== "https") {
        throw new Error("HTTPS is enabled but server protocol is not https");
    }

    if (
        config.https.enabled &&
        (!config.https.key || !config.https.cert)
    ) {
        throw new Error("HTTPS requires a key and certificate");
    }

    if (
        !Number.isInteger(config.request.timeout) ||
        config.request.timeout < 1
    ) {
        throw new Error("Invalid request timeout");
    }

    if (
        !Number.isInteger(config.request.headersTimeout) ||
        config.request.headersTimeout < 1
    ) {
        throw new Error("Invalid headers timeout");
    }

    if (
        !Number.isInteger(config.websocket.port) ||
        config.websocket.port < 1 ||
        config.websocket.port > 65535
    ) {
        throw new Error("Invalid WebSocket port");
    }

    if (config.request.headersTimeout < config.request.timeout) {
        throw new Error("Headers timeout must be greater than or equal to request timeout");
    }

    if (
        !Number.isSafeInteger(config.websocket.maxPayload) ||
        config.websocket.maxPayload < 1
    ) {
        throw new Error("Invalid WebSocket maxPayload");
    }

    if (
        !Number.isInteger(config.websocket.heartbeat.interval) ||
        config.websocket.heartbeat.interval < 1
    ) {
        throw new Error("Invalid WebSocket heartbeat interval");
    }

    if (
        !Number.isInteger(config.rateLimit.window) ||
        config.rateLimit.window < 1 ||
        !Number.isInteger(config.rateLimit.max) ||
        config.rateLimit.max < 1
    ) {
        throw new Error("Invalid server rate limit configuration");
    }

    if (
        config.cors.enabled &&
        (!config.cors.origin || (config.cors.credentials && config.cors.origin === "*"))
    ) {
        throw new Error(
            "CORS requires an explicit origin when credentials are enabled"
        );
    }

    if (
        !Number.isInteger(config.shutdown.timeout) ||
        config.shutdown.timeout < 1
    ) {
        throw new Error("Invalid shutdown timeout");
    }

    return true;
}

validateServerConfig(server);

module.exports = server;
