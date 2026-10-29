
"use strict";

/*
====================================================
BXS NETWORK
LOGGING CONFIGURATION
Version: 3.0.0
====================================================
*/

const path = require("path");

const ROOT = __dirname;

module.exports = Object.freeze({
    version: "3.0.0",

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
        responses: path.join(ROOT, "api", "responses.log")
    },

    levels: [
        "DEBUG",
        "INFO",
        "WARN",
        "ERROR",
        "FATAL"
    ],

    maxFileSize: 10 * 1024 * 1024,

    maxArchiveFiles: 30,

    console: process.env.NODE_ENV !== "production",

    json: true
});
