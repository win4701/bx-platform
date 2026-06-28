"use strict";

/*
====================================================
BXS NETWORK
WALLET CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "3.0.0",

    ENABLED: true,

    AUTO_START: true,

    NETWORK: "mainnet",

    /*
    ====================================================
    WALLET
    ====================================================
    */

    WALLET: {

        NAME: "BXS Wallet",

        SYMBOL: "BX",

        DECIMALS: 12,

        ADDRESS_PREFIX: "BXS",

        DEFAULT_ACCOUNT_NAME: "Account 1",

        AUTO_LOCK: true,

        AUTO_LOCK_TIMEOUT: 300000,

        AUTO_SAVE: true,

        AUTO_BACKUP: false

    },

    /*
    ====================================================
    HD WALLET
    ====================================================
    */

    HD: {

        ENABLED: true,

        PURPOSE: 44,

        COIN_TYPE: 7331,

        ACCOUNT: 0,

        CHANGE: 0,

        START_INDEX: 0,

        GAP_LIMIT: 20,

        DEFAULT_PATH:

            "m/44'/7331'/0'/0/0"

    },

    /*
    ====================================================
    MNEMONIC
    ====================================================
    */

    MNEMONIC: {

        ENABLED: true,

        WORDS: 24,

        LANGUAGE: "english",

        ENTROPY_BITS: 256,

        PASSPHRASE: false

    },

    /*
    ====================================================
    KEYSTORE
    ====================================================
    */

    KEYSTORE: {

        ENABLED: true,

        FORMAT: "json",

        CIPHER: "aes-256-gcm",

        KDF: "pbkdf2",

        ITERATIONS: 600000,

        KEY_LENGTH: 32,

        SALT_LENGTH: 32,

        IV_LENGTH: 16

    },

    /*
    ====================================================
    ENCRYPTION
    ====================================================
    */

    ENCRYPTION: {

        ALGORITHM: "aes-256-gcm",

        HASH: "sha256",

        RANDOM_BYTES: 32,

        TAG_LENGTH: 16

    },

    /*
    ====================================================
    SIGNING
    ====================================================
    */

    SIGNING: {

        ENABLED: true,

        ALGORITHM: "ed25519",

        HASH: "sha256",

        VERIFY_SIGNATURE: true

    },

    /*
    ====================================================
    ADDRESS
    ====================================================
    */

    ADDRESS: {

        PREFIX: "BXS",

        HASH: "ripemd160",

        CHECKSUM: "sha256",

        CHECKSUM_LENGTH: 8,

        CASE: "uppercase"

    },

    /*
    ====================================================
    RECOVERY
    ====================================================
    */

    RECOVERY: {

        ENABLED: true,

        ALLOW_PRIVATE_KEY: true,

        ALLOW_KEYSTORE: true,

        ALLOW_MNEMONIC: true,

        VERIFY_AFTER_RECOVERY: true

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

        MAX_ENTRIES: 10000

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

        BACKUP_INTERVAL: 86400000,

        ENCRYPT_STORAGE: true

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        ENABLED: true,

        RATE_LIMIT: 100,

        REQUEST_TIMEOUT: 30000

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        REQUIRE_PASSWORD: true,

        MIN_PASSWORD_LENGTH: 12,

        PASSWORD_COMPLEXITY: true,

        LOCK_AFTER_FAILURES: 5,

        LOCK_DURATION: 900000,

        WIPE_ON_TAMPER: false

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        MAX_ACCOUNTS: 1000,

        MAX_PARALLEL_SIGNING: 100,

        MEMORY_WARNING_MB: 512,

        MEMORY_CRITICAL_MB: 1024

    },

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    LOGGING: {

        ENABLED: true,

        LEVEL: "info",

        LOG_SIGNING: false,

        LOG_RECOVERY: true,

        LOG_SECURITY: true

    }

});
