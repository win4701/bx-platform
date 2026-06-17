"use strict";

/*
====================================================
BXS NETWORK
SECURITY CONFIGURATION
Version: 1.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    CORE
    ==========================================
    */

    NETWORK: {

        NAME: "BXS Mainnet",

        SECURITY_VERSION: "1.0.0",

        MODE: "PRODUCTION"

    },

    /*
    ==========================================
    THREAT ENGINE
    ==========================================
    */

    THREATS: {

        MAX_RISK_SCORE: 100,

        AUTO_BLOCK_THRESHOLD: 80,

        CRITICAL_THRESHOLD: 95,

        ENABLE_REALTIME_DETECTION: true

    },

    /*
    ==========================================
    FLOOD / DDOS
    ==========================================
    */

    FLOOD: {

        MAX_REQUESTS_PER_MINUTE: 300,

        MAX_REQUESTS_PER_IP: 1000,

        BAN_DURATION_MS:
            60 * 60 * 1000

    },

    /*
    ==========================================
    AUTHENTICATION
    ==========================================
    */

    AUTH: {

        MAX_FAILED_LOGINS: 5,

        LOCKOUT_MINUTES: 30,

        REQUIRE_2FA_ADMIN: true,

        REQUIRE_2FA_TREASURY: true

    },

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    TREASURY: {

        REQUIRE_MULTISIG: true,

        MIN_SIGNERS: 3,

        MAX_DAILY_WITHDRAWAL:
            "1000000000000",

        EMERGENCY_FREEZE: true

    },

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    VALIDATORS: {

        MAX_VALIDATOR_FAILURES: 20,

        AUTO_SUSPEND: true,

        MIN_UPTIME_PERCENT: 95

    },

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    BRIDGE: {

        ENABLE_RISK_CHECKS: true,

        REQUIRE_CONFIRMATIONS: true,

        MAX_BRIDGE_AMOUNT:
            "500000000000",

        AUTO_PAUSE_ON_ATTACK: true

    },

    /*
    ==========================================
    ANOMALY ENGINE
    ==========================================
    */

    ANOMALY: {

        ENABLED: true,

        SCORE_THRESHOLD: 70,

        HISTORY_WINDOW_HOURS: 24

    },

    /*
    ==========================================
    INCIDENTS
    ==========================================
    */

    INCIDENTS: {

        AUTO_CREATE: true,

        AUTO_ESCALATE: true,

        RETENTION_DAYS: 365,

        CRITICAL_ALERTS: true

    },

    /*
    ==========================================
    KEY MANAGER
    ==========================================
    */

    KEYS: {

        ROTATION_DAYS: 90,

        MIN_KEY_LENGTH: 32,

        ENCRYPTION:
            "AES-256-GCM",

        REQUIRE_BACKUP: true

    },

    /*
    ==========================================
    BLACKLIST
    ==========================================
    */

    BLACKLIST: {

        ENABLED: true,

        AUTO_BLACKLIST: true,

        MAX_VIOLATIONS: 10

    },

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    AUDIT: {

        ENABLED: true,

        RETENTION_DAYS: 730,

        LOG_SECURITY_EVENTS: true,

        LOG_KEY_ACCESS: true,

        LOG_ADMIN_ACTIONS: true

    },

    /*
    ==========================================
    EMERGENCY MODE
    ==========================================
    */

    EMERGENCY: {

        ENABLED: true,

        AUTO_LOCK_NETWORK: true,

        AUTO_DISABLE_BRIDGE: true,

        AUTO_FREEZE_TREASURY: true

    },

    /*
    ==========================================
    HEALTH CHECKS
    ==========================================
    */

    HEALTH: {

        CHECK_INTERVAL_MS: 30000,

        MAX_RESPONSE_TIME_MS: 5000

    }

};
