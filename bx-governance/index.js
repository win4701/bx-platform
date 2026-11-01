
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE INDEX
Version: 4.2.0
====================================================

Features:
- Centralized module loading
- Dependency validation
- Browser global compatibility
- CommonJS export compatibility
- Module availability checks
- Safe initialization
- Backward-compatible exports
- Governance module registry

====================================================
*/

(function initializeGovernance(root) {

    const VERSION = "4.2.0";

    const MODULES = [
        {
            name: "config",
            path: "./config",
            global: "GovernanceConfig",
            required: true
        },
        {
            name: "constants",
            path: "./constants",
            global: "GovernanceConstants",
            required: true
        },
        {
            name: "helpers",
            path: "./helpers",
            global: "GovernanceHelpers",
            required: true
        },
        {
            name: "validation",
            path: "./validation",
            global: "GovernanceValidation",
            required: true
        },
        {
            name: "storage",
            path: "./storage",
            global: "GovernanceStorage",
            required: true
        },
        {
            name: "state",
            path: "./state",
            global: "GovernanceState",
            required: true
        },
        {
            name: "events",
            path: "./events",
            global: "GovernanceEvents",
            required: true
        },
        {
            name: "router",
            path: "./router",
            global: "GovernanceRouter",
            required: true
        },
        {
            name: "api",
            path: "./api",
            global: "GovernanceAPI",
            required: true
        },
        {
            name: "proposal",
            path: "./proposal",
            global: "GovernanceProposal",
            required: true
        },
        {
            name: "voting",
            path: "./voting",
            global: "GovernanceVoting",
            required: true
        },
        {
            name: "delegate",
            path: "./delegate",
            global: "GovernanceDelegate",
            required: true
        },
        {
            name: "member",
            path: "./member",
            global: "GovernanceMember",
            required: true
        },
        {
            name: "treasury",
            path: "./treasury",
            global: "GovernanceTreasury",
            required: true
        },
        {
            name: "treasuryTransaction",
            path: "./treasury.transaction",
            global: "GovernanceTreasuryTransaction",
            required: true
        },
        {
            name: "treasuryAsset",
            path: "./treasury.asset",
            global: "GovernanceTreasuryAsset",
            required: true
        },
        {
            name: "execution",
            path: "./execution",
            global: "GovernanceExecution",
            required: true
        },
        {
            name: "quorum",
            path: "./quorum",
            global: "GovernanceQuorum",
            required: true
        },
        {
            name: "analytics",
            path: "./analytics",
            global: "GovernanceAnalytics",
            required: true
        },
        {
            name: "statistics",
            path: "./statistics",
            global: "GovernanceStatistics",
            required: true
        },
        {
            name: "notification",
            path: "./notification",
            global: "GovernanceNotification",
            required: true
        },
        {
            name: "governance",
            path: "./governance",
            global: "Governance",
            required: true
        }
    ];

    const EXPORTS = {
        Config: "GovernanceConfig",
        Constants: "GovernanceConstants",
        API: "GovernanceAPI",
        Governance: "Governance",
        Proposal: "GovernanceProposal",
        Voting: "GovernanceVoting",
        Delegate: "GovernanceDelegate",
        Member: "GovernanceMember",
        Treasury: "GovernanceTreasury",
        TreasuryTransaction: "GovernanceTreasuryTransaction",
        TreasuryAsset: "GovernanceTreasuryAsset",
        Execution: "GovernanceExecution",
        Quorum: "GovernanceQuorum",
        Analytics: "GovernanceAnalytics",
        Statistics: "GovernanceStatistics",
        Notification: "GovernanceNotification",
        Validation: "GovernanceValidation",
        Helpers: "GovernanceHelpers",
        Events: "GovernanceEvents",
        Router: "GovernanceRouter",
        Storage: "GovernanceStorage",
        State: "GovernanceState"
    };

    const hasCommonJS =
        typeof module !== "undefined" &&
        module.exports;

    const hasRequire =
        typeof require === "function";

    const errors = [];
    const loaded = [];

    let initialized = false;
    let registry = null;

    // ================================================
    // GLOBAL RESOLUTION
    // ================================================

    function getGlobal(name) {
        if (!root) {
            return undefined;
        }

        return root[name];
    }

    // ================================================
    // MODULE LOADING
    // ================================================

    function loadModules() {

        if (!hasRequire) {
            return;
        }

        for (const entry of MODULES) {

            try {

                require(entry.path);

                loaded.push(entry.name);

            } catch (error) {

                errors.push({
                    module: entry.name,
                    path: entry.path,
                    message:
                        error?.message ||
                        "Module loading failed"
                });

            }
        }
    }

    // ================================================
    // MODULE VALIDATION
    // ================================================

    function validateModules() {

        const available = {};
        const missing = [];

        for (const entry of MODULES) {

            const value = getGlobal(entry.global);

            const exists =
                value !== undefined &&
                value !== null;

            available[entry.name] = exists;

            if (!exists && entry.required) {

                missing.push({
                    name: entry.name,
                    global: entry.global
                });

            }
        }

        return {
            valid: missing.length === 0,
            available,
            missing
        };
    }

    // ================================================
    // EXPORT CONSTRUCTION
    // ================================================

    function buildExports() {

        const result = {};

        for (const [exportName, globalName] of Object.entries(EXPORTS)) {

            result[exportName] = getGlobal(globalName);

        }

        result.version = VERSION;

        result.initialized = initialized;

        result.loadedModules = [...loaded];

        result.moduleStatus = validateModules();

        result.errors = [...errors];

        return result;
    }

    // ================================================
    // INITIALIZATION
    // ================================================

    function initialize() {

        if (initialized) {
            return buildExports();
        }

        loadModules();

        const validation = validateModules();

        if (!validation.valid) {

            const missingNames = validation.missing
                .map(item => item.global);

            errors.push({
                module: "initialization",
                message:
                    `Missing required governance modules: ${missingNames.join(", ")}`
            });

        }

        initialized = true;

        registry = buildExports();

        if (root) {

            root.BXSGovernanceModules = registry;

            root.BXSGovernanceVersion = VERSION;

        }

        return registry;
    }

    // ================================================
    // PUBLIC API
    // ================================================

    const GovernanceIndex = {

        version: VERSION,

        initialize,

        get(name) {

            if (!Object.prototype.hasOwnProperty.call(EXPORTS, name)) {
                return null;
            }

            return getGlobal(EXPORTS[name]) ?? null;

        },

        has(name) {

            if (!Object.prototype.hasOwnProperty.call(EXPORTS, name)) {
                return false;
            }

            return getGlobal(EXPORTS[name]) != null;

        },

        modules() {

            return validateModules();

        },

        status() {

            return {
                version: VERSION,
                initialized,
                moduleStatus: validateModules(),
                loadedModules: [...loaded],
                errors: [...errors]
            };

        },

        exports() {

            return buildExports();

        }

    };

    // ================================================
    // INITIALIZE
    // ================================================

    const result = initialize();

    // ================================================
    // COMMONJS
    // ================================================

    if (hasCommonJS) {

        module.exports = {
            ...result,
            Index: GovernanceIndex
        };

    }

    // ================================================
    // BROWSER GLOBAL
    // ================================================

    if (root) {

        root.BXSGovernanceIndex = GovernanceIndex;

    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
