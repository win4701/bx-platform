"use strict";

/*
 * BXS NETWORK CENTRAL LOGGING ENGINE
 * Version: 4.2.0
 * JSON Lines, redaction, serialized writes, operational rotation.
 * Audit/security/system evidence is never auto-pruned or rotated here.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const baseConfig = require("./config");

const SENSITIVE_KEYS = new Set([
    "password", "passwd", "token", "authorization", "secret",
    "privatekey", "private_key", "mnemonic", "seed", "api_key",
    "apikey", "signature", "cookie", "set-cookie", "accesskey",
    "refresh_token", "clientsecret"
]);

class Logger {
    constructor(options = {}) {
        this.config = { ...baseConfig, ...options };
        this.initialized = false;
        this.queue = Promise.resolve();
        this.failedWrites = 0;
        this.pendingWrites = 0;
        this.lastWriteAt = null;
        this.lastError = null;
        this.redactKeys = new Set(SENSITIVE_KEYS);
    }

    initialize() {
        if (this.initialized) return this;
        const dirs = [
            this.config.app.directory,
            this.config.app.archive,
            this.config.api.directory,
            this.config.api.archive,
            this.config.audit.directory,
            this.config.security.directory,
            this.config.system.directory
        ];
        for (const dir of new Set(dirs)) {
            fs.mkdirSync(dir, { recursive: true, mode: 0o750 });
        }
        this.initialized = true;
        return this;
    }

    _normalizeKey(key) {
        return String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    _isSensitiveKey(key) {
        const normalized = this._normalizeKey(key);
        for (const item of this.redactKeys) {
            if (normalized.includes(this._normalizeKey(item))) return true;
        }
        return false;
    }

    _redact(value, key = "", depth = 0, ancestors = new WeakSet()) {
        if (this._isSensitiveKey(key)) return "[REDACTED]";
        if (value === null || value === undefined) return value;
        if (depth > this.config.maxMetadataDepth) return "[MAX_DEPTH]";
        if (typeof value === "string") {
            return value
                .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
                .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[PRIVATE KEY REDACTED]");
        }
        if (["number", "boolean"].includes(typeof value)) return value;
        if (typeof value === "bigint") return value.toString();
        if (typeof value !== "object") return String(value);

        if (ancestors.has(value)) return "[Circular]";
        ancestors.add(value);
        let result;
        if (Array.isArray(value)) {
            result = value.map(item => this._redact(item, "", depth + 1, ancestors));
        } else {
            result = {};
            for (const [childKey, childValue] of Object.entries(value)) {
                result[childKey] = this._redact(childValue, childKey, depth + 1, ancestors);
            }
        }
        ancestors.delete(value);
        return result;
    }

    _buildEntry(level, event, metadata, category) {
        if (!this.config.levels.includes(level)) throw new Error(`Invalid log level: ${level}`);
        if (typeof event !== "string" || !event.trim()) throw new TypeError("Log event is required");
        if (!["app", "api", "audit", "security", "system"].includes(category)) {
            throw new Error(`Invalid log category: ${category}`);
        }
        if (metadata !== undefined && metadata !== null &&
            (typeof metadata !== "object" || Array.isArray(metadata))) {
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

    _getTarget(category, level) {
        if (category === "audit") return { file: this.config.audit.file, rotate: false };
        if (category === "security") return { file: this.config.security.file, rotate: false };
        if (category === "system") return { file: this.config.system.file, rotate: false };

        if (category === "api") {
            if (level === "ERROR" || level === "FATAL") {
                return { file: this.config.api.errors, archive: this.config.api.archive, rotate: true };
            }
            if (level === "DEBUG" || level === "INFO") {
                return { file: this.config.api.requests, archive: this.config.api.archive, rotate: true };
            }
            return { file: this.config.api.responses, archive: this.config.api.archive, rotate: true };
        }

        if (level === "ERROR" || level === "FATAL") {
            return { file: this.config.app.error, archive: this.config.app.archive, rotate: true };
        }
        return { file: this.config.app.current, archive: this.config.app.archive, rotate: true };
    }

    _rotate(target) {
        if (!target.rotate || !fs.existsSync(target.file)) return;
        const stat = fs.statSync(target.file);
        if (!stat.isFile() || stat.size < this.config.maxFileSize) return;

        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const archiveName = `${path.basename(target.file)}.${stamp}.${crypto.randomUUID()}.jsonl`;
        fs.renameSync(target.file, path.join(target.archive, archiveName));
        this._pruneArchives(target.archive);
    }

    _pruneArchives(directory) {
        const files = fs.readdirSync(directory)
            .filter(name => /\.jsonl$/i.test(name))
            .map(name => {
                const fullPath = path.join(directory, name);
                return { fullPath, mtime: fs.statSync(fullPath).mtimeMs };
            })
            .sort((a, b) => b.mtime - a.mtime);

        for (const item of files.slice(this.config.maxArchiveFiles)) {
            fs.unlinkSync(item.fullPath);
        }
    }

    async _append(target, entry) {
        this.initialize();
        const line = JSON.stringify(entry) + "\n";
        this.pendingWrites++;
        try {
            this._rotate(target);
            await fs.promises.appendFile(target.file, line, { encoding: "utf8", mode: 0o640 });
            this.lastWriteAt = new Date().toISOString();
            this.lastError = null;
            if (this.config.console) console.log(`[${entry.level}] ${entry.category}: ${entry.event}`);
            return entry.id;
        } catch (error) {
            this.failedWrites++;
            this.lastError = error.message;
            console.error("[BXS LOGGER FAILURE]", error.message);
            throw error;
        } finally {
            this.pendingWrites--;
        }
    }

    log(level, event, metadata = {}, category = "app") {
        const normalized = String(level).toUpperCase();
        const entry = this._buildEntry(normalized, event, metadata, category);
        const target = this._getTarget(category, normalized);
        const operation = () => this._append(target, entry);
        this.queue = this.queue.then(operation, operation);
        return this.queue;
    }

    debug(event, metadata = {}, category = "app") { return this.log("DEBUG", event, metadata, category); }
    info(event, metadata = {}, category = "app") { return this.log("INFO", event, metadata, category); }
    success(event, metadata = {}, category = "app") { return this.log("SUCCESS", event, metadata, category); }
    warn(event, metadata = {}, category = "app") { return this.log("WARN", event, metadata, category); }
    error(event, metadata = {}, category = "app") { return this.log("ERROR", event, metadata, category); }
    fatal(event, metadata = {}, category = "app") { return this.log("FATAL", event, metadata, category); }
    audit(event, metadata = {}) { return this.log("INFO", event, metadata, "audit"); }
    security(event, metadata = {}) { return this.log("WARN", event, metadata, "security"); }
    system(event, metadata = {}) { return this.log("INFO", event, metadata, "system"); }

    async flush() { await this.queue; }

    health() {
        return {
            online: this.initialized,
            version: this.config.version,
            format: this.config.format,
            failedWrites: this.failedWrites,
            pendingWrites: this.pendingWrites,
            lastWriteAt: this.lastWriteAt,
            lastError: this.lastError,
            storageMode: "LOCAL_FILES",
            durable: false,
            multiProcessSafe: false,
            timestamp: new Date().toISOString()
        };
    }
}

module.exports = Logger;
