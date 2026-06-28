"use strict";

/*
====================================================
BXS NETWORK
EXPLORER CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "3.0.0",

    ENABLED: true,

    AUTO_START: true,

    NAME: "BXS Explorer",

    API_VERSION: "v1",

    /*
    ====================================================
    EXPLORER
    ====================================================
    */

    EXPLORER: {

        ENABLED: true,

        TITLE: "BXS Explorer",

        NETWORK: "mainnet",

        DEFAULT_LANGUAGE: "en",

        DEFAULT_THEME: "dark",

        AUTO_REFRESH: true,

        REFRESH_INTERVAL: 5000

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        ENABLED: true,

        HOST: "0.0.0.0",

        PORT: 8080,

        PREFIX: "/api",

        VERSION: "v1",

        REQUEST_TIMEOUT: 30000,

        RATE_LIMIT: 1000,

        BODY_LIMIT: "10mb",

        ENABLE_CORS: true,

        ENABLE_COMPRESSION: true

    },

    /*
    ====================================================
    SEARCH
    ====================================================
    */

    SEARCH: {

        ENABLED: true,

        CACHE_RESULTS: true,

        CACHE_TTL: 300000,

        MAX_RESULTS: 100,

        ENABLE_SUGGESTIONS: true,

        FUZZY_SEARCH: true

    },

    /*
    ====================================================
    PAGINATION
    ====================================================
    */

    PAGINATION: {

        DEFAULT_LIMIT: 25,

        MAX_LIMIT: 100,

        MAX_OFFSET: 100000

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
    BLOCKS
    ====================================================
    */

    BLOCKS: {

        ENABLED: true,

        LATEST_LIMIT: 20,

        INCLUDE_TRANSACTIONS: true,

        INCLUDE_REWARDS: true,

        INCLUDE_VALIDATOR: true

    },

    /*
    ====================================================
    TRANSACTIONS
    ====================================================
    */

    TRANSACTIONS: {

        ENABLED: true,

        LATEST_LIMIT: 50,

        INCLUDE_RECEIPTS: true,

        INCLUDE_EVENTS: true,

        INCLUDE_SIGNATURES: true

    },

    /*
    ====================================================
    WALLETS
    ====================================================
    */

    WALLETS: {

        ENABLED: true,

        SHOW_BALANCE: true,

        SHOW_TOKENS: true,

        SHOW_HISTORY: true,

        SHOW_STAKING: true,

        SHOW_NFTS: true

    },

    /*
    ====================================================
    VALIDATORS
    ====================================================
    */

    VALIDATORS: {

        ENABLED: true,

        SHOW_REWARDS: true,

        SHOW_STAKE: true,

        SHOW_UPTIME: true,

        SHOW_PERFORMANCE: true,

        TOP_VALIDATORS: 100

    },

    /*
    ====================================================
    STATISTICS
    ====================================================
    */

    STATISTICS: {

        ENABLED: true,

        AUTO_REFRESH: true,

        REFRESH_INTERVAL: 10000,

        CACHE_RESULTS: true

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        VERIFY_RESPONSES: true,

        SANITIZE_INPUT: true,

        ENABLE_HEALTH_ENDPOINT: true,

        HIDE_INTERNAL_ERRORS: true,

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

        LOG_REQUESTS: true,

        LOG_ERRORS: true,

        LOG_SEARCHES: true

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        ENABLED: true,

        MAX_CONCURRENT_REQUESTS: 1000,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048,

        REQUEST_QUEUE_LIMIT: 5000

    }

});
