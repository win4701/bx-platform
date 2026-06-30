"use strict";

/*
====================================================
BXS NETWORK
SECURITY CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    AUTHENTICATION
    ==========================================
    */

    authentication: {

        enabled: true,

        jwt:

            process.env.BXS_JWT ===

            "true",

        apiKey:

            process.env.BXS_API_KEY ===

            "true"

    },

    /*
    ==========================================
    AUTHORIZATION
    ==========================================
    */

    authorization: {

        enabled: true,

        role:

            process.env.BXS_ROLE ||

            "user"

    },

    /*
    ==========================================
    ENCRYPTION
    ==========================================
    */

    encryption: {

        algorithm:

            process.env.BXS_ENCRYPTION ||

            "aes-256-gcm",

        key:

            process.env.BXS_ENCRYPTION_KEY ||

            null

    },

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash: {

        algorithm:

            process.env.BXS_HASH ||

            "sha256"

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
    HEADERS
    ==========================================
    */

    headers: {

        poweredBy: false,

        frameOptions: "DENY",

        contentTypeOptions: "nosniff"

    },

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    audit: {

        enabled: true,

        logFailures: true

    }

};
