
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE CONFIGURATION
Version: 4.2.0
====================================================

Features:
- Immutable configuration
- Backward-compatible lowercase keys
- Environment-safe exports
- Configuration validation
- Safe override support
- Deep freeze
- API and network settings
- Voting and treasury settings
- Feature flags

====================================================
*/

(function initializeGovernanceConfig(root) {

    const VERSION = "4.2.0";

    // ================================================
    // DEFAULT CONFIGURATION
    // ================================================

    const DEFAULT_CONFIG = {
        name: "BX Governance",

        version: VERSION,

        module: "governance",

        api: {
            endpoint: "/api/governance",
            timeout: 30000
        },

        network: {
            name: "BX Mainnet",
            token: "BX",
            currency: "USDC"
        },

        voting: {
            minimumVotes: 1,
            quorum: 50,
            duration: 604800
        },

        treasury: {
            enabled: true
        },

        pagination: {
            size: 20
        },

        refresh: {
            interval: 30000
        },

        storage: {
            namespace: "bx-governance"
        },

        features: {
            proposals: true,
            voting: true,
            delegates: true,
            treasury: true,
            execution: true,
            analytics: true,
            statistics: true,
            notifications: true
        }
    };

    // ================================================
    // SAFE OBJECT HELPERS
    // ================================================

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

    function clone(value) {
        if (Array.isArray(value)) {
            return value.map(clone);
        }

        if (isPlainObject(value)) {
            const result = {};

            for (const key of Object.keys(value)) {
                result[key] = clone(value[key]);
            }

            return result;
        }

        return value;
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

    // ================================================
    // CONFIGURATION MERGE
    // ================================================

    const FORBIDDEN_KEYS = new Set([
        "__proto__",
        "prototype",
        "constructor"
    ]);

    function mergeConfig(base, overrides, path = "") {
        if (!isPlainObject(overrides)) {
            throw new TypeError(
                "Configuration overrides must be a plain object"
            );
        }

        const result = clone(base);

        for (const key of Object.keys(overrides)) {
            if (FORBIDDEN_KEYS.has(key)) {
                throw new Error(
                    `Forbidden configuration key: ${key}`
                );
            }

            if (!Object.prototype.hasOwnProperty.call(base, key)) {
                throw new Error(
                    `Unknown configuration key: ${path}${key}`
                );
            }

            const current = base[key];
            const incoming = overrides[key];

            if (
                isPlainObject(current) &&
                isPlainObject(incoming)
            ) {
                result[key] = mergeConfig(
                    current,
                    incoming,
                    `${path}${key}.`
                );

                continue;
            }

            if (
                isPlainObject(current) !==
                isPlainObject(incoming)
            ) {
                throw new TypeError(
                    `Invalid configuration type: ${path}${key}`
                );
            }

            if (
                Array.isArray(current) !==
                Array.isArray(incoming)
            ) {
                throw new TypeError(
                    `Invalid configuration type: ${path}${key}`
                );
            }

            result[key] = clone(incoming);
        }

        return result;
    }

    // ================================================
    // VALIDATION
    // ================================================

    function validateConfig(config) {
        const errors = [];

        function addError(path, message) {
            errors.push({
                path,
                message
            });
        }

        if (
            typeof config.name !== "string" ||
            !config.name.trim()
        ) {
            addError("name", "Name must be a non-empty string");
        }

        if (
            typeof config.version !== "string" ||
            !config.version.trim()
        ) {
            addError("version", "Version must be a non-empty string");
        }

        if (
            typeof config.module !== "string" ||
            !config.module.trim()
        ) {
            addError("module", "Module must be a non-empty string");
        }

        // API
        if (
            typeof config.api.endpoint !== "string" ||
            !config.api.endpoint.trim()
        ) {
            addError(
                "api.endpoint",
                "API endpoint must be a non-empty string"
            );
        }

        if (
            !Number.isSafeInteger(config.api.timeout) ||
            config.api.timeout < 1
        ) {
            addError(
                "api.timeout",
                "API timeout must be a positive safe integer"
            );
        }

        // Network
        for (const key of ["name", "token", "currency"]) {
            if (
                typeof config.network[key] !== "string" ||
                !config.network[key].trim()
            ) {
                addError(
                    `network.${key}`,
                    `${key} must be a non-empty string`
                );
            }
        }

        // Voting
        if (
            !Number.isSafeInteger(config.voting.minimumVotes) ||
            config.voting.minimumVotes < 1
        ) {
            addError(
                "voting.minimumVotes",
                "Minimum votes must be a positive safe integer"
            );
        }

        if (
            typeof config.voting.quorum !== "number" ||
            !Number.isFinite(config.voting.quorum) ||
            config.voting.quorum <= 0 ||
            config.voting.quorum > 100
        ) {
            addError(
                "voting.quorum",
                "Quorum must be greater than 0 and at most 100"
            );
        }

        if (
            !Number.isSafeInteger(config.voting.duration) ||
            config.voting.duration < 1
        ) {
            addError(
                "voting.duration",
                "Voting duration must be a positive safe integer"
            );
        }

        // Treasury
        if (typeof config.treasury.enabled !== "boolean") {
            addError(
                "treasury.enabled",
                "Treasury enabled must be boolean"
            );
        }

        // Pagination
        if (
            !Number.isSafeInteger(config.pagination.size) ||
            config.pagination.size < 1 ||
            config.pagination.size > 1000
        ) {
            addError(
                "pagination.size",
                "Pagination size must be between 1 and 1000"
            );
        }

        // Refresh
        if (
            !Number.isSafeInteger(config.refresh.interval) ||
            config.refresh.interval < 1000
        ) {
            addError(
                "refresh.interval",
                "Refresh interval must be at least 1000 milliseconds"
            );
        }

        // Storage
        if (
            typeof config.storage.namespace !== "string" ||
            !config.storage.namespace.trim()
        ) {
            addError(
                "storage.namespace",
                "Storage namespace must be a non-empty string"
            );
        }

        // Feature flags
        for (const [key, value] of Object.entries(config.features)) {
            if (typeof value !== "boolean") {
                addError(
                    `features.${key}`,
                    "Feature flag must be boolean"
                );
            }
        }

        // Treasury and feature consistency
        if (
            config.features.treasury === true &&
            config.treasury.enabled === false
        ) {
            addError(
                "features.treasury",
                "Treasury feature cannot be enabled while treasury is disabled"
            );
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    // ================================================
    // CONFIGURATION FACTORY
    // ================================================

    function createConfig(overrides = {}) {
        const merged = mergeConfig(
            DEFAULT_CONFIG,
            overrides
        );

        const validation = validateConfig(merged);

        if (!validation.valid) {
            const error = new Error(
                "Invalid Governance configuration"
            );

            error.code = "INVALID_GOVERNANCE_CONFIG";
            error.details = validation.errors;

            throw error;
        }

        return deepFreeze(merged);
    }

    // ================================================
    // DEFAULT CONFIGURATION
    // ================================================

    const GovernanceConfig = createConfig();

    // ================================================
    // PUBLIC API
    // ================================================

    const ConfigAPI = Object.freeze({

        VERSION,

        DEFAULTS: deepFreeze(clone(DEFAULT_CONFIG)),

        create: createConfig,

        validate(config) {
            if (!isPlainObject(config)) {
                return {
                    valid: false,
                    errors: [{
                        path: "config",
                        message: "Configuration must be a plain object"
                    }]
                };
            }

            try {
                return validateConfig(config);
            } catch (error) {
                return {
                    valid: false,
                    errors: [{
                        path: "config",
                        message: error.message
                    }]
                };
            }
        },

        merge(overrides = {}) {
            return createConfig(overrides);
        },

        getDefaults() {
            return clone(DEFAULT_CONFIG);
        }

    });

    // ================================================
    // GLOBAL EXPORT
    // ================================================

    if (root) {
        root.GovernanceConfig = GovernanceConfig;
        root.GovernanceConfigAPI = ConfigAPI;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = GovernanceConfig;

        module.exports.Config = GovernanceConfig;
        module.exports.API = ConfigAPI;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
