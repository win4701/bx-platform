
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY CLEANUP SCRIPT
Version: 4.2.0
====================================================

Features:
- Allowlisted cleanup directories.
- Safe path validation.
- Dry-run mode.
- Symlink rejection.
- Protected directory checks.
- Detailed cleanup reports.
- Concurrent execution protection.
- Accurate file and directory metrics.

Important:
Only contents of explicitly allowed directories
are removed. The directories themselves remain.
*/

const fs = require("fs/promises");
const path = require("path");

class CleanupError extends Error {
    constructor(message, code = "CLEANUP_ERROR") {
        super(message);
        this.name = "CleanupError";
        this.code = code;
    }
}

class Cleanup {
    constructor(options = {}) {
        this.config = options.config || {};
        this.paths = this.config.paths || {};

        this.options = {
            dryRun: options.dryRun === true,
            directories:
                options.directories ||
                this.config.cleanup?.directories ||
                ["build"],
            allowProjectRoot:
                options.allowProjectRoot === true,
            maxEntries:
                Number.isSafeInteger(options.maxEntries) &&
                options.maxEntries > 0
                    ? options.maxEntries
                    : 10000
        };

        this.projectRoot = path.resolve(
            options.projectRoot ||
            this.config.projectRoot ||
            process.cwd()
        );

        this.running = false;
        this.lastReport = null;

        this.metrics = this._emptyMetrics();
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    _emptyMetrics() {
        return {
            directories: 0,
            files: 0,
            symlinks: 0,
            deleted: 0,
            skipped: 0,
            errors: 0
        };
    }

    statistics() {
        return { ...this.metrics };
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateDirectoryKeys() {
        if (!Array.isArray(this.options.directories)) {
            throw new CleanupError(
                "cleanup.directories must be an array.",
                "INVALID_DIRECTORY_LIST"
            );
        }

        const allowedKeys = new Set([
            "build",
            "artifacts",
            "packages",
            "logs"
        ]);

        const unique = new Set();

        for (const key of this.options.directories) {
            if (
                typeof key !== "string" ||
                !allowedKeys.has(key)
            ) {
                throw new CleanupError(
                    `Cleanup directory is not allowed: ${String(key)}`,
                    "DIRECTORY_NOT_ALLOWED"
                );
            }

            if (unique.has(key)) {
                throw new CleanupError(
                    `Duplicate cleanup directory: ${key}`,
                    "DUPLICATE_DIRECTORY"
                );
            }

            unique.add(key);

            if (
                typeof this.paths[key] !== "string" ||
                !this.paths[key].trim()
            ) {
                throw new CleanupError(
                    `config.paths.${key} is not configured.`,
                    "DIRECTORY_NOT_CONFIGURED"
                );
            }
        }

        return [...unique];
    }

    _resolveDirectory(directory) {
        if (
            typeof directory !== "string" ||
            !directory.trim()
        ) {
            throw new CleanupError(
                "Cleanup directory must be a non-empty string.",
                "INVALID_DIRECTORY"
            );
        }

        if (directory.includes("\0")) {
            throw new CleanupError(
                "Null bytes are not allowed in paths.",
                "INVALID_DIRECTORY"
            );
        }

        return path.resolve(directory);
    }

    _isInside(parent, target) {
        const relative = path.relative(parent, target);

        return (
            relative === "" ||
            (
                relative !== ".." &&
                !relative.startsWith(`..${path.sep}`) &&
                !path.isAbsolute(relative)
            )
        );
    }

    _validateTarget(target) {
        const resolved = this._resolveDirectory(target);

        const filesystemRoot = path.parse(resolved).root;

        if (resolved === filesystemRoot) {
            throw new CleanupError(
                "Refusing to clean a filesystem root.",
                "PROTECTED_PATH"
            );
        }

        if (resolved === this.projectRoot) {
            throw new CleanupError(
                "Refusing to clean the project root.",
                "PROTECTED_PATH"
            );
        }

        if (
            !this.options.allowProjectRoot &&
            this._isInside(resolved, this.projectRoot)
        ) {
            throw new CleanupError(
                "Refusing to clean a parent of the project root.",
                "PROTECTED_PATH"
            );
        }

        return resolved;
    }

    /*
    ==========================================
    ROOT VALIDATION
    ==========================================
    */

    async _prepareDirectory(directory) {
        const target = this._validateTarget(directory);

        let stat;

        try {
            stat = await fs.lstat(target);
        } catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }

            if (this.options.dryRun) {
                return {
                    target,
                    exists: false
                };
            }

            await fs.mkdir(target, {
                recursive: true
            });

            stat = await fs.lstat(target);
        }

        if (stat.isSymbolicLink()) {
            throw new CleanupError(
                `Refusing to clean a symbolic-link directory: ${target}`,
                "SYMLINK_DIRECTORY"
            );
        }

        if (!stat.isDirectory()) {
            throw new CleanupError(
                `Cleanup target is not a directory: ${target}`,
                "NOT_A_DIRECTORY"
            );
        }

        const realTarget = await fs.realpath(target);

        if (
            !this.options.allowProjectRoot &&
            (
                realTarget === this.projectRoot ||
                this._isInside(realTarget, this.projectRoot)
            )
        ) {
            throw new CleanupError(
                "Resolved cleanup path overlaps the protected project root.",
                "PROTECTED_REAL_PATH"
            );
        }

        return {
            target,
            realTarget,
            exists: true
        };
    }

    /*
    ==========================================
    ENTRY DELETION
    ==========================================
    */

    async _removeEntry(target, report) {
        const stat = await fs.lstat(target);

        if (stat.isSymbolicLink()) {
            this.metrics.symlinks++;

            if (this.options.dryRun) {
                this.metrics.skipped++;

                report.actions.push({
                    path: target,
                    type: "symlink",
                    action: "SKIPPED",
                    reason: "Symbolic links are not followed or deleted."
                });

                return;
            }

            throw new CleanupError(
                `Symbolic link encountered during cleanup: ${target}`,
                "SYMLINK_ENTRY"
            );
        }

        if (stat.isDirectory()) {
            this.metrics.directories++;

            if (this.options.dryRun) {
                this.metrics.skipped++;

                report.actions.push({
                    path: target,
                    type: "directory",
                    action: "WOULD_DELETE"
                });

                return;
            }

            await fs.rm(target, {
                recursive: true,
                force: false,
                maxRetries: 2,
                retryDelay: 100
            });

            this.metrics.deleted++;

            report.actions.push({
                path: target,
                type: "directory",
                action: "DELETED"
            });

            return;
        }

        if (stat.isFile()) {
            this.metrics.files++;

            if (this.options.dryRun) {
                this.metrics.skipped++;

                report.actions.push({
                    path: target,
                    type: "file",
                    action: "WOULD_DELETE"
                });

                return;
            }

            await fs.unlink(target);

            this.metrics.deleted++;

            report.actions.push({
                path: target,
                type: "file",
                action: "DELETED"
            });

            return;
        }

        throw new CleanupError(
            `Unsupported filesystem entry: ${target}`,
            "UNSUPPORTED_ENTRY"
        );
    }

    /*
    ==========================================
    CLEAN DIRECTORY
    ==========================================
    */

    async cleanDirectory(directory, report) {
        let prepared;

        try {
            prepared = await this._prepareDirectory(directory);

            if (!prepared.exists) {
                report.cleaned.push({
                    directory: prepared.target,
                    status: "SKIPPED",
                    reason: "Directory does not exist."
                });

                return;
            }

            const entries = await fs.readdir(
                prepared.target,
                {
                    withFileTypes: true
                }
            );

            if (entries.length > this.options.maxEntries) {
                throw new CleanupError(
                    `Directory exceeds the entry limit: ${prepared.target}`,
                    "ENTRY_LIMIT_EXCEEDED"
                );
            }

            this.metrics.directories++;

            const deletedBefore = this.metrics.deleted;
            const skippedBefore = this.metrics.skipped;

            for (const entry of entries) {
                const target = path.join(
                    prepared.target,
                    entry.name
                );

                try {
                    await this._removeEntry(target, report);
                } catch (error) {
                    this.metrics.errors++;

                    report.errors.push({
                        directory: prepared.target,
                        target,
                        code: error.code || "DELETE_FAILED",
                        error: error.message
                    });
                }
            }

            report.cleaned.push({
                directory: prepared.target,
                entries: entries.length,
                deleted:
                    this.metrics.deleted - deletedBefore,
                skipped:
                    this.metrics.skipped - skippedBefore,
                status:
                    this.metrics.errors === 0
                        ? "OK"
                        : "PARTIAL"
            });

        } catch (error) {
            this.metrics.errors++;

            report.errors.push({
                directory,
                code: error.code || "CLEAN_DIRECTORY_FAILED",
                error: error.message
            });
        }
    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run(options = {}) {
        if (this.running) {
            throw new CleanupError(
                "A cleanup operation is already running.",
                "CLEANUP_ALREADY_RUNNING"
            );
        }

        this.running = true;
        this.metrics = this._emptyMetrics();

        const startedAt = Date.now();

        const report = {
            success: false,
            dryRun:
                options.dryRun === undefined
                    ? this.options.dryRun
                    : options.dryRun === true,
            startedAt,
            finishedAt: null,
            cleaned: [],
            actions: [],
            errors: [],
            statistics: null
        };

        const originalDryRun = this.options.dryRun;

        try {
            this.options.dryRun = report.dryRun;

            const keys = this._validateDirectoryKeys();

            for (const key of keys) {
                await this.cleanDirectory(
                    this.paths[key],
                    report
                );
            }

            report.success =
                report.errors.length === 0;

            return report;

        } catch (error) {
            report.success = false;

            report.errors.push({
                code: error.code || "CLEANUP_FAILED",
                error: error.message
            });

            this.metrics.errors++;

            return report;

        } finally {
            this.options.dryRun = originalDryRun;

            report.finishedAt = Date.now();
            report.durationMs =
                report.finishedAt - startedAt;

            report.statistics = this.statistics();

            this.lastReport = report;
            this.running = false;
        }
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: !this.running,
            running: this.running,
            service: "deploy-cleanup",
            state: this.running ? "RUNNING" : "IDLE",
            statistics: this.statistics(),
            lastRun: this.lastReport
                ? {
                    success: this.lastReport.success,
                    startedAt: this.lastReport.startedAt,
                    finishedAt: this.lastReport.finishedAt
                }
                : null,
            timestamp: Date.now()
        };
    }
}

module.exports = Cleanup;
module.exports.CleanupError = CleanupError;
