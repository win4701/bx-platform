
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INDEX
Version: 4.2.0
====================================================
*/

/*
==========================================
ENVIRONMENT
==========================================
*/

if (
    typeof window === "undefined"
) {
    throw new Error(
        "BX Launchpad requires a browser environment."
    );
}

/*
==========================================
MODULE LOADER
==========================================
*/

const modules = [

    "./config",
    "./constants",

    "./helpers",
    "./validation",
    "./storage",
    "./state",
    "./events",
    "./router",

    "./api",

    "./project",
    "./investor",
    "./investment",
    "./sale",
    "./vesting",
    "./allocation",
    "./whitelist",

    "./statistics",
    "./analytics",

    "./wallet",
    "./treasury",
    "./governance",
    "./notification",

    "./launchpad"

];

/*
==========================================
LOAD MODULES
==========================================
*/

for (const modulePath of modules) {

    try {

        require(modulePath);

    } catch (error) {

        error.message =
            `BX Launchpad failed to load ${modulePath}: ${error.message}`;

        throw error;

    }

}

/*
==========================================
MODULE REGISTRY
==========================================
*/

const registry = {

    Config:
        window.LaunchpadConfig,

    Constants:
        window.LaunchpadConstants,

    API:
        window.LaunchpadAPI,

    Launchpad:
        window.Launchpad,

    Project:
        window.LaunchpadProject,

    Investor:
        window.LaunchpadInvestor,

    Investment:
        window.LaunchpadInvestment,

    Sale:
        window.LaunchpadSale,

    Vesting:
        window.LaunchpadVesting,

    Allocation:
        window.LaunchpadAllocation,

    Whitelist:
        window.LaunchpadWhitelist,

    Statistics:
        window.LaunchpadStatistics,

    Analytics:
        window.LaunchpadAnalytics,

    Wallet:
        window.LaunchpadWallet,

    Treasury:
        window.LaunchpadTreasury,

    Governance:
        window.LaunchpadGovernance,

    Notification:
        window.LaunchpadNotification,

    Validation:
        window.LaunchpadValidation,

    Helpers:
        window.LaunchpadHelpers,

    Events:
        window.LaunchpadEvents,

    Router:
        window.LaunchpadRouter,

    Storage:
        window.LaunchpadStorage,

    State:
        window.LaunchpadState

};

/*
==========================================
REQUIRED MODULES
==========================================
*/

const requiredModules = [

    "Config",
    "Constants",
    "API",
    "Launchpad",
    "Project",
    "Investor",
    "Investment",
    "Sale",
    "Vesting",
    "Allocation",
    "Whitelist",
    "Statistics",
    "Analytics",
    "Wallet",
    "Treasury",
    "Governance",
    "Notification",
    "Validation",
    "Helpers",
    "Events",
    "Router",
    "Storage",
    "State"

];

/*
==========================================
VERIFY MODULE REGISTRY
==========================================
*/

const missingModules =
    requiredModules.filter(

        name =>
            registry[name] === undefined ||
            registry[name] === null

    );

if (missingModules.length > 0) {

    throw new Error(
        `BX Launchpad missing modules: ${missingModules.join(", ")}`
    );

}

/*
==========================================
MODULE HEALTH
==========================================
*/

function getModuleHealth() {

    const results = {};

    for (const name of requiredModules) {

        const module = registry[name];

        try {

            if (
                typeof module.health === "function"
            ) {

                results[name] =
                    module.health();

            } else {

                results[name] = {

                    status: "no-health-method"

                };

            }

        } catch (error) {

            results[name] = {

                status: "error",

                message: error.message

            };

        }

    }

    return results;

}

/*
==========================================
SYSTEM HEALTH
==========================================
*/

function health() {

    const modulesHealth =
        getModuleHealth();

    const entries =
        Object.entries(modulesHealth);

    const failed =
        entries.filter(

            ([, result]) =>
                result.status === "error"

        );

    const missingHealth =
        entries.filter(

            ([, result]) =>
                result.status === "no-health-method"

        );

    return {

        module: "bx-launchpad",

        version: "4.2.0",

        status:
            failed.length === 0
                ? "available"
                : "degraded",

        totalModules:
            entries.length,

        healthyModules:
            entries.length -
            failed.length -
            missingHealth.length,

        failedModules:
            failed.length,

        modulesWithoutHealth:
            missingHealth.length,

        modules:
            modulesHealth

    };

}

/*
==========================================
PUBLIC API
==========================================
*/

const LaunchpadIndex = {

    VERSION:
        "4.2.0",

    MODULE:
        "bx-launchpad",

    Config:
        registry.Config,

    Constants:
        registry.Constants,

    API:
        registry.API,

    Launchpad:
        registry.Launchpad,

    Project:
        registry.Project,

    Investor:
        registry.Investor,

    Investment:
        registry.Investment,

    Sale:
        registry.Sale,

    Vesting:
        registry.Vesting,

    Allocation:
        registry.Allocation,

    Whitelist:
        registry.Whitelist,

    Statistics:
        registry.Statistics,

    Analytics:
        registry.Analytics,

    Wallet:
        registry.Wallet,

    Treasury:
        registry.Treasury,

    Governance:
        registry.Governance,

    Notification:
        registry.Notification,

    Validation:
        registry.Validation,

    Helpers:
        registry.Helpers,

    Events:
        registry.Events,

    Router:
        registry.Router,

    Storage:
        registry.Storage,

    State:
        registry.State,

    /*
    ======================================
    HEALTH
    ======================================
    */

    health,

    /*
    ======================================
    MODULE HEALTH
    ======================================
    */

    getModuleHealth,

    /*
    ======================================
    MODULE EXISTENCE
    ======================================
    */

    hasModule(name) {

        return Object.prototype.hasOwnProperty.call(
            registry,
            name
        );

    },

    /*
    ======================================
    MODULE LIST
    ======================================
    */

    listModules() {

        return [...requiredModules];

    }

};

/*
==========================================
GLOBAL REGISTRATION
==========================================
*/

window.BXLaunchpadIndex =
    LaunchpadIndex;

/*
==========================================
COMMONJS EXPORT
==========================================
*/

module.exports =
    LaunchpadIndex;
