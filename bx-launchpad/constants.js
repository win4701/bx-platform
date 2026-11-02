
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD CONSTANTS
Version: 4.2.0
====================================================
*/

/**
 * Deep-freeze an object and all nested objects.
 * Prevents accidental runtime mutation.
 */
function freezeLaunchpadConstants(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    for (const key of Reflect.ownKeys(value)) {
        freezeLaunchpadConstants(value[key]);
    }

    return Object.freeze(value);
}

/**
 * Validate the constants structure before publishing it.
 */
function validateLaunchpadConstants(constants) {
    if (!constants || typeof constants !== "object") {
        throw new TypeError(
            "Launchpad constants must be an object."
        );
    }

    const requiredStrings = [
        "VERSION",
        "MODULE",
        "API",
        "NETWORK",
        "TOKEN",
        "CURRENCY"
    ];

    for (const key of requiredStrings) {
        if (
            typeof constants[key] !== "string" ||
            constants[key].trim() === ""
        ) {
            throw new TypeError(
                `Invalid Launchpad constant: ${key}`
            );
        }
    }

    if (!constants.API.startsWith("/")) {
        throw new TypeError(
            "Launchpad API must be a root-relative path."
        );
    }

    const requiredGroups = [
        "STATUS",
        "PROJECT",
        "INVESTMENT",
        "VESTING",
        "ALLOCATION",
        "WALLET",
        "GOVERNANCE",
        "EVENTS"
    ];

    for (const group of requiredGroups) {
        if (
            !constants[group] ||
            typeof constants[group] !== "object" ||
            Array.isArray(constants[group])
        ) {
            throw new TypeError(
                `Invalid Launchpad constants group: ${group}`
            );
        }

        if (Object.keys(constants[group]).length === 0) {
            throw new TypeError(
                `Launchpad constants group is empty: ${group}`
            );
        }
    }

    const investment = constants.INVESTMENT;

    if (
        !Number.isFinite(investment.MIN) ||
        !Number.isFinite(investment.MAX) ||
        investment.MIN < 0 ||
        investment.MAX < investment.MIN
    ) {
        throw new TypeError(
            "Invalid Launchpad investment limits."
        );
    }

    for (const group of requiredGroups) {
        for (const [key, value] of Object.entries(constants[group])) {
            if (
                typeof key !== "string" ||
                typeof value !== "string" &&
                typeof value !== "number"
            ) {
                throw new TypeError(
                    `Invalid constant value in ${group}.${key}`
                );
            }

            if (
                typeof value === "string" &&
                value.trim() === ""
            ) {
                throw new TypeError(
                    `Empty constant value in ${group}.${key}`
                );
            }
        }
    }

    return true;
}

const LaunchpadConstants = {
    VERSION: "4.2.0",

    MODULE: "launchpad",

    API: "/api/launchpad",

    NETWORK: "BX Mainnet",

    TOKEN: "BX",

    CURRENCY: "USDC",

    STATUS: {
        DRAFT: "draft",
        PENDING: "pending",
        UPCOMING: "upcoming",
        ACTIVE: "active",
        PAUSED: "paused",
        COMPLETED: "completed",
        CANCELLED: "cancelled",
        FAILED: "failed"
    },

    PROJECT: {
        ECOSYSTEM: "ecosystem",
        AI: "ai",
        DEFI: "defi",
        GAME: "game",
        INFRASTRUCTURE: "infrastructure",
        MEME: "meme",
        NFT: "nft",
        SOCIAL: "social"
    },

    INVESTMENT: {
        MIN: 1,
        MAX: 1000000000
    },

    VESTING: {
        NONE: "none",
        LINEAR: "linear",
        CLIFF: "cliff",
        MONTHLY: "monthly"
    },

    ALLOCATION: {
        PUBLIC: "public",
        PRIVATE: "private",
        TEAM: "team",
        ADVISORS: "advisors",
        TREASURY: "treasury",
        ECOSYSTEM: "ecosystem"
    },

    WALLET: {
        CONNECTED: "connected",
        DISCONNECTED: "disconnected"
    },

    GOVERNANCE: {
        OPEN: "open",
        CLOSED: "closed"
    },

    EVENTS: {
        READY: "ready",
        LOAD: "load",
        REFRESH: "refresh",
        CREATE: "create",
        UPDATE: "update",
        DELETE: "delete"
    }
};

// Validate before exposing the constants.
validateLaunchpadConstants(LaunchpadConstants);

// Prevent mutation of the constants and nested groups.
freezeLaunchpadConstants(LaunchpadConstants);

// Browser export.
if (typeof window !== "undefined") {
    window.LaunchpadConstants = LaunchpadConstants;
}

// CommonJS export.
if (typeof module !== "undefined" && module.exports) {
    module.exports = LaunchpadConstants;
}
