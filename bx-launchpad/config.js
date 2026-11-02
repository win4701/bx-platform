
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD CONFIG
Version: 4.2.0
====================================================
*/

/*
==========================================
DEEP FREEZE
==========================================
*/

function launchpadDeepFreeze(value) {

    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    for (
        const key of Reflect.ownKeys(value)
    ) {

        launchpadDeepFreeze(
            value[key]
        );

    }

    return Object.freeze(value);

}

/*
==========================================
CONFIGURATION
==========================================
*/

const LaunchpadConfig = {

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BX Launchpad",

    version:
        "4.2.0",

    module:
        "launchpad",

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        endpoint:
            "/api/launchpad",

        timeout:
            30000

    },

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network: {

        name:
            "BX Mainnet",

        token:
            "BX",

        currency:
            "USDC"

    },

    /*
    ==========================================
    INVESTMENT
    ==========================================
    */

    investment: {

        minimum:
            1,

        maximum:
            1000000000

    },

    /*
    ==========================================
    PAGINATION
    ==========================================
    */

    pagination: {

        size:
            20

    },

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    refresh: {

        interval:
            30000

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        namespace:
            "bx-launchpad"

    },

    /*
    ==========================================
    FEATURES
    ==========================================
    */

    features: {

        wallet:
            true,

        governance:
            true,

        analytics:
            true,

        whitelist:
            true,

        vesting:
            true,

        allocation:
            true,

        notifications:
            true

    }

};

/*
==========================================
VALIDATION
==========================================
*/

function validateLaunchpadConfig(config) {

    const errors = [];

    if (
        !config ||
        typeof config !== "object"
    ) {

        return {

            valid: false,

            errors: [
                "Configuration must be an object."
            ]

        };

    }

    /*
    ======================================
    APPLICATION
    ======================================
    */

    if (
        typeof config.name !== "string" ||
        !config.name.trim()
    ) {

        errors.push(
            "Invalid application name."
        );

    }

    if (
        typeof config.version !== "string" ||
        !config.version.trim()
    ) {

        errors.push(
            "Invalid application version."
        );

    }

    if (
        config.module !== "launchpad"
    ) {

        errors.push(
            "Invalid application module."
        );

    }

    /*
    ======================================
    API
    ======================================
    */

    if (
        !config.api ||
        typeof config.api.endpoint !== "string" ||
        !config.api.endpoint.trim() ||
        !config.api.endpoint.startsWith("/")
    ) {

        errors.push(
            "API endpoint must be a non-empty root-relative path."
        );

    }

    if (
        !Number.isSafeInteger(
            config.api?.timeout
        ) ||
        config.api.timeout <= 0
    ) {

        errors.push(
            "API timeout must be a positive safe integer."
        );

    }

    /*
    ======================================
    NETWORK
    ======================================
    */

    if (
        !config.network ||
        typeof config.network.name !== "string" ||
        !config.network.name.trim()
    ) {

        errors.push(
            "Invalid network name."
        );

    }

    if (
        typeof config.network?.token !== "string" ||
        !config.network.token.trim()
    ) {

        errors.push(
            "Invalid network token."
        );

    }

    if (
        typeof config.network?.currency !== "string" ||
        !config.network.currency.trim()
    ) {

        errors.push(
            "Invalid network currency."
        );

    }

    /*
    ======================================
    INVESTMENT
    ======================================
    */

    const minimum =
        config.investment?.minimum;

    const maximum =
        config.investment?.maximum;

    if (
        !Number.isSafeInteger(minimum) ||
        minimum < 0
    ) {

        errors.push(
            "Investment minimum must be a non-negative safe integer."
        );

    }

    if (
        !Number.isSafeInteger(maximum) ||
        maximum <= 0
    ) {

        errors.push(
            "Investment maximum must be a positive safe integer."
        );

    }

    if (
        Number.isSafeInteger(minimum) &&
        Number.isSafeInteger(maximum) &&
        minimum > maximum
    ) {

        errors.push(
            "Investment minimum cannot exceed maximum."
        );

    }

    /*
    ======================================
    PAGINATION
    ======================================
    */

    if (
        !Number.isSafeInteger(
            config.pagination?.size
        ) ||
        config.pagination.size <= 0
    ) {

        errors.push(
            "Pagination size must be a positive safe integer."
        );

    }

    /*
    ======================================
    REFRESH
    ======================================
    */

    if (
        !Number.isSafeInteger(
            config.refresh?.interval
        ) ||
        config.refresh.interval <= 0
    ) {

        errors.push(
            "Refresh interval must be a positive safe integer."
        );

    }

    /*
    ======================================
    STORAGE
    ======================================
    */

    if (
        typeof config.storage?.namespace !== "string" ||
        !config.storage.namespace.trim()
    ) {

        errors.push(
            "Storage namespace must be a non-empty string."
        );

    }

    /*
    ======================================
    FEATURES
    ======================================
    */

    if (
        !config.features ||
        typeof config.features !== "object" ||
        Array.isArray(config.features)
    ) {

        errors.push(
            "Features configuration must be an object."
        );

    } else {

        for (
            const [name, enabled]
            of Object.entries(config.features)
        ) {

            if (
                typeof enabled !== "boolean"
            ) {

                errors.push(
                    `Feature "${name}" must be boolean.`
                );

            }

        }

    }

    return {

        valid:
            errors.length === 0,

        errors

    };

}

/*
==========================================
VALIDATE BEFORE FREEZING
==========================================
*/

const configValidation =
    validateLaunchpadConfig(
        LaunchpadConfig
    );

if (!configValidation.valid) {

    throw new Error(
        `BX Launchpad configuration error: ${configValidation.errors.join(" ")}`
    );

}

/*
==========================================
FREEZE CONFIGURATION
==========================================
*/

launchpadDeepFreeze(
    LaunchpadConfig
);

/*
==========================================
GLOBAL REGISTRATION
==========================================
*/

window.LaunchpadConfig =
    LaunchpadConfig;

/*
==========================================
COMMONJS EXPORT
==========================================
*/

if (
    typeof module !== "undefined" &&
    module.exports
) {

    module.exports =
        LaunchpadConfig;

}
