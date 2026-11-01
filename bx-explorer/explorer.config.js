
"use strict";

/*
====================================================
BXS NETWORK
EXPLORER CONFIGURATION
Version: 4.2.0
====================================================

Features:
- Backward-compatible configuration
- Configuration validation
- Deep freeze
- Custom configuration factory
- Safe pagination limits
- API and security settings
- Cache and performance controls
- Environment-aware defaults

====================================================
*/

const VERSION = "4.2.0";

/*
====================================================
DEFAULT CONFIGURATION
====================================================
*/

const DEFAULT_CONFIG = {

    VERSION,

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

        REFRESH_INTERVAL: 5000,

        MAX_REFRESH_INTERVAL: 300000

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

        ENABLE_COMPRESSION: true,

        TRUST_PROXY: false,

        MAX_CONCURRENT_REQUESTS: 1000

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

        FUZZY_SEARCH: true,

        MIN_QUERY_LENGTH: 1,

        MAX_QUERY_LENGTH: 512

    },

    /*
    ====================================================
    PAGINATION
    ====================================================
    */

    PAGINATION: {

        DEFAULT_LIMIT: 25,

        MAX_LIMIT: 100,

        MAX_OFFSET: 100000,

        MAX_RANGE: 500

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

        CLEANUP_INTERVAL: 60000,

        CACHE_NULL_VALUES: false,

        KEY_PREFIX: "bxs:explorer:"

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

        INCLUDE_VALIDATOR: true,

        CACHE_ENABLED: true,

        CACHE_TTL: 300000,

        MAX_RANGE: 500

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

        INCLUDE_SIGNATURES: true,

        CACHE_ENABLED: true,

        CACHE_TTL: 30000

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

        SHOW_NFTS: true,

        CACHE_ENABLED: true,

        CACHE_TTL: 30000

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

        TOP_VALIDATORS: 100,

        CACHE_ENABLED: true,

        CACHE_TTL: 60000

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

        CACHE_RESULTS: true,

        CACHE_TTL: 10000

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

        STRICT_MODE: true,

        MAX_QUERY_LENGTH: 512,

        MAX_ADDRESS_LENGTH: 256,

        MAX_HASH_LENGTH: 256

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

        LOG_SEARCHES: true,

        LOG_HEALTH_CHECKS: false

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

        REQUEST_QUEUE_LIMIT: 5000,

        REQUEST_TIMEOUT: 30000

    }

};

/*
====================================================
CONFIGURATION UTILITIES
====================================================
*/

function isPlainObject(value) {

    if (
        value === null ||
        typeof value !== "object"
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function cloneValue(value) {

    if (Array.isArray(value)) {

        return value.map(cloneValue);
    }

    if (isPlainObject(value)) {

        const result = {};

        for (const [key, item] of Object.entries(value)) {

            result[key] = cloneValue(item);
        }

        return result;
    }

    return value;
}

function deepFreeze(value) {

    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    Object.freeze(value);

    for (const key of Object.keys(value)) {

        deepFreeze(value[key]);
    }

    return value;
}

/*
====================================================
CONFIGURATION MERGE
====================================================
*/

function mergeConfig(base, override, path = "config") {

    if (!isPlainObject(override)) {

        throw new TypeError(
            `${path} must be a plain object`
        );
    }

    const result = cloneValue(base);

    for (const [key, value] of Object.entries(override)) {

        if (
            key === "__proto__" ||
            key === "prototype" ||
            key === "constructor"
        ) {
            throw new TypeError(
                `Forbidden configuration key: ${key}`
            );
        }

        if (
            !Object.prototype.hasOwnProperty.call(base, key)
        ) {
            throw new Error(
                `Unknown configuration option: ${path}.${key}`
            );
        }

        if (
            isPlainObject(base[key]) &&
            isPlainObject(value)
        ) {

            result[key] = mergeConfig(
                base[key],
                value,
                `${path}.${key}`
            );

            continue;
        }

        if (
            isPlainObject(base[key]) ||
            isPlainObject(value)
        ) {
            throw new TypeError(
                `Invalid configuration type: ${path}.${key}`
            );
        }

        result[key] = cloneValue(value);
    }

    return result;
}

/*
====================================================
VALIDATION HELPERS
====================================================
*/

function requireBoolean(value, name) {

    if (typeof value !== "boolean") {

        throw new TypeError(
            `${name} must be a boolean`
        );
    }
}

function requireInteger(
    value,
    name,
    minimum = 1,
    maximum = Number.MAX_SAFE_INTEGER
) {

    if (
        !Number.isSafeInteger(value) ||
        value < minimum ||
        value > maximum
    ) {

        throw new RangeError(
            `${name} must be an integer between ${minimum} and ${maximum}`
        );
    }
}

function requireString(value, name, maximum = 256) {

    if (
        typeof value !== "string" ||
        value.trim().length === 0 ||
        value.length > maximum ||
        /[\u0000-\u001F\u007F]/.test(value)
    ) {

        throw new TypeError(
            `${name} must be a valid non-empty string`
        );
    }
}

function validateConfig(config) {

    /*
    ====================================================
    GLOBAL
    ====================================================
    */

    requireBoolean(config.ENABLED, "ENABLED");
    requireBoolean(config.AUTO_START, "AUTO_START");

    requireString(config.NAME, "NAME");
    requireString(config.API_VERSION, "API_VERSION");

    /*
    ====================================================
    EXPLORER
    ====================================================
    */

    requireBoolean(
        config.EXPLORER.ENABLED,
        "EXPLORER.ENABLED"
    );

    requireBoolean(
        config.EXPLORER.AUTO_REFRESH,
        "EXPLORER.AUTO_REFRESH"
    );

    requireString(
        config.EXPLORER.TITLE,
        "EXPLORER.TITLE"
    );

    requireString(
        config.EXPLORER.NETWORK,
        "EXPLORER.NETWORK"
    );

    requireString(
        config.EXPLORER.DEFAULT_LANGUAGE,
        "EXPLORER.DEFAULT_LANGUAGE"
    );

    requireString(
        config.EXPLORER.DEFAULT_THEME,
        "EXPLORER.DEFAULT_THEME"
    );

    requireInteger(
        config.EXPLORER.REFRESH_INTERVAL,
        "EXPLORER.REFRESH_INTERVAL",
        1000,
        config.EXPLORER.MAX_REFRESH_INTERVAL
    );

    requireInteger(
        config.EXPLORER.MAX_REFRESH_INTERVAL,
        "EXPLORER.MAX_REFRESH_INTERVAL",
        1000
    );

    /*
    ====================================================
    API
    ====================================================
    */

    requireBoolean(config.API.ENABLED, "API.ENABLED");
    requireBoolean(config.API.ENABLE_CORS, "API.ENABLE_CORS");
    requireBoolean(
        config.API.ENABLE_COMPRESSION,
        "API.ENABLE_COMPRESSION"
    );

    requireBoolean(
        config.API.TRUST_PROXY,
        "API.TRUST_PROXY"
    );

    requireString(config.API.HOST, "API.HOST");
    requireString(config.API.PREFIX, "API.PREFIX");
    requireString(config.API.VERSION, "API.VERSION");
    requireString(config.API.BODY_LIMIT, "API.BODY_LIMIT");

    if (
        !config.API.PREFIX.startsWith("/") ||
        config.API.PREFIX.includes("?") ||
        config.API.PREFIX.includes("#")
    ) {
        throw new Error(
            "API.PREFIX must be a valid absolute path prefix"
        );
    }

    requireInteger(
        config.API.PORT,
        "API.PORT",
        1,
        65535
    );

    requireInteger(
        config.API.REQUEST_TIMEOUT,
        "API.REQUEST_TIMEOUT",
        100
    );

    requireInteger(
        config.API.RATE_LIMIT,
        "API.RATE_LIMIT",
        1
    );

    requireInteger(
        config.API.MAX_CONCURRENT_REQUESTS,
        "API.MAX_CONCURRENT_REQUESTS",
        1
    );

    /*
    ====================================================
    SEARCH
    ====================================================
    */

    requireBoolean(
        config.SEARCH.ENABLED,
        "SEARCH.ENABLED"
    );

    requireBoolean(
        config.SEARCH.CACHE_RESULTS,
        "SEARCH.CACHE_RESULTS"
    );

    requireBoolean(
        config.SEARCH.ENABLE_SUGGESTIONS,
        "SEARCH.ENABLE_SUGGESTIONS"
    );

    requireBoolean(
        config.SEARCH.FUZZY_SEARCH,
        "SEARCH.FUZZY_SEARCH"
    );

    requireInteger(
        config.SEARCH.CACHE_TTL,
        "SEARCH.CACHE_TTL",
        0
    );

    requireInteger(
        config.SEARCH.MAX_RESULTS,
        "SEARCH.MAX_RESULTS",
        1
    );

    requireInteger(
        config.SEARCH.MIN_QUERY_LENGTH,
        "SEARCH.MIN_QUERY_LENGTH",
        1
    );

    requireInteger(
        config.SEARCH.MAX_QUERY_LENGTH,
        "SEARCH.MAX_QUERY_LENGTH",
        config.SEARCH.MIN_QUERY_LENGTH
    );

    /*
    ====================================================
    PAGINATION
    ====================================================
    */

    requireInteger(
        config.PAGINATION.DEFAULT_LIMIT,
        "PAGINATION.DEFAULT_LIMIT",
        1
    );

    requireInteger(
        config.PAGINATION.MAX_LIMIT,
        "PAGINATION.MAX_LIMIT",
        1
    );

    requireInteger(
        config.PAGINATION.MAX_OFFSET,
        "PAGINATION.MAX_OFFSET",
        0
    );

    requireInteger(
        config.PAGINATION.MAX_RANGE,
        "PAGINATION.MAX_RANGE",
        1
    );

    if (
        config.PAGINATION.DEFAULT_LIMIT >
        config.PAGINATION.MAX_LIMIT
    ) {
        throw new RangeError(
            "PAGINATION.DEFAULT_LIMIT cannot exceed MAX_LIMIT"
        );
    }

    /*
    ====================================================
    CACHE
    ====================================================
    */

    requireBoolean(config.CACHE.ENABLED, "CACHE.ENABLED");

    requireBoolean(
        config.CACHE.AUTO_CLEANUP,
        "CACHE.AUTO_CLEANUP"
    );

    requireBoolean(
        config.CACHE.CACHE_NULL_VALUES,
        "CACHE.CACHE_NULL_VALUES"
    );

    requireString(
        config.CACHE.DRIVER,
        "CACHE.DRIVER"
    );

    requireString(
        config.CACHE.KEY_PREFIX,
        "CACHE.KEY_PREFIX"
    );

    requireInteger(
        config.CACHE.TTL,
        "CACHE.TTL",
        0
    );

    requireInteger(
        config.CACHE.MAX_ENTRIES,
        "CACHE.MAX_ENTRIES",
        1
    );

    requireInteger(
        config.CACHE.CLEANUP_INTERVAL,
        "CACHE.CLEANUP_INTERVAL",
        1000
    );

    /*
    ====================================================
    MODULES
    ====================================================
    */

    const moduleSections = [
        "BLOCKS",
        "TRANSACTIONS",
        "WALLETS",
        "VALIDATORS",
        "STATISTICS"
    ];

    for (const section of moduleSections) {

        requireBoolean(
            config[section].ENABLED,
            `${section}.ENABLED`
        );
    }

    for (const section of [
        "BLOCKS",
        "TRANSACTIONS",
        "WALLETS",
        "VALIDATORS"
    ]) {

        if (
            Object.prototype.hasOwnProperty.call(
                config[section],
                "CACHE_ENABLED"
            )
        ) {

            requireBoolean(
                config[section].CACHE_ENABLED,
                `${section}.CACHE_ENABLED`
            );
        }

        if (
            Object.prototype.hasOwnProperty.call(
                config[section],
                "CACHE_TTL"
            )
        ) {

            requireInteger(
                config[section].CACHE_TTL,
                `${section}.CACHE_TTL`,
                0
            );
        }
    }

    requireInteger(
        config.BLOCKS.LATEST_LIMIT,
        "BLOCKS.LATEST_LIMIT",
        1
    );

    requireInteger(
        config.BLOCKS.MAX_RANGE,
        "BLOCKS.MAX_RANGE",
        1
    );

    requireInteger(
        config.TRANSACTIONS.LATEST_LIMIT,
        "TRANSACTIONS.LATEST_LIMIT",
        1
    );

    requireInteger(
        config.VALIDATORS.TOP_VALIDATORS,
        "VALIDATORS.TOP_VALIDATORS",
        1
    );

    requireBoolean(
        config.STATISTICS.AUTO_REFRESH,
        "STATISTICS.AUTO_REFRESH"
    );

    requireBoolean(
        config.STATISTICS.CACHE_RESULTS,
        "STATISTICS.CACHE_RESULTS"
    );

    requireInteger(
        config.STATISTICS.REFRESH_INTERVAL,
        "STATISTICS.REFRESH_INTERVAL",
        1000
    );

    requireInteger(
        config.STATISTICS.CACHE_TTL,
        "STATISTICS.CACHE_TTL",
        0
    );

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    for (const [key, value] of Object.entries(
        config.SECURITY
    )) {

        requireBoolean(
            value,
            `SECURITY.${key}`
        );
    }

    requireInteger(
        config.SECURITY.MAX_QUERY_LENGTH,
        "SECURITY.MAX_QUERY_LENGTH",
        1
    );

    requireInteger(
        config.SECURITY.MAX_ADDRESS_LENGTH,
        "SECURITY.MAX_ADDRESS_LENGTH",
        1
    );

    requireInteger(
        config.SECURITY.MAX_HASH_LENGTH,
        "SECURITY.MAX_HASH_LENGTH",
        1
    );

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    requireBoolean(
        config.LOGGING.ENABLED,
        "LOGGING.ENABLED"
    );

    requireBoolean(
        config.LOGGING.LOG_REQUESTS,
        "LOGGING.LOG_REQUESTS"
    );

    requireBoolean(
        config.LOGGING.LOG_ERRORS,
        "LOGGING.LOG_ERRORS"
    );

    requireBoolean(
        config.LOGGING.LOG_SEARCHES,
        "LOGGING.LOG_SEARCHES"
    );

    requireBoolean(
        config.LOGGING.LOG_HEALTH_CHECKS,
        "LOGGING.LOG_HEALTH_CHECKS"
    );

    const logLevels = [
        "error",
        "warn",
        "info",
        "debug"
    ];

    if (!logLevels.includes(config.LOGGING.LEVEL)) {

        throw new Error(
            "Invalid LOGGING.LEVEL"
        );
    }

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    requireBoolean(
        config.PERFORMANCE.ENABLED,
        "PERFORMANCE.ENABLED"
    );

    requireInteger(
        config.PERFORMANCE.MAX_CONCURRENT_REQUESTS,
        "PERFORMANCE.MAX_CONCURRENT_REQUESTS",
        1
    );

    requireInteger(
        config.PERFORMANCE.MEMORY_WARNING_MB,
        "PERFORMANCE.MEMORY_WARNING_MB",
        1
    );

    requireInteger(
        config.PERFORMANCE.MEMORY_CRITICAL_MB,
        "PERFORMANCE.MEMORY_CRITICAL_MB",
        1
    );

    requireInteger(
        config.PERFORMANCE.REQUEST_QUEUE_LIMIT,
        "PERFORMANCE.REQUEST_QUEUE_LIMIT",
        1
    );

    requireInteger(
        config.PERFORMANCE.REQUEST_TIMEOUT,
        "PERFORMANCE.REQUEST_TIMEOUT",
        100
    );

    if (
        config.PERFORMANCE.MEMORY_WARNING_MB >=
        config.PERFORMANCE.MEMORY_CRITICAL_MB
    ) {
        throw new RangeError(
            "Memory critical threshold must exceed warning threshold"
        );
    }

    return true;
}

/*
====================================================
CONFIGURATION FACTORY
====================================================
*/

function createConfig(overrides = {}) {

    const config = mergeConfig(
        DEFAULT_CONFIG,
        overrides
    );

    validateConfig(config);

    return deepFreeze(config);
}

/*
====================================================
DEFAULT CONFIGURATION
====================================================
*/

const config = createConfig();

/*
====================================================
EXPORTS
====================================================

Backward-compatible:

const config = require("./explorer.config");

Advanced:

const custom = require("./explorer.config")
    .createConfig({
        API: {
            PORT: 9090
        }
    });

====================================================
*/

module.exports = config;

module.exports.createConfig = createConfig;

module.exports.validateConfig = validateConfig;

module.exports.VERSION = VERSION;
