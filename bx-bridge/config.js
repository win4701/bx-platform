"use strict";

/*
==================================================
BXS NETWORK
BRIDGE CONFIGURATION
Version: 5.0.0
==================================================
*/

module.exports = {

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    NETWORK: {

        NAME:
            "BXS Bridge",

        VERSION:
            "5.0.0",

        ENABLED:
            true

    },

    /*
    ==========================================
    SUPPORTED CHAINS
    ==========================================
    */

    NETWORKS: [

        "BXS",

        "BTC",

        "ETH",

        "BNB",

        "DOGE",

        "TRON"

    ],

    /*
    ==========================================
    SUPPORTED ASSETS
    ==========================================
    */

    ASSETS: [

        "BX",

        "BXC",

        "USDC",

        "WBTC",

        "WETH"

    ],

    /*
    ==========================================
    FEES
    ==========================================
    */

    FEES: {

        DEFAULT:
            0.001,

        BX:
            0.0005,

        BXC:
            0.0005,

        USDC:
            0.001

    },

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    CONFIRMATIONS: {

        BXS: 6,

        BTC: 3,

        ETH: 12,

        BNB: 15,

        DOGE: 12,

        TRON: 20

    },

    /*
    ==========================================
    LIMITS
    ==========================================
    */

    LIMITS: {

        MIN_TRANSFER:
            0.0001,

        MAX_TRANSFER:
            1000000,

        MAX_DAILY_VOLUME:
            10000000

    },

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    SECURITY: {

        MAX_RISK_SCORE:
            80,

        CACHE_TTL:
            3600000,

        ENABLE_BLACKLIST:
            true,

        ENABLE_WHITELIST:
            true

    },

    /*
    ==========================================
    STATUS
    ==========================================
    */

    STATUS: {

        PENDING:
            "PENDING",

        PROCESSING:
            "PROCESSING",

        CONFIRMED:
            "CONFIRMED",

        COMPLETED:
            "COMPLETED",

        FAILED:
            "FAILED",

        CANCELLED:
            "CANCELLED"

    },

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    HEALTH: {

        CHECK_INTERVAL:
            30000,

        ADAPTER_TIMEOUT:
            15000

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    STORAGE: {

        CLEANUP_DAYS:
            30,

        FAILED_RETENTION_DAYS:
            90

    },

    /*
    ==========================================
    ADAPTERS
    ==========================================
    */

    ADAPTERS: {

        BTC: {

            ENABLED: true

        },

        ETH: {

            ENABLED: true

        },

        BNB: {

            ENABLED: true

        },

        DOGE: {

            ENABLED: true

        },

        TRON: {

            ENABLED: true

        }

    }

};
