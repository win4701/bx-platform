"use strict";

/*
====================================================
BXS NETWORK
BRIDGE CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "3.0.0",

    NAME: "BXS Bridge",

    ENABLED: true,

    AUTO_START: true,

    NETWORK: "mainnet",

    /*
    ====================================================
    BRIDGE
    ====================================================
    */

    BRIDGE: {

        ID: "bxs-bridge",

        MODE: "production",

        MAX_CONCURRENT_TRANSFERS: 1000,

        AUTO_FINALIZE: true,

        VERIFY_PROOFS: true

    },

    /*
    ====================================================
    TRANSFERS
    ====================================================
    */

    TRANSFERS: {

        MIN_AMOUNT: "1",

        MAX_AMOUNT: "1000000000000000000",

        DEFAULT_CONFIRMATIONS: 12,

        TRANSFER_TIMEOUT: 3600000,

        RETRY_LIMIT: 5

    },

    /*
    ====================================================
    RELAYER
    ====================================================
    */

    RELAYER: {

        ENABLED: true,

        WORKERS: 4,

        QUEUE_SIZE: 10000,

        RETRY_INTERVAL: 10000,

        HEARTBEAT_INTERVAL: 30000,

        MAX_RETRIES: 5

    },

    /*
    ====================================================
    VALIDATORS
    ====================================================
    */

    VALIDATORS: {

        ENABLED: true,

        MIN_SIGNATURES: 3,

        MAX_VALIDATORS: 100,

        SLASH_ON_DOUBLE_SIGN: true,

        SLASH_ON_INVALID_PROOF: true

    },

    /*
    ====================================================
    PROOFS
    ====================================================
    */

    PROOFS: {

        ENABLED: true,

        HASH_ALGORITHM: "sha256",

        VERIFY_SIGNATURES: true,

        VERIFY_MERKLE_ROOT: true,

        CACHE_PROOFS: true

    },

    /*
    ====================================================
    MESSAGES
    ====================================================
    */

    MESSAGES: {

        ENABLED: true,

        MAX_SIZE: 1048576,

        REPLAY_PROTECTION: true,

        MESSAGE_TIMEOUT: 600000,

        COMPRESS: false

    },

    /*
    ====================================================
    NETWORKS
    ====================================================
    */

    NETWORKS: {

        AUTO_CONNECT: true,

        HEALTH_CHECK_INTERVAL: 60000,

        CONNECTION_TIMEOUT: 30000,

        RECONNECT_INTERVAL: 15000

    },

    /*
    ====================================================
    ASSETS
    ====================================================
    */

    ASSETS: {

        ENABLED: true,

        ALLOW_NATIVE: true,

        ALLOW_WRAPPED: true,

        VERIFY_METADATA: true,

        DEFAULT_DECIMALS: 18

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        ENABLED: true,

        HOST: "0.0.0.0",

        PORT: 9090,

        PREFIX: "/api",

        VERSION: "v1",

        REQUEST_TIMEOUT: 30000,

        RATE_LIMIT: 1000,

        ENABLE_CORS: true

    },

    /*
    ====================================================
    CACHE
    ====================================================
    */

    CACHE: {

        ENABLED: true,

        DRIVER: "memory",

        TTL: 300000,

        MAX_ENTRIES: 50000,

        AUTO_CLEANUP: true,

        CLEANUP_INTERVAL: 60000

    },

    /*
    ====================================================
    STORAGE
    ====================================================
    */

    STORAGE: {

        AUTO_SAVE: true,

        SAVE_INTERVAL: 30000,

        BACKUP_ENABLED: true,

        BACKUP_INTERVAL: 86400000

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        VERIFY_SIGNATURES: true,

        VERIFY_NETWORK: true,

        VERIFY_RELAYER: true,

        ENABLE_RATE_LIMIT: true,

        BLOCK_REPLAY_ATTACKS: true,

        STRICT_MODE: true

    },

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    LOGGING: {

        ENABLED: true,

        LEVEL: "info",

        LOG_TRANSFERS: true,

        LOG_RELAYER: true,

        LOG_VALIDATORS: true,

        LOG_ERRORS: true

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        MAX_PARALLEL_RELAYS: 500,

        MAX_PARALLEL_PROOFS: 500,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048,

        REQUEST_QUEUE_LIMIT: 10000

    }

});
