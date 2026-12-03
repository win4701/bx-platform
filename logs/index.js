"use strict";

/* BXS NETWORK LOGGING API — V4.2.0 */
const Logger = require("./logger");
const config = require("./config");
const logger = new Logger(config);
let initialized = false;
let initializationError = null;

function initialize() {
    if (initialized) return logger;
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

function ensureInitialized() {
    if (initializationError) throw initializationError;
    if (!initialized) initialize();
}

function log(level, event, metadata = {}, category = "app") {
    ensureInitialized();
    return logger.log(level, event, metadata, category);
}

const methods = {};
for (const level of ["debug", "info", "success", "warn", "error", "fatal"]) {
    methods[level] = (event, metadata = {}, category = "app") =>
        log(level, event, metadata, category);
}

const api = Object.freeze(Object.fromEntries(
    ["debug", "info", "success", "warn", "error", "fatal"].map(level => [
        level,
        (event, metadata = {}) => methods[level](event, metadata, "api")
    ])
));

const audit = (event, metadata = {}) => {
    ensureInitialized();
    return logger.audit(event, metadata);
};
const security = (event, metadata = {}) => {
    ensureInitialized();
    return logger.security(event, metadata);
};
const system = (event, metadata = {}) => {
    ensureInitialized();
    return logger.system(event, metadata);
};

async function flush() {
    ensureInitialized();
    await logger.flush();
    return { success: true, timestamp: new Date().toISOString() };
}

async function shutdown() {
    if (!initialized) return { success: true, alreadyStopped: true };
    await logger.flush();
    initialized = false;
    return { success: true, timestamp: new Date().toISOString() };
}

function health() {
    return {
        initialized,
        initializationError: initializationError ? initializationError.message : null,
        engine: initialized ? logger.health() : null,
        version: config.version,
        format: config.format,
        timestamp: new Date().toISOString()
    };
}

initialize();

module.exports = Object.freeze({
    version: config.version,
    config,
    initialize,
    log,
    ...methods,
    api,
    audit,
    security,
    system,
    health,
    flush,
    shutdown,
    get initialized() { return initialized; }
});
