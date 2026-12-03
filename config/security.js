
"use strict";

/*
====================================================
BXS NETWORK
SECURITY CONFIGURATION
Version: 4.2.0
====================================================
*/

const security = {
    version: "4.2.0",

    /*
    ==========================================
    AUTHENTICATION
    ==========================================
    */

    authentication: {
        enabled:
            process.env.BXS_AUTH_ENABLED !== "false",

        jwt:
            process.env.BXS_JWT === "true",

        apiKey:
            process.env.BXS_API_KEY === "true",

        session: {
            enabled: false,
            secure: true,
            httpOnly: true,
            sameSite: "strict"
        }
    },

    /*
    ==========================================
    AUTHORIZATION
    ==========================================
    */

    authorization: {
        enabled: true,

        role:
            process.env.BXS_ROLE || "user",

        defaultPermissions: [],

        enforceOwnership: true
    },

    /*
    ==========================================
    ENCRYPTION
    ==========================================
    */

    encryption: {
        algorithm:
            process.env.BXS_ENCRYPTION || "aes-256-gcm",

        key:
            process.env.BXS_ENCRYPTION_KEY || null,

        keyRotation: {
            enabled:
                process.env.BXS_KEY_ROTATION === "true",

            intervalDays: Number(
                process.env.BXS_KEY_ROTATION_DAYS || 90
            )
        }
    },

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash: {
        algorithm:
            process.env.BXS_HASH || "sha256",

        encoding: "hex"
    },

    /*
    ==========================================
    CORS
    ==========================================
    */

    cors: {
        enabled: true,

        origin:
            process.env.BXS_CORS || (process.env.NODE_ENV === "production" ? "" : "*"),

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
        enabled: true,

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
    SECURITY HEADERS
    ==========================================
    */

    headers: {
        poweredBy: false,

        frameOptions: "DENY",

        contentTypeOptions: "nosniff",

        referrerPolicy: "strict-origin-when-cross-origin",

        contentSecurityPolicy: {
            enabled:
                process.env.BXS_CSP_ENABLED === "true"
        },

        strictTransportSecurity: {
            enabled:
                process.env.BXS_HSTS_ENABLED === "true",

            maxAge: 31536000,

            includeSubDomains: true
        }
    },

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    audit: {
        enabled: true,

        logFailures: true,

        logAuthentication: true,

        logAuthorization: true,

        logAdminActions: true,

        redactFields: [
            "password",
            "token",
            "authorization",
            "apiKey",
            "secret",
            "encryptionKey"
        ]
    },

    /*
    ==========================================
    REQUEST SECURITY
    ==========================================
    */

    request: {
        maxBodySize:
            process.env.BXS_SECURITY_BODY_LIMIT || "20mb",

        rejectUnknownContentTypes: false,

        preventParameterPollution: true
    }
};

/*
==========================================
CONFIGURATION VALIDATION
==========================================
*/

function validateSecurityConfig(config) {
    const supportedEncryption = [
        "aes-256-gcm"
    ];

    const supportedHash = [
        "sha256",
        "sha384",
        "sha512"
    ];

    if (
        !supportedEncryption.includes(
            config.encryption.algorithm
        )
    ) {
        throw new Error(
            "Unsupported BXS encryption algorithm"
        );
    }

    if (
        !supportedHash.includes(config.hash.algorithm)
    ) {
        throw new Error(
            "Unsupported BXS hash algorithm"
        );
    }

    if (
        !Number.isInteger(config.rateLimit.window) ||
        config.rateLimit.window < 1
    ) {
        throw new Error(
            "Invalid BXS rate limit window"
        );
    }

    if (
        !Number.isInteger(config.rateLimit.max) ||
        config.rateLimit.max < 1
    ) {
        throw new Error(
            "Invalid BXS rate limit maximum"
        );
    }

    if (
        !Number.isInteger(
            config.encryption.keyRotation.intervalDays
        ) ||
        config.encryption.keyRotation.intervalDays < 1
    ) {
        throw new Error(
            "Invalid encryption key rotation interval"
        );
    }

    if (
        config.cors.enabled &&
        (!config.cors.origin || (config.cors.credentials && config.cors.origin === "*"))
    ) {
        throw new Error(
            "CORS requires an explicit origin when credentials are enabled or in production"
        );
    }

    if (
        config.authentication.session.enabled &&
        (!config.authentication.session.httpOnly || !config.authentication.session.secure)
    ) {
        throw new Error("Secure sessions must use httpOnly and secure cookies");
    }

    if (
        config.encryption.key !== null &&
        typeof config.encryption.key !== "string"
    ) {
        throw new Error("Invalid encryption key configuration");
    }

    if (
        config.encryption.keyRotation.enabled &&
        (!Number.isInteger(config.encryption.keyRotation.intervalDays) ||
         config.encryption.keyRotation.intervalDays < 1)
    ) {
        throw new Error("Invalid encryption key rotation interval");
    }

    return true;
}

validateSecurityConfig(security);

module.exports = security;
