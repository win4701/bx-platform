
"use strict";

/*
====================================================
BXS NETWORK
PRE-DEPLOY SCRIPT
Version: 4.2.0
====================================================

Features:
- Runtime environment validation.
- Configuration validation.
- Safe directory preparation.
- Dependency resolution.
- Disk-space verification.
- Filesystem permission checks.
- Structured execution report.
- Fail-fast behavior with detailed errors.
*/

const fs = require("fs/promises");
const path = require("path");

class PreDeployError extends Error {
    constructor(message, code = "PREDEPLOY_ERROR", details = {}) {
        super(message);

        this.name = "PreDeployError";
        this.code = code;
        this.details = details;
    }
}

class PreDeploy {
    constructor(options = {}) {
        this.config = options.config || {};
        this.paths = this.config.paths || {};

        this.options = {
            requiredNodeMajor:
                options.requiredNodeMajor ?? 18,

            requiredEnv:
                options.requiredEnv ||
                this.config.predeploy?.requiredEnv ||
                [],

            requiredDependencies:
                options.requiredDependencies ||
                this.config.predeploy?.requiredDependencies ||
                [],

            requiredDirectories:
                options.requiredDirectories ||
                [
                    "build",
                    "artifacts",
                    "packages",
                    "backups",
                    "logs"
                ],

            minimumFreeBytes:
                options.minimumFreeBytes ??
                this.config.predeploy?.minimumFreeBytes ??
                0,

            checkPermissions:
                options.checkPermissions !== false,

            createDirectories:
                options.createDirectories !== false,

            projectRoot: path.resolve(
                options.projectRoot ||
                this.config.projectRoot ||
                process.cwd()
            )
        };

        this.running = false;
        this.lastReport = null;
    }

    /*
    ==========================================
    REPORT HELPERS
    ==========================================
    */

    _createReport(context = {}) {
        return {
            success: false,
            environment:
                process.env.NODE_ENV || "development",
            context: {
                deploymentId:
                    context.deploymentId || null
            },
            startedAt: Date.now(),
            finishedAt: null,
            durationMs: null,
            steps: [],
            errors: []
        };
    }

    _step(report, name, status, details = {}) {
        const step = {
            name,
            status,
            timestamp: Date.now(),
            ...details
        };

        report.steps.push(step);

        return step;
    }

    _fail(report, name, error) {
        this._step(report, name, "FAILED", {
            code: error.code || "CHECK_FAILED",
            error: error.message,
            details: error.details || undefined
        });

        report.errors.push({
            step: name,
            code: error.code || "CHECK_FAILED",
            message: error.message,
            details: error.details || undefined
        });

        throw error;
    }

    /*
    ==========================================
    VALIDATION HELPERS
    ==========================================
    */

    _validateStringArray(value, name) {
        if (!Array.isArray(value)) {
            throw new PreDeployError(
                `${name} must be an array.`,
                "INVALID_CONFIGURATION"
            );
        }

        for (const item of value) {
            if (
                typeof item !== "string" ||
                !item.trim()
            ) {
                throw new PreDeployError(
                    `${name} contains an invalid entry.`,
                    "INVALID_CONFIGURATION"
                );
            }
        }

        return value;
    }

    _validateMinimumDiskSpace() {
        const value = this.options.minimumFreeBytes;

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new PreDeployError(
                "minimumFreeBytes must be a non-negative safe integer.",
                "INVALID_DISK_REQUIREMENT"
            );
        }

        return value;
    }

    /*
    ==========================================
    ENVIRONMENT
    ==========================================
    */

    async checkEnvironment(report) {
        try {
            const match =
                /^v?(\d+)\./.exec(process.version);

            if (!match) {
                throw new PreDeployError(
                    "Unable to determine the Node.js version.",
                    "NODE_VERSION_UNKNOWN"
                );
            }

            const nodeMajor = Number(match[1]);

            if (
                nodeMajor < this.options.requiredNodeMajor
            ) {
                throw new PreDeployError(
                    `Node.js ${this.options.requiredNodeMajor}+ is required. Current version: ${process.version}`,
                    "NODE_VERSION_UNSUPPORTED"
                );
            }

            const requiredEnv = this._validateStringArray(
                this.options.requiredEnv,
                "requiredEnv"
            );

            const missing = requiredEnv.filter(
                key =>
                    typeof process.env[key] !== "string" ||
                    !process.env[key].trim()
            );

            if (missing.length > 0) {
                throw new PreDeployError(
                    `Missing required environment variables: ${missing.join(", ")}`,
                    "ENVIRONMENT_VARIABLES_MISSING",
                    {
                        missing
                    }
                );
            }

            this._step(report, "environment", "OK", {
                nodeVersion: process.version,
                nodeMajor,
                environment:
                    process.env.NODE_ENV || "development",
                requiredVariables: requiredEnv.length
            });

        } catch (error) {
            this._fail(report, "environment", error);
        }
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    async validateConfiguration(report) {
        try {
            if (
                !this.config ||
                typeof this.config !== "object" ||
                Array.isArray(this.config)
            ) {
                throw new PreDeployError(
                    "Deployment configuration must be an object.",
                    "INVALID_CONFIG"
                );
            }

            if (
                !this.config.paths ||
                typeof this.config.paths !== "object" ||
                Array.isArray(this.config.paths)
            ) {
                throw new PreDeployError(
                    "config.paths must be an object.",
                    "INVALID_CONFIG_PATHS"
                );
            }

            const directoryKeys =
                this._validateStringArray(
                    this.options.requiredDirectories,
                    "requiredDirectories"
                );

            const invalidPaths = [];

            for (const key of directoryKeys) {
                const value = this.paths[key];

                if (
                    typeof value !== "string" ||
                    !value.trim()
                ) {
                    invalidPaths.push(key);
                }
            }

            if (invalidPaths.length > 0) {
                throw new PreDeployError(
                    `Missing configured paths: ${invalidPaths.join(", ")}`,
                    "REQUIRED_PATHS_MISSING",
                    {
                        missing: invalidPaths
                    }
                );
            }

            this._validateMinimumDiskSpace();

            const dependencies =
                this._validateStringArray(
                    this.options.requiredDependencies,
                    "requiredDependencies"
                );

            this._step(report, "configuration", "OK", {
                configuredDirectories: directoryKeys,
                requiredDependencies: dependencies.length,
                minimumFreeBytes:
                    this.options.minimumFreeBytes
            });

        } catch (error) {
            this._fail(report, "configuration", error);
        }
    }

    /*
    ==========================================
    SAFE DIRECTORY CREATION
    ==========================================
    */

    async _ensureSafeDirectory(directory) {
        if (
            typeof directory !== "string" ||
            !directory.trim()
        ) {
            throw new PreDeployError(
                "Directory path is invalid.",
                "INVALID_DIRECTORY_PATH"
            );
        }

        if (directory.includes("\0")) {
            throw new PreDeployError(
                "Directory path contains a null byte.",
                "INVALID_DIRECTORY_PATH"
            );
        }

        const target = path.resolve(directory);
        const root = path.parse(target).root;

        if (target === root) {
            throw new PreDeployError(
                "Filesystem root cannot be used as a deployment directory.",
                "PROTECTED_DIRECTORY"
            );
        }

        const relative = path.relative(root, target);
        const segments = relative
            .split(path.sep)
            .filter(Boolean);

        let current = root;

        for (const segment of segments) {
            current = path.join(current, segment);

            let stat;

            try {
                stat = await fs.lstat(current);
            } catch (error) {
                if (error.code !== "ENOENT") {
                    throw error;
                }

                if (!this.options.createDirectories) {
                    throw new PreDeployError(
                        `Required directory does not exist: ${current}`,
                        "DIRECTORY_MISSING"
                    );
                }

                try {
                    await fs.mkdir(current);
                } catch (mkdirError) {
                    if (mkdirError.code !== "EEXIST") {
                        throw mkdirError;
                    }
                }

                stat = await fs.lstat(current);
            }

            if (stat.isSymbolicLink()) {
                throw new PreDeployError(
                    `Symbolic links are not allowed in deployment paths: ${current}`,
                    "SYMLINK_DIRECTORY"
                );
            }

            if (!stat.isDirectory()) {
                throw new PreDeployError(
                    `Path component is not a directory: ${current}`,
                    "INVALID_DIRECTORY_COMPONENT"
                );
            }
        }

        const realPath = await fs.realpath(target);

        return {
            path: target,
            realPath
        };
    }

    /*
    ==========================================
    DIRECTORIES
    ==========================================
    */

    async prepareDirectories(report) {
        try {
            const keys = this._validateStringArray(
                this.options.requiredDirectories,
                "requiredDirectories"
            );

            const prepared = [];

            for (const key of keys) {
                const directory = this.paths[key];

                const result =
                    await this._ensureSafeDirectory(directory);

                prepared.push({
                    key,
                    path: result.path,
                    realPath: result.realPath
                });
            }

            this._step(report, "directories", "OK", {
                count: prepared.length,
                directories: prepared
            });

            return prepared;

        } catch (error) {
            this._fail(report, "directories", error);
        }
    }

    /*
    ==========================================
    DEPENDENCIES
    ==========================================
    */

    async checkDependencies(report) {
        try {
            const dependencies =
                this._validateStringArray(
                    this.options.requiredDependencies,
                    "requiredDependencies"
                );

            const resolved = [];
            const missing = [];

            for (const dependency of dependencies) {
                try {
                    const resolvedPath =
                        require.resolve(dependency, {
                            paths: [process.cwd()]
                        });

                    resolved.push({
                        name: dependency,
                        path: resolvedPath
                    });

                } catch (error) {
                    if (
                        error.code === "MODULE_NOT_FOUND" ||
                        error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED"
                    ) {
                        missing.push(dependency);
                    } else {
                        throw error;
                    }
                }
            }

            if (missing.length > 0) {
                throw new PreDeployError(
                    `Required dependencies are missing: ${missing.join(", ")}`,
                    "DEPENDENCIES_MISSING",
                    {
                        missing
                    }
                );
            }

            this._step(report, "dependencies", "OK", {
                checked: dependencies.length,
                resolved
            });

        } catch (error) {
            this._fail(report, "dependencies", error);
        }
    }

    /*
    ==========================================
    DISK SPACE
    ==========================================
    */

    async checkDisk(report, preparedDirectories = []) {
        try {
            if (typeof fs.statfs !== "function") {
                throw new PreDeployError(
                    "fs.statfs is not available in this Node.js runtime.",
                    "DISK_CHECK_UNAVAILABLE"
                );
            }

            const minimumBytes =
                this._validateMinimumDiskSpace();

            const uniquePaths = new Map();

            for (const directory of preparedDirectories) {
                const stat = await fs.statfs(
                    directory.realPath
                );

                const blockSize = Number(stat.bsize);
                const availableBlocks = Number(stat.bavail);

                if (
                    !Number.isFinite(blockSize) ||
                    !Number.isFinite(availableBlocks) ||
                    blockSize <= 0 ||
                    availableBlocks < 0
                ) {
                    throw new PreDeployError(
                        `Invalid disk statistics for ${directory.path}`,
                        "INVALID_DISK_STATISTICS"
                    );
                }

                const freeBytes =
                    blockSize * availableBlocks;

                if (!Number.isFinite(freeBytes)) {
                    throw new PreDeployError(
                        "Disk-space calculation exceeded the supported numeric range.",
                        "DISK_VALUE_OVERFLOW"
                    );
                }

                const key = `${stat.type}:${directory.realPath}`;

                uniquePaths.set(key, {
                    path: directory.path,
                    freeBytes
                });
            }

            const results = [...uniquePaths.values()];

            const insufficient = results.filter(
                item => item.freeBytes < minimumBytes
            );

            if (insufficient.length > 0) {
                throw new PreDeployError(
                    "Insufficient free disk space.",
                    "INSUFFICIENT_DISK_SPACE",
                    {
                        minimumBytes,
                        insufficient
                    }
                );
            }

            this._step(report, "disk", "OK", {
                minimumFreeBytes: minimumBytes,
                checked: results
            });

        } catch (error) {
            this._fail(report, "disk", error);
        }
    }

    /*
    ==========================================
    PERMISSIONS
    ==========================================
    */

    async checkPermissions(report, preparedDirectories = []) {
        try {
            if (!this.options.checkPermissions) {
                this._step(report, "permissions", "SKIPPED", {
                    reason: "Permission checks disabled."
                });

                return;
            }

            const results = [];

            for (const directory of preparedDirectories) {
                await fs.access(
                    directory.realPath,
                    fs.constants.R_OK |
                    fs.constants.W_OK |
                    fs.constants.X_OK
                );

                results.push({
                    path: directory.path,
                    readable: true,
                    writable: true,
                    executable: true
                });
            }

            this._step(report, "permissions", "OK", {
                checked: results
            });

        } catch (error) {
            this._fail(
                report,
                "permissions",
                new PreDeployError(
                    `Directory permission check failed: ${error.message}`,
                    "PERMISSION_CHECK_FAILED",
                    {
                        originalCode: error.code
                    }
                )
            );
        }
    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run(context = {}) {
        if (this.running) {
            throw new PreDeployError(
                "A pre-deployment check is already running.",
                "PREDEPLOY_ALREADY_RUNNING"
            );
        }

        this.running = true;

        const report = this._createReport(context);

        try {
            await this.checkEnvironment(report);

            await this.validateConfiguration(report);

            const preparedDirectories =
                await this.prepareDirectories(report);

            await this.checkDependencies(report);

            await this.checkDisk(
                report,
                preparedDirectories
            );

            await this.checkPermissions(
                report,
                preparedDirectories
            );

            report.success = true;

        } catch (error) {
            report.success = false;

            if (report.errors.length === 0) {
                report.errors.push({
                    code: error.code || "PREDEPLOY_FAILED",
                    message: error.message
                });
            }

        } finally {
            report.finishedAt = Date.now();

            report.durationMs =
                report.finishedAt - report.startedAt;

            this.lastReport = report;
            this.running = false;
        }

        return report;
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
            service: "pre-deploy",
            state: this.running ? "RUNNING" : "IDLE",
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

module.exports = PreDeploy;
module.exports.PreDeployError = PreDeployError;
