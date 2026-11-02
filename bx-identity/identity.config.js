
"use strict";

/*
====================================================
BXS NETWORK
IDENTITY CONFIGURATION
Version: 4.2.0
====================================================

Features:
- Immutable default configuration
- Deep freeze
- Safe nested configuration merge
- Configuration validation
- Custom configuration factory
- Environment-independent defaults
- Backward-compatible configuration keys

Compatibility:
- Preserves V3 configuration sections
- Preserves existing default values
- CommonJS export
====================================================
*/

/*
====================================================
SECURITY HELPERS
====================================================
*/

const FORBIDDEN_KEYS = new Set([
    "__proto__",
    "prototype",
    "constructor"
]);

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function deepFreeze(value, seen = new WeakSet()) {
    if (
        value === null ||
        typeof value !== "object" ||
        seen.has(value)
    ) {
        return value;
    }

    seen.add(value);

    for (const key of Reflect.ownKeys(value)) {
        deepFreeze(value[key], seen);
    }

    return Object.freeze(value);
}

function safeClone(value, seen = new WeakMap()) {
    if (
        value === null ||
        typeof value !== "object"
    ) {
        return value;
    }

    if (seen.has(value)) {
        throw new TypeError(
            "Circular configuration is not supported"
        );
    }

    if (Array.isArray(value)) {
        seen.set(value, true);

        const result = value.map(item =>
            safeClone(item, seen)
        );

        seen.delete(value);

        return result;
    }

    if (!isPlainObject(value)) {
        throw new TypeError(
            "Configuration must contain plain objects"
        );
    }

    seen.set(value, true);

    const result = {};

    for (const [key, item] of Object.entries(value)) {
        if (FORBIDDEN_KEYS.has(key)) {
            throw new TypeError(
                `Forbidden configuration key: ${key}`
            );
        }

        Object.defineProperty(result, key, {
            value: safeClone(item, seen),
            enumerable: true,
            writable: true,
            configurable: true
        });
    }

    seen.delete(value);

    return result;
}

/*
====================================================
SAFE DEEP MERGE
====================================================
*/

function deepMerge(target, source) {
    if (!isPlainObject(target) || !isPlainObject(source)) {
        throw new TypeError(
            "Deep merge requires plain objects"
        );
    }

    const result = safeClone(target);

    for (const [key, value] of Object.entries(source)) {
        if (FORBIDDEN_KEYS.has(key)) {
            throw new TypeError(
                `Forbidden configuration key: ${key}`
            );
        }

        if (
            isPlainObject(value) &&
            isPlainObject(result[key])
        ) {
            result[key] = deepMerge(
                result[key],
                value
            );
        } else {
            result[key] = safeClone(value);
        }
    }

    return result;
}

/*
====================================================
DEFAULT CONFIGURATION
====================================================
*/

const DEFAULT_CONFIG = {

    VERSION: "4.2.0",

    ENABLED: true,

    AUTO_START: true,

    NETWORK: "mainnet",

    DID_PREFIX: "did:bxs",

    /*
    ==============================================
    IDENTITY
    ==============================================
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
    ==============================================
    DID
    ==============================================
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
    ==============================================
    PROFILE
    ==============================================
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
    ==============================================
    CREDENTIALS
    ==============================================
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
    ==============================================
    PERMISSIONS
    ==============================================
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
    ==============================================
    SECURITY
    ==============================================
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
    ==============================================
    STORAGE
    ==============================================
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
    ==============================================
    CACHE
    ==============================================
    */

    CACHE: {

        ENABLED: true,

        TTL: 300000,

        MAX_ENTRIES: 50000,

        AUTO_CLEANUP: true,

        CLEANUP_INTERVAL: 60000

    },

    /*
    ==============================================
    API
    ==============================================
    */

    API: {

        ENABLED: true,

        RATE_LIMIT: 1000,

        DEFAULT_PAGE_SIZE: 25,

        MAX_PAGE_SIZE: 100,

        CACHE_RESPONSES: true

    },

    /*
    ==============================================
    LOGGING
    ==============================================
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
    ==============================================
    PERFORMANCE
    ==============================================
    */

    PERFORMANCE: {

        ENABLED: true,

        MAX_CONCURRENT_OPERATIONS: 1000,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048,

        GC_INTERVAL: 300000

    }

};

/*
====================================================
CONFIGURATION VALIDATION
====================================================
*/

function validateConfig(config) {
    const errors = [];

    if (!isPlainObject(config)) {
        return {
            valid: false,
            errors: [
                "Configuration must be a plain object"
            ]
        };
    }

    function checkBoolean(path, value) {
        if (typeof value !== "boolean") {
            errors.push(
                `${path} must be a boolean`
            );
        }
    }

    function checkString(path, value) {
        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            errors.push(
                `${path} must be a non-empty string`
            );
        }
    }

    function checkNumber(
        path,
        value,
        minimum = 0
    ) {
        if (
            !Number.isSafeInteger(value) ||
            value < minimum
        ) {
            errors.push(
                `${path} must be a safe integer >= ${minimum}`
            );
        }
    }

    function checkSection(name) {
        if (!isPlainObject(config[name])) {
            errors.push(
                `${name} must be an object`
            );

            return false;
        }

        return true;
    }

    /*
    ==============================================
    ROOT
    ==============================================
    */

    checkString("VERSION", config.VERSION);
    checkString("NETWORK", config.NETWORK);
    checkString("DID_PREFIX", config.DID_PREFIX);

    checkBoolean("ENABLED", config.ENABLED);
    checkBoolean("AUTO_START", config.AUTO_START);

    /*
    ==============================================
    IDENTITY
    ==============================================
    */

    if (checkSection("IDENTITY")) {
        const section = config.IDENTITY;

        [
            "ENABLED",
            "AUTO_CREATE_PROFILE",
            "AUTO_CREATE_DID",
            "ALLOW_PROFILE_UPDATE",
            "ALLOW_PROFILE_DELETE",
            "REQUIRE_SIGNATURE",
            "VERIFY_ADDRESS"
        ].forEach(key =>
            checkBoolean(
                `IDENTITY.${key}`,
                section[key]
            )
        );

        checkNumber(
            "IDENTITY.MAX_METADATA_SIZE",
            section.MAX_METADATA_SIZE,
            1
        );
    }

    /*
    ==============================================
    DID
    ==============================================
    */

    if (checkSection("DID")) {
        const section = config.DID;

        checkBoolean(
            "DID.ENABLED",
            section.ENABLED
        );

        checkBoolean(
            "DID.ALLOW_ROTATION",
            section.ALLOW_ROTATION
        );

        checkString(
            "DID.METHOD",
            section.METHOD
        );

        checkString(
            "DID.RESOLUTION",
            section.RESOLUTION
        );

        checkString(
            "DID.HASH_ALGORITHM",
            section.HASH_ALGORITHM
        );

        checkString(
            "DID.DEFAULT_KEY_TYPE",
            section.DEFAULT_KEY_TYPE
        );

        checkString(
            "DID.DEFAULT_STATUS",
            section.DEFAULT_STATUS
        );

        checkNumber(
            "DID.MAX_SERVICES",
            section.MAX_SERVICES,
            0
        );

        checkNumber(
            "DID.MAX_KEYS",
            section.MAX_KEYS,
            1
        );

        checkNumber(
            "DID.CACHE_TTL",
            section.CACHE_TTL,
            0
        );
    }

    /*
    ==============================================
    PROFILE
    ==============================================
    */

    if (checkSection("PROFILE")) {
        const section = config.PROFILE;

        [
            "ENABLED",
            "USERNAME_REQUIRED",
            "UNIQUE_USERNAME",
            "VERIFY_PROFILE_HASH"
        ].forEach(key =>
            checkBoolean(
                `PROFILE.${key}`,
                section[key]
            )
        );

        [
            "DISPLAY_NAME_LIMIT",
            "BIO_LIMIT",
            "WEBSITE_LIMIT",
            "SOCIAL_LIMIT",
            "AVATAR_LIMIT"
        ].forEach(key =>
            checkNumber(
                `PROFILE.${key}`,
                section[key],
                1
            )
        );
    }

    /*
    ==============================================
    CREDENTIALS
    ==============================================
    */

    if (checkSection("CREDENTIALS")) {
        const section = config.CREDENTIALS;

        [
            "ENABLED",
            "VERIFY_SIGNATURES",
            "ALLOW_REVOCATION"
        ].forEach(key =>
            checkBoolean(
                `CREDENTIALS.${key}`,
                section[key]
            )
        );

        checkString(
            "CREDENTIALS.HASH_ALGORITHM",
            section.HASH_ALGORITHM
        );

        checkNumber(
            "CREDENTIALS.DEFAULT_EXPIRATION",
            section.DEFAULT_EXPIRATION,
            0
        );

        checkNumber(
            "CREDENTIALS.MAX_CREDENTIALS_PER_IDENTITY",
            section.MAX_CREDENTIALS_PER_IDENTITY,
            1
        );

        if (
            !Array.isArray(section.TYPES) ||
            section.TYPES.some(
                type =>
                    typeof type !== "string" ||
                    !type.trim()
            )
        ) {
            errors.push(
                "CREDENTIALS.TYPES must be an array of non-empty strings"
            );
        } else if (
            new Set(section.TYPES).size !== section.TYPES.length
        ) {
            errors.push(
                "CREDENTIALS.TYPES must not contain duplicates"
            );
        }
    }

    /*
    ==============================================
    PERMISSIONS
    ==============================================
    */

    if (checkSection("PERMISSIONS")) {
        const section = config.PERMISSIONS;

        [
            "ENABLED",
            "STRICT_MODE",
            "ALLOW_CUSTOM_ROLES",
            "VERIFY_PERMISSIONS"
        ].forEach(key =>
            checkBoolean(
                `PERMISSIONS.${key}`,
                section[key]
            )
        );

        checkString(
            "PERMISSIONS.DEFAULT_ROLE",
            section.DEFAULT_ROLE
        );

        checkString(
            "PERMISSIONS.ADMIN_ROLE",
            section.ADMIN_ROLE
        );

        checkString(
            "PERMISSIONS.ROOT_PERMISSION",
            section.ROOT_PERMISSION
        );
    }

    /*
    ==============================================
    SECURITY
    ==============================================
    */

    if (checkSection("SECURITY")) {
        const section = config.SECURITY;

        [
            "REQUIRE_SIGNED_REQUESTS",
            "VERIFY_PUBLIC_KEYS",
            "VERIFY_DID_DOCUMENTS",
            "VERIFY_CREDENTIALS",
            "VERIFY_PROFILE",
            "AUTO_REVOKE_INVALID",
            "HASH_DOCUMENTS",
            "ENCRYPT_SENSITIVE_DATA"
        ].forEach(key =>
            checkBoolean(
                `SECURITY.${key}`,
                section[key]
            )
        );
    }

    /*
    ==============================================
    STORAGE
    ==============================================
    */

    if (checkSection("STORAGE")) {
        const section = config.STORAGE;

        [
            "ENABLED",
            "PERSIST_DOCUMENTS",
            "PERSIST_PROFILES",
            "PERSIST_CREDENTIALS",
            "PERSIST_PERMISSIONS",
            "AUTO_SAVE",
            "BACKUP_ENABLED"
        ].forEach(key =>
            checkBoolean(
                `STORAGE.${key}`,
                section[key]
            )
        );

        [
            "SAVE_INTERVAL",
            "BACKUP_INTERVAL"
        ].forEach(key =>
            checkNumber(
                `STORAGE.${key}`,
                section[key],
                1
            )
        );
    }

    /*
    ==============================================
    CACHE
    ==============================================
    */

    if (checkSection("CACHE")) {
        const section = config.CACHE;

        [
            "ENABLED",
            "AUTO_CLEANUP"
        ].forEach(key =>
            checkBoolean(
                `CACHE.${key}`,
                section[key]
            )
        );

        checkNumber(
            "CACHE.TTL",
            section.TTL,
            0
        );

        checkNumber(
            "CACHE.MAX_ENTRIES",
            section.MAX_ENTRIES,
            1
        );

        checkNumber(
            "CACHE.CLEANUP_INTERVAL",
            section.CLEANUP_INTERVAL,
            1
        );
    }

    /*
    ==============================================
    API
    ==============================================
    */

    if (checkSection("API")) {
        const section = config.API;

        checkBoolean(
            "API.ENABLED",
            section.ENABLED
        );

        checkBoolean(
            "API.CACHE_RESPONSES",
            section.CACHE_RESPONSES
        );

        checkNumber(
            "API.RATE_LIMIT",
            section.RATE_LIMIT,
            1
        );

        checkNumber(
            "API.DEFAULT_PAGE_SIZE",
            section.DEFAULT_PAGE_SIZE,
            1
        );

        checkNumber(
            "API.MAX_PAGE_SIZE",
            section.MAX_PAGE_SIZE,
            1
        );

        if (
            Number.isSafeInteger(section.DEFAULT_PAGE_SIZE) &&
            Number.isSafeInteger(section.MAX_PAGE_SIZE) &&
            section.DEFAULT_PAGE_SIZE > section.MAX_PAGE_SIZE
        ) {
            errors.push(
                "API.DEFAULT_PAGE_SIZE cannot exceed API.MAX_PAGE_SIZE"
            );
        }
    }

    /*
    ==============================================
    LOGGING
    ==============================================
    */

    if (checkSection("LOGGING")) {
        const section = config.LOGGING;

        [
            "ENABLED",
            "LOG_DID_EVENTS",
            "LOG_PROFILE_EVENTS",
            "LOG_CREDENTIAL_EVENTS",
            "LOG_PERMISSION_EVENTS",
            "LOG_SECURITY_EVENTS"
        ].forEach(key =>
            checkBoolean(
                `LOGGING.${key}`,
                section[key]
            )
        );

        const allowedLevels = [
            "error",
            "warn",
            "info",
            "debug"
        ];

        if (!allowedLevels.includes(section.LEVEL)) {
            errors.push(
                "LOGGING.LEVEL must be error, warn, info, or debug"
            );
        }
    }

    /*
    ==============================================
    PERFORMANCE
    ==============================================
    */

    if (checkSection("PERFORMANCE")) {
        const section = config.PERFORMANCE;

        checkBoolean(
            "PERFORMANCE.ENABLED",
            section.ENABLED
        );

        [
            "MAX_CONCURRENT_OPERATIONS",
            "MEMORY_WARNING_MB",
            "MEMORY_CRITICAL_MB",
            "GC_INTERVAL"
        ].forEach(key =>
            checkNumber(
                `PERFORMANCE.${key}`,
                section[key],
                1
            )
        );

        if (
            Number.isSafeInteger(section.MEMORY_WARNING_MB) &&
            Number.isSafeInteger(section.MEMORY_CRITICAL_MB) &&
            section.MEMORY_CRITICAL_MB <= section.MEMORY_WARNING_MB
        ) {
            errors.push(
                "PERFORMANCE.MEMORY_CRITICAL_MB must exceed MEMORY_WARNING_MB"
            );
        }
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/*
====================================================
CONFIGURATION FACTORY
====================================================
*/

function createConfig(overrides = {}) {
    if (!isPlainObject(overrides)) {
        throw new TypeError(
            "Configuration overrides must be a plain object"
        );
    }

    const config = deepMerge(
        DEFAULT_CONFIG,
        overrides
    );

    const result = validateConfig(config);

    if (!result.valid) {
        const error = new Error(
            "Invalid identity configuration"
        );

        error.code = "INVALID_IDENTITY_CONFIG";
        error.details = result.errors;

        throw error;
    }

    return deepFreeze(config);
}

/*
====================================================
DEFAULT CONFIGURATION EXPORT
====================================================
*/

const config = createConfig();

/*
====================================================
NON-ENUMERABLE UTILITIES
====================================================
*/

Object.defineProperties(config, {

    createConfig: {
        value: createConfig,
        enumerable: false,
        writable: false,
        configurable: false
    },

    validateConfig: {
        value: validateConfig,
        enumerable: false,
        writable: false,
        configurable: false
    },

    VERSION_INFO: {
        value: Object.freeze({
            version: "4.2.0",
            name: "BXS Identity Configuration"
        }),
        enumerable: false,
        writable: false,
        configurable: false
    }

});

module.exports = config;
