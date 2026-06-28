"use strict";

/*
====================================================
BXS NETWORK
MONITORING CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "3.0.0",

    ENABLED: true,

    AUTO_START: true,

    NODE_ROLE: "MONITOR",

    /*
    ====================================================
    MONITOR
    ====================================================
    */

    MONITOR: {

        ENABLED: true,

        AUTO_SCAN: true,

        SCAN_INTERVAL: 5000,

        PARALLEL_SCAN: true,

        VERIFY_HEALTH: true,

        VERIFY_SERVICES: true,

        HEALTH_TIMEOUT: 3000,

        RETRY_COUNT: 3,

        RETRY_DELAY: 1000

    },

    /*
    ====================================================
    METRICS
    ====================================================
    */

    METRICS: {

        ENABLED: true,

        COLLECTION_INTERVAL: 5000,

        STORE_HISTORY: true,

        HISTORY_LIMIT: 10000,

        EXPORT_JSON: true,

        CACHE_RESULTS: true,

        CACHE_TTL: 10000

    },

    /*
    ====================================================
    ALERTS
    ====================================================
    */

    ALERTS: {

        ENABLED: true,

        AUTO_RESOLVE: false,

        DEDUPLICATION: true,

        MAX_ACTIVE: 1000,

        RETENTION: 50000,

        NOTIFICATIONS: {

            CONSOLE: true,

            WEBHOOK: false,

            EMAIL: false,

            TELEGRAM: false,

            DISCORD: false

        }

    },

    /*
    ====================================================
    ALERT THRESHOLDS
    ====================================================
    */

    THRESHOLDS: {

        CPU_USAGE: 85,

        MEMORY_USAGE: 85,

        DISK_USAGE: 90,

        CACHE_USAGE: 90,

        MEMPOOL_SIZE: 50000,

        PENDING_TRANSACTIONS: 50000,

        BLOCK_TIME_MS: 10000,

        INDEXER_DELAY: 100,

        FAILED_BLOCKS: 5,

        FAILED_VALIDATORS: 5,

        BRIDGE_FAILURES: 3,

        SECURITY_SCORE: 70,

        TREASURY_WITHDRAWALS: 100,

        API_ERROR_RATE: 5

    },

    /*
    ====================================================
    DASHBOARD
    ====================================================
    */

    DASHBOARD: {

        ENABLED: true,

        AUTO_REFRESH: true,

        REFRESH_INTERVAL: 3000,

        KEEP_HISTORY: true,

        MAX_HISTORY: 1000,

        EXPORT_ENABLED: true

    },

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    LOGGING: {

        ENABLED: true,

        LEVEL: "info",

        STORE_ALERTS: true,

        STORE_METRICS: true,

        STORE_EVENTS: true,

        MAX_LOGS: 100000

    },

    /*
    ====================================================
    CACHE
    ====================================================
    */

    CACHE: {

        ENABLED: true,

        TTL: 30000,

        MAX_ENTRIES: 5000,

        AUTO_CLEANUP: true,

        CLEANUP_INTERVAL: 60000

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        ENABLED: true,

        CPU_WARNING: 80,

        CPU_CRITICAL: 95,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048,

        EVENT_LOOP_WARNING_MS: 100,

        EVENT_LOOP_CRITICAL_MS: 500

    },

    /*
    ====================================================
    SERVICES
    ====================================================
    */

    SERVICES: {

        BLOCKCHAIN: true,

        VALIDATOR: true,

        WALLET: true,

        TREASURY: true,

        BRIDGE: true,

        INDEXER: true,

        SECURITY: true,

        CACHE: true,

        API: true,

        EXPLORER: true

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        VERIFY_HEALTH_REPORTS: true,

        VERIFY_METRICS: true,

        VERIFY_ALERTS: true,

        HASH_REPORTS: true,

        STRICT_MODE: true

    }

});
