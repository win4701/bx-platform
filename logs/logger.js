
"use strict";

/*
====================================================
BXS NETWORK
CENTRAL LOGGING ENGINE
Version: 3.1.0
Format: JSON Lines (JSONL)
====================================================

- One JSON object per line.
- Supports legacy event names and metadata.
- Supports SUCCESS level.
- Separate application and API logs.
- Serializes writes within this process.
- Rotates operational logs.
- Does not rotate audit/security logs.
====================================================
*/

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("./config");

const LEVELS = new Set(config.levels);

class Logger {
    constructor(options = {}) {
        this.config = {
            ...config,
            ...options
        };

        this.initialized = false;
        this.queue = Promise.resolve();
        this.failedWrites = 0;
        this.pendingWrites = 0;

        this.redactKeys = new Set([
            "password",
            "token",
            "authorization",
            "secret",
            "privatekey",
            "private_key",
            "mnemonic",
            "seed",
            "api_key",
            "apikey",
            "signature",
            "cookie",
            "set-cookie"
        ]);
    }

    initialize() {
        if (this.initialized) {
            return this;
        }

        const directories = [
            this.config.app.directory,
            this.config.app.archive,
            this.config.api.directory,
            this.config.api.archive
        ];

        for (const directory of directories) {
            fs.mkdirSync(directory, {
                recursive: true,
                mode: 0o750
            });
        }

        this.initialized = true;
        return this;
    }

    _normalizeKey(key) {
        return String(key)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }

    _isSensitiveKey(key) {
        const normalized = this._normalizeKey(key);

        for (const secret of this.redactKeys) {
            if (
                normalized.includes(
                    this._normalizeKey(secret)
                )
            ) {
                return true;
            }
        }

        return false;
    }

    _redact(value, key = "", depth = 0, seen = new WeakSet()) {
        if (this._isSensitiveKey(key)) {
            return "[REDACTED]";
        }

        if (value === null || value === undefined) {
            return value;
        }

        if (depth > 12) {
            return "[MAX_DEPTH]";
        }

        if (typeof value === "string") {
            return value
                .replace(
                    /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
                    "Bearer [REDACTED]"
                )
                .replace(
                    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
                    "[PRIVATE KEY REDACTED]"
                );
        }

        if (
            typeof value === "number" ||
            typeof value === "boolean"
        ) {
            return value;
        }

        if (typeof value === "bigint") {
            return value.toString();
        }

        if (typeof value !== "object") {
            return String(value);
        }

        if (seen.has(value)) {
            return "[Circular]";
        }

        seen.add(value);

        if (Array.isArray(value)) {
            return value.map(item =>
                this._redact(item, "", depth + 1, seen)
            );
        }

        const result = {};

        for (const [childKey, childValue] of Object.entries(value)) {
            result[childKey] = this._redact(
                childValue,
                childKey,
                depth + 1,
                seen
            );
        }

        return result;
    }

    _getTarget(category, level) {
        if (category === "api") {
            if (level === "ERROR" || level === "FATAL") {
                return {
                    file: this.config.api.errors,
                    archive: this.config.api.archive,
                    rotate: true
                };
            }

            if (level === "DEBUG" || level === "INFO") {
                return {
                    file: this.config.api.requests,
                    archive: this.config.api.archive,
                    rotate: true
                };
            }

            return {
                file: this.config.api.responses,
                archive: this.config.api.archive,
                rotate: true
            };
        }

        if (level === "ERROR" || level === "FATAL") {
            return {
                file: this.config.app.error,
                archive: this.config.app.archive,
                rotate: true
            };
        }

        return {
            file: this.config.app.current,
            archive: this.config.app.archive,
            rotate: true
        };
    }

    _rotate(target) {
        if (!target.rotate || !fs.existsSync(target.file)) {
            return;
        }

        const stats = fs.statSync(target.file);

        if (stats.size < this.config.maxFileSize) {
            return;
        }

        const timestamp = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

        const archiveName =
            `${path.basename(target.file)}.${timestamp}.${crypto.randomUUID()}.jsonl`;

        const archivePath = path.join(
            target.archive,
            archiveName
        );

        fs.renameSync(target.file, archivePath);

        this._pruneArchives(target.archive);
    }

    _pruneArchives(directory) {
        const files = fs.readdirSync(directory)
            .filter(name => name.endsWith(".jsonl"))
            .map(name => {
                const fullPath = path.join(directory, name);

                return {
                    path: fullPath,
                    modified: fs.statSync(fullPath).mtimeMs
                };
            })
            .sort((a, b) => b.modified - a.modified);

        for (const item of files.slice(this.config.maxArchiveFiles)) {
            fs.unlinkSync(item.path);
        }
    }

    _buildEntry(level, event, metadata, category) {
        if (!LEVELS.has(level)) {
            throw new Error(`Invalid log level: ${level}`);
        }

        if (typeof event !== "string" || !event.trim()) {
            throw new TypeError("Log event is required");
        }

        if (!["app", "api"].includes(category)) {
            throw new Error("Invalid log category");
        }

        if (
            metadata !== undefined &&
            metadata !== null &&
            (typeof metadata !== "object" || Array.isArray(metadata))
        ) {
            throw new TypeError("Log metadata must be an object");
        }

        return {
            timestamp: new Date().toISOString(),
            level,
            event: event.slice(0, 500),
            category,
            metadata: this._redact(metadata || {}),
            service: this.config.service,
            version: this.config.version,
            environment: this.config.environment,
            pid: process.pid,
            id: crypto.randomUUID()
        };
    }

    async _append(target, entry) {
        this.initialize();

        const line = JSON.stringify(entry) + "\n";

        this.pendingWrites++;

        try {
            this._rotate(target);

            await fs.promises.appendFile(
                target.file,
                line,
                {
                    encoding: "utf8",
                    mode: 0o640
                }
            );

            if (this.config.console) {
                console.log(
                    `[${entry.level}] ${entry.event}`
                );
            }

            return entry.id;
        } catch (error) {
            this.failedWrites++;

            console.error(
                "[BXS LOGGER FAILURE]",
                error.message
            );

            throw error;
        } finally {
            this.pendingWrites--;
        }
    }

    log(level, event, metadata = {}, category = "app") {
        const normalizedLevel = String(level).toUpperCase();

        const entry = this._buildEntry(
            normalizedLevel,
            event,
            metadata,
            category
        );

        const target = this._getTarget(
            normalizedLevel === "SUCCESS"
                ? category
                : category,
            normalizedLevel
        );

        const operation = () => this._append(target, entry);

        this.queue = this.queue.then(
            operation,
            operation
        );

        return this.queue;
    }

    debug(event, metadata = {}, category = "app") {
        return this.log("DEBUG", event, metadata, category);
    }

    info(event, metadata = {}, category = "app") {
        return this.log("INFO", event, metadata, category);
    }

    success(event, metadata = {}, category = "app") {
        return this.log("SUCCESS", event, metadata, category);
    }

    warn(event, metadata = {}, category = "app") {
        return this.log("WARN", event, metadata, category);
    }

    error(event, metadata = {}, category = "app") {
        return this.log("ERROR", event, metadata, category);
    }

    fatal(event, metadata = {}, category = "app") {
        return this.log("FATAL", event, metadata, category);
    }

    async flush() {
        await this.queue;
    }

    health() {
        return {
            online: this.initialized,
            version: this.config.version,
            format: this.config.format,
            failedWrites: this.failedWrites,
            pendingWrites: this.pendingWrites,
            storageMode: "LOCAL_FILES",
            durable: false,
            timestamp: Date.now()
        };
    }
}

module.exports = Logger;
