"use strict";

/*
====================================================
BXS NETWORK
STUDIO CONFIGURATION
Version: 4.2.0
====================================================
*/

module.exports = Object.freeze({

    VERSION: "4.2.0",

    NAME: "BXS Studio",

    ENABLED: true,

    AUTO_START: true,

    /*
    ====================================================
    WORKSPACE
    ====================================================
    */

    WORKSPACE: {

        ROOT: "./workspace",

        AUTO_OPEN_LAST: true,

        AUTO_SAVE: true,

        AUTO_SAVE_INTERVAL: 30000,

        MAX_RECENT: 20

    },

    /*
    ====================================================
    PROJECTS
    ====================================================
    */

    PROJECTS: {

        DEFAULT_TEMPLATE: "default",

        DEFAULT_VERSION: "1.0.0",

        AUTO_BUILD: false,

        BUILD_DIRECTORY: "./build",

        DIST_DIRECTORY: "./dist",

        CLEAN_BEFORE_BUILD: true

    },

    /*
    ====================================================
    CONTRACTS
    ====================================================
    */

    CONTRACTS: {

        COMPILER: "BXS Compiler",

        OPTIMIZER: true,

        OPTIMIZATION_LEVEL: 2,

        VERIFY_AFTER_COMPILE: true,

        VERIFY_AFTER_DEPLOY: true

    },

    /*
    ====================================================
    DEPLOYMENT
    ====================================================
    */

    DEPLOYMENT: {

        DEFAULT_NETWORK: "mainnet",

        AUTO_VERIFY: true,

        AUTO_CONFIRM: true,

        MAX_RETRIES: 3,

        DEPLOY_TIMEOUT: 120000

    },

    /*
    ====================================================
    CONSOLE
    ====================================================
    */

    CONSOLE: {

        ENABLED: true,

        HISTORY_LIMIT: 1000,

        EXECUTION_TIMEOUT: 5000,

        SANDBOX_MODE: true

    },

    /*
    ====================================================
    TERMINAL
    ====================================================
    */

    TERMINAL: {

        ENABLED: true,

        SHELL: "system",

        EXECUTION_TIMEOUT: 30000,

        MAX_BUFFER: 10485760,

        ALLOW_GIT: true,

        ALLOW_NPM: true,

        ALLOW_NODE: true,

        ALLOW_DOCKER: true,

        ALLOW_RAW_COMMANDS: false,

        EXECUTION_TIMEOUT: 30000,

        MAX_EXECUTION_TIMEOUT: 120000,

        HISTORY_LIMIT: 200

    },

    /*
    ====================================================
    PLUGINS
    ====================================================
    */

    PLUGINS: {

        ENABLED: true,

        AUTO_LOAD: true,

        AUTO_UPDATE: false,

        VERIFY_SIGNATURES: true,

        MARKETPLACE: false

    },

    /*
    ====================================================
    TEMPLATES
    ====================================================
    */

    TEMPLATES: {

        ENABLED: true,

        CACHE: true,

        DEFAULT_LANGUAGE: "javascript"

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        ENABLED: true,

        HOST: "127.0.0.1",

        PORT: 7070,

        PREFIX: "/api",

        VERSION: "v1",

        RATE_LIMIT: 500,

        REQUEST_TIMEOUT: 30000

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

        BACKUP: true,

        BACKUP_INTERVAL: 86400000

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        REQUIRE_AUTH: true,

        SANDBOX_VM: true,

        VERIFY_DEPLOYMENTS: true,

        VERIFY_PROJECTS: true,

        VERIFY_PLUGINS: true

    },

    /*
    ====================================================
    LOGGING
    ====================================================
    */

    LOGGING: {

        ENABLED: true,

        LEVEL: "info",

        SAVE_LOGS: true,

        MAX_LOG_SIZE: 10485760

    },

    /*
    ====================================================
    PERFORMANCE
    ====================================================
    */

    PERFORMANCE: {

        MAX_CONCURRENT_BUILDS: 5,

        MAX_CONCURRENT_DEPLOYMENTS: 3,

        MEMORY_WARNING_MB: 1024,

        MEMORY_CRITICAL_MB: 2048

    },

    /*
    ====================================================
    INTEGRATIONS
    ====================================================
    */

    INTEGRATIONS: {

        CHAIN: true,

        WALLET: true,

        CONSENSUS: true,

        VALIDATOR: true,

        INDEXER: true,

        EXPLORER: true,

        MONITORING: true,

        IDENTITY: true,

        SECURITY: true

    }

});
