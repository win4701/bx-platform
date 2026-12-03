"use strict";

/*
====================================================
BXS NETWORK
SECURITY CONFIGURATION
Version: 4.2.0
====================================================
*/

module.exports = Object.freeze({

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    NETWORK: Object.freeze({

        NAME: "BXS Mainnet",

        SECURITY_VERSION: "4.2.0",

        MODE: "PRODUCTION",

        ENVIRONMENT: process.env.NODE_ENV || "production"

    }),

    /*
    ==========================================
    THREAT ENGINE
    ==========================================
    */

    THREATS: Object.freeze({

        MAX_RISK_SCORE: 100,

        AUTO_BLOCK_THRESHOLD: 80,

        CRITICAL_THRESHOLD: 95,

        ENABLE_REALTIME_DETECTION: true,

        MAX_HISTORY: 10000,

        MAX_FINDINGS_PER_ANALYSIS: 100,

        SCORE_DECAY_ENABLED: false,

        SCORE_DECAY_INTERVAL_MS: 60000

    }),

    /*
    ==========================================
    FLOOD / DDOS PROTECTION
    ==========================================
    */

    FLOOD: Object.freeze({

        MAX_REQUESTS_PER_MINUTE: 300,

        MAX_REQUESTS_PER_IP: 1000,

        WINDOW_MS: 60000,

        BAN_DURATION_MS: 60 * 60 * 1000,

        MAX_TRACKED_IPS: 50000,

        CLEANUP_INTERVAL_MS: 300000

    }),

    /*
    ==========================================
    AUTHENTICATION
    ==========================================
    */

    AUTH: Object.freeze({

        MAX_FAILED_LOGINS: 5,

        LOCKOUT_MINUTES: 30,

        REQUIRE_2FA_ADMIN: true,

        REQUIRE_2FA_TREASURY: true,

        MAX_TRACKED_ACCOUNTS: 50000,

        RESET_FAILED_ATTEMPTS_ON_SUCCESS: true

    }),

    /*
    ==========================================
    TREASURY PROTECTION
    ==========================================
    */

    TREASURY: Object.freeze({

        REQUIRE_MULTISIG: true,

        MIN_SIGNERS: 3,

        MAX_DAILY_WITHDRAWAL: "1000000000000",

        EMERGENCY_FREEZE: true,

        REQUIRE_WITHDRAWAL_AUDIT: true,

        REQUIRE_APPROVAL_FOR_LARGE_TRANSFERS: true

    }),

    /*
    ==========================================
    VALIDATOR PROTECTION
    ==========================================
    */

    VALIDATORS: Object.freeze({

        MAX_VALIDATOR_FAILURES: 20,

        AUTO_SUSPEND: true,

        MIN_UPTIME_PERCENT: 95,

        FAILURE_WINDOW_MS: 3600000,

        REQUIRE_VALIDATOR_AUDIT: true

    }),

    /*
    ==========================================
    BRIDGE PROTECTION
    ==========================================
    */

    BRIDGE: Object.freeze({

        ENABLE_RISK_CHECKS: true,

        REQUIRE_CONFIRMATIONS: true,

        MAX_BRIDGE_AMOUNT: "500000000000",

        AUTO_PAUSE_ON_ATTACK: true,

        REQUIRE_BRIDGE_AUDIT: true,

        MIN_CONFIRMATIONS: 12

    }),

    /*
    ==========================================
    ANOMALY ENGINE
    ==========================================
    */

    ANOMALY: Object.freeze({

        ENABLED: true,

        SCORE_THRESHOLD: 70,

        HISTORY_WINDOW_HOURS: 24,

        MAX_HISTORY: 10000,

        BASELINE_MULTIPLIER: 3,

        ENABLE_ADAPTIVE_BASELINE: false,

        MIN_SAMPLES_FOR_ADAPTIVE_BASELINE: 100

    }),

    /*
    ==========================================
    INCIDENT MANAGEMENT
    ==========================================
    */

    INCIDENTS: Object.freeze({

        AUTO_CREATE: true,

        AUTO_ESCALATE: true,

        RETENTION_DAYS: 365,

        MAX_INCIDENTS: 50000,

        MAX_TIMELINE_EVENTS: 1000,

        CRITICAL_ALERTS: true,

        REQUIRE_RESOLUTION_DETAILS: true

    }),

    /*
    ==========================================
    KEY MANAGEMENT
    ==========================================
    */

    KEYS: Object.freeze({

        ROTATION_DAYS: 90,

        MIN_KEY_LENGTH: 32,

        ENCRYPTION: "AES-256-GCM",

        REQUIRE_BACKUP: true,

        MAX_SECRETS: 10000,

        ALLOW_INACTIVE_KEY_ACCESS: false,

        REQUIRE_KEY_AUDIT: true

    }),

    /*
    ==========================================
    BLACKLIST
    ==========================================
    */

    BLACKLIST: Object.freeze({

        ENABLED: true,

        AUTO_BLACKLIST: true,

        MAX_VIOLATIONS: 10,

        MAX_ENTRIES: 100000,

        DEFAULT_BAN_DURATION_MS: 3600000,

        PERMANENT_BAN_ON_CRITICAL: false

    }),

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    AUDIT: Object.freeze({

        ENABLED: true,

        RETENTION_DAYS: 730,

        LOG_SECURITY_EVENTS: true,

        LOG_KEY_ACCESS: true,

        LOG_ADMIN_ACTIONS: true,

        MAX_MEMORY_ENTRIES: 10000,

        REQUIRE_EVENT_TIMESTAMP: true

    }),

    /*
    ==========================================
    EMERGENCY MODE
    ==========================================
    */

    EMERGENCY: Object.freeze({

        ENABLED: true,

        AUTO_LOCK_NETWORK: true,

        AUTO_DISABLE_BRIDGE: true,

        AUTO_FREEZE_TREASURY: true,

        REQUIRE_MANUAL_RESTORE: true,

        RESTORE_REQUIRES_AUTHORIZATION: true

    }),

    /*
    ==========================================
    HEALTH CHECKS
    ==========================================
    */

    HEALTH: Object.freeze({

        CHECK_INTERVAL_MS: 30000,

        MAX_RESPONSE_TIME_MS: 5000,

        REQUIRE_ENGINE_STATUS: true,

        REPORT_COMPONENT_FAILURES: true

    })

});
