"use strict";

/*
====================================================
BXS NETWORK
SERVER CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    SERVER
    ==========================================
    */

    host:

        process.env.BXS_HOST ||

        "0.0.0.0",

    port:

        Number(

            process.env.BXS_PORT ||

            3000

        ),

    protocol:

        process.env.BXS_PROTOCOL ||

        "http",

    /*
    ==========================================
    HTTPS
    ==========================================
    */

    https: {

        enabled:

            process.env.BXS_HTTPS ===

            "true",

        key:

            process.env.BXS_SSL_KEY ||

            "./certs/server.key",

        cert:

            process.env.BXS_SSL_CERT ||

            "./certs/server.crt"

    },

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    request: {

        timeout:

            Number(

                process.env.BXS_REQUEST_TIMEOUT ||

                30000

            ),

        limit:

            process.env.BXS_REQUEST_LIMIT ||

            "20mb"

    },

    /*
    ==========================================
    WEBSOCKET
    ==========================================
    */

    websocket: {

        enabled: true,

        path:

            process.env.BXS_WS_PATH ||

            "/ws"

    },

    /*
    ==========================================
    CORS
    ==========================================
    */

    cors: {

        enabled: true,

        origin:

            process.env.BXS_CORS ||

            "*"

    },

    /*
    ==========================================
    RATE LIMIT
    ==========================================
    */

    rateLimit: {

        enabled: true,

        window:

            Number(

                process.env.BXS_RATE_WINDOW ||

                60000

            ),

        max:

            Number(

                process.env.BXS_RATE_MAX ||

                1000

            )

    },

    /*
    ==========================================
    COMPRESSION
    ==========================================
    */

    compression: {

        enabled: true

    },

    /*
    ==========================================
    LOGGING
    ==========================================
    */

    logging: {

        enabled: true,

        level:

            process.env.BXS_LOG_LEVEL ||

            "info"

    }

};
