
"use strict";

/*
====================================================
BXS NETWORK
LOGGING CONFIGURATION
Version: 3.1.0
Format: JSON Lines (JSONL)
====================================================
*/

const path = require("path");

const ROOT = __dirname;

module.exports = Object.freeze({
    version: "3.1.0",
    format: "jsonl",
    root: ROOT,

    app: {
        directory: path.join(ROOT, "app"),
        current: path.join(ROOT, "app", "current.log"),
        error: path.join(ROOT, "app", "error.log"),
        archive: path.join(ROOT, "app", "archive")
    },

    api: {
        directory: path.join(ROOT, "api"),
        errors: path.join(ROOT, "api", "errors.log"),
        requests: path.join(ROOT, "api", "requests.log"),
        responses: path.join(ROOT, "api", "responses.log"),
        archive: path.join(ROOT, "api", "archive")
    },

    levels: [
        "DEBUG",
        "INFO",
        "SUCCESS",
        "WARN",
        "ERROR",
        "FATAL"
    ],

    maxFileSize: 10 * 1024 * 1024,

    // Operational logs only. Audit/security logs
    // must use a separate retention policy.
    maxArchiveFiles: 30,

    console: process.env.NODE_ENV !== "production",

    service: process.env.SERVICE || "bxs-network",

    environment: process.env.NODE_ENV || "development"
});
