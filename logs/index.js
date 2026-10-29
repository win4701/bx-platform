
"use strict";

/*
====================================================
BXS NETWORK
LOGGING SYSTEM ENTRY POINT
Version: 3.2.0
====================================================

Responsibilities:
- Initialize the logging engine.
- Expose application and API logging methods.
- Provide health and flush operations.
- Handle graceful shutdown.
- Preserve the existing logger interface.

Usage:
const logger = require("../logs");

logger.info("Server Started");
logger.success("Database Connected");
logger.error("Connection Failed");
====================================================
*/

const Logger = require("./logger");
const config = require("./config");

const logger = new Logger(config);

let initialized = false;
let initializationError = null;

/*
====================================================
INITIALIZATION
====================================================
*/

function initialize() {
    if (initialized) {
        return logger;
    }

    try {
        logger.initialize();

        initialized = true;
        initializationError = null;

        return logger;

    } catch (error) {
        initializationError = error;
        throw error;
    }
}

/*
====================================================
SAFE INITIALIZATION
====================================================
*/

function ensureInitialized() {
    if (initializationError) {
        throw initializationError;
    }

    if (!initialized) {
        initialize();
    }
}

/*
====================================================
LOGGING METHODS
====================================================
*/

function log(level, event, metadata = {}, category = "app") {
    ensureInitialized();

    return logger.log(
        level,
        event,
        metadata,
        category
    );
}

function debug(event, metadata = {}, category = "app") {
    return log("DEBUG", event, metadata, category);
}

function info(event, metadata = {}, category = "app") {
    return log("INFO", event, metadata, category);
}

function success(event, metadata = {}, category = "app") {
    return log("SUCCESS", event, metadata, category);
}

function warn(event, metadata = {}, category = "app") {
    return log("WARN", event, metadata, category);
}

function error(event, metadata = {}, category = "app") {
    return log("ERROR", event, metadata, category);
}

function fatal(event, metadata = {}, category = "app") {
    return log("FATAL", event, metadata, category);
}

/*
====================================================
API LOGGING HELPERS
====================================================
*/

const api = Object.freeze({

    debug(event, metadata = {}) {
        return debug(event, metadata, "api");
    },

    info(event, metadata = {}) {
        return info(event, metadata, "api");
    },

    success(event, metadata = {}) {
        return success(event, metadata, "api");
    },

    warn(event, metadata = {}) {
        return warn(event, metadata, "api");
    },

    error(event, metadata = {}) {
        return error(event, metadata, "api");
    },

    fatal(event, metadata = {}) {
        return fatal(event, metadata, "api");
    }

});

/*
====================================================
HEALTH CHECK
====================================================
*/

function health() {
    return {
        initialized,
        initializationError: initializationError
            ? initializationError.message
            : null,
        engine: initialized
            ? logger.health()
            : null,
        version: config.version,
        format: config.format,
        timestamp: new Date().toISOString()
    };
}

/*
====================================================
FLUSH
====================================================
*/

async function flush() {
    ensureInitialized();

    await logger.flush();

    return {
        success: true,
        timestamp: new Date().toISOString()
    };
}

/*
====================================================
GRACEFUL SHUTDOWN
====================================================
*/

async function shutdown() {
    if (!initialized) {
        return;
    }

    await logger.flush();

    initialized = false;
}

/*
====================================================
PUBLIC INTERFACE
====================================================
*/

const logging = {

    version: config.version,

    config,

    initialize,

    log,

    debug,
    info,
    success,
    warn,
    error,
    fatal,

    api,

    health,

    flush,

    shutdown,

    get initialized() {
        return initialized;
    }

};

/*
====================================================
STARTUP
====================================================
*/

initialize();

module.exports = Object.freeze(logging);
