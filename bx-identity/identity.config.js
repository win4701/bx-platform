"use strict";

/*
====================================================
BXS NETWORK
IDENTITY CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "3.0.0",

    ENABLED: true,

    AUTO_START: true,

    NETWORK: "mainnet",

    DID_PREFIX: "did:bxs",

    /*
    ====================================================
    IDENTITY
    ====================================================
    */

    IDENTITY: {

        ENABLED: true,

        AUTO_CREATE_PROFILE: true,

        AUTO_CREATE_DID: true,

        ALLOW_PROFILE_UPDATE: true,

        ALLOW_PROFILE_DELETE: false,

        REQUIRE_SIGNATURE: true,

        VERIFY_ADDRESS: true,

        MAX_METADATA_SIZE: 32768

    },

    /*
    ====================================================
    DID
    ====================================================
    */

    DID: {

        ENABLED: true,

        METHOD: "bxs",

        RESOLUTION: "local",

        HASH_ALGORITHM: "sha256",

        DEFAULT_KEY_TYPE:
            "Ed25519VerificationKey2020",

        DEFAULT_STATUS:
            "ACTIVE",

        MAX_SERVICES: 20,

        MAX_KEYS: 10,

        ALLOW_ROTATION: true,

        CACHE_TTL: 300000

    },

    /*
    ====================================================
    PROFILE
    ====================================================
    */

    PROFILE: {

        ENABLED: true,

        USERNAME_REQUIRED: false,

        UNIQUE_USERNAME: true,

        DISPLAY_NAME_LIMIT: 64,

        BIO_LIMIT: 1024,

        WEBSITE_LIMIT: 256,

        SOCIAL_LIMIT: 20,

        AVATAR_LIMIT: 1024,

        VERIFY_PROFILE_HASH: true

    },

    /*
    ====================================================
    CREDENTIALS
    ====================================================
    */

    CREDENTIALS: {

        ENABLED: true,

        HASH_ALGORITHM: "sha256",

        VERIFY_SIGNATURES: true,

        DEFAULT_EXPIRATION: 31536000000,

        ALLOW_REVOCATION: true,

        MAX_CREDENTIALS_PER_IDENTITY: 1000,

        TYPES: [

            "GENERAL",

            "VALIDATOR",

            "DEVELOPER",

            "TREASURY",

            "BRIDGE",

            "ORGANIZATION",

            "AUDITOR"

        ]

    },

    /*
    ====================================================
    PERMISSIONS
    ====================================================
    */

    PERMISSIONS: {

        ENABLED: true,

        STRICT_MODE: true,

        DEFAULT_ROLE: "USER",

        ADMIN_ROLE: "ADMIN",

        ROOT_PERMISSION: "*",

        ALLOW_CUSTOM_ROLES: true,

        VERIFY_PERMISSIONS: true

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        REQUIRE_SIGNED_REQUESTS: true,

        VERIFY_PUBLIC_KEYS: true,

        VERIFY_DID_DOCUMENTS: true,

        VERIFY_CREDENTIALS: true,

        VERIFY_PROFILE: true,

        AUTO_REVOKE_INVALID: true,

        HASH_DOCUMENTS: true,

        ENCRYPT_SENSITIVE_DATA: false

    },

    /*
    ====================================================
    STORAGE
    ====================================================
    */

    STORAGE: {

        ENABLED: true,

        PERSIST_DOCUMENTS: true,

        PERSIST_PROFILES: true,

        PERSIST_CREDENTIALS: true,

        PERSIST_PERMISSIONS: true,

        AUTO_SAVE: true,

        SAVE_INTERVAL: 30000,

        BACKUP_ENABLED: true,

        BACKUP_INTERVAL: 86400000

    },

    /*
    ====================================================
    CACHE
    ====================================================
    */

    CACHE: {

        ENABLED: true,

        TTL: 300000,

        MAX_ENTRIES: 50000,

        AUTO_CLEANUP: true,

        CLEANUP_INTERVAL: 60000

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        ENABLED: true,

        RATE_LIMIT: 1000,

        DEFAULT_PAGE_SIZE: 25,

        MAX_PAGE_SIZE: 100,

        CACHE_RESPONSES: true

    },

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    LOGGING: {

        ENABLED: true,

        LEVEL: "info",

        LOG_DID_EVENTS: true,

        LOG_PROFILE_EVENTS: true,

        LOG_CREDENTIAL_EVENTS: true,

        LOG_PERMISSION_EVENTS: true,

        LOG_SECURITY_EVENTS: true

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        ENABLED: true,

        MAX_CONCURRENT_OPERATIONS: 1000,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048,

        GC_INTERVAL: 300000

    }

});
