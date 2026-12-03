"use strict";

/* BXS NETWORK — LOGGING CONFIGURATION — V4.2.0 */
const path = require("path");
const ROOT = __dirname;

const positiveInteger = (value, fallback) => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

module.exports = Object.freeze({
    version: "4.2.0",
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
    audit: {
        directory: path.join(ROOT, "app", "archive"),
        file: path.join(ROOT, "app", "archive", "audit.log")
    },
    security: {
        directory: path.join(ROOT, "app", "archive"),
        file: path.join(ROOT, "app", "archive", "security.log")
    },
    system: {
        directory: path.join(ROOT, "app", "archive"),
        file: path.join(ROOT, "app", "archive", "system.log")
    },
    levels: ["DEBUG", "INFO", "SUCCESS", "WARN", "ERROR", "FATAL"],
    maxFileSize: positiveInteger(process.env.BXS_LOG_MAX_FILE_SIZE, 10 * 1024 * 1024),
    maxArchiveFiles: positiveInteger(process.env.BXS_LOG_MAX_ARCHIVES, 30),
    maxMetadataDepth: 12,
    console: process.env.NODE_ENV !== "production",
    service: process.env.SERVICE || "bxs-network",
    environment: process.env.NODE_ENV || "development"
});
