
"use strict";

/*
====================================================
BXS NETWORK
POST DEPLOY SCRIPT
Version: 4.2.0
====================================================

Features:
- Fail-closed deployment verification.
- Mandatory health checks.
- Strict deployment context validation.
- Controlled registry registration.
- Atomic JSON report writing.
- Concurrent execution protection.
- Explicit step results.
*/

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

class PostDeployError extends Error {
    constructor(message, code = "POSTDEPLOY_ERROR", cause) {
        super(message);
        this.name = "PostDeployError";
        this.code = code;

        if (cause) {
            this.cause = cause;
        }
    }
}

class PostDeploy {
    constructor(options = {}) {
        this.config = options.config || {};
        this.paths = this.config.paths || {};

        this.health = options.health;
        this.registry = options.registry;
        this.verifier = options.verifier;

        // Optional adapters for project-specific API contracts.
        this.verifyHandler = options.verifyHandler;
        this.healthHandler = options.healthHandler;
        this.registerHandler = options.registerHandler;
        this.cleanupHandler = options.cleanupHandler;

        this.requireVerification =
            options.requireVerification !== false;

        this.requireHealth =
            options.requireHealth !== false;

        this.requireRegistry =
            options.requireRegistry !== false;

        this.running = false;
        this.lastReport = null;
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateContext(context) {
        if (!context || typeof context !== "object") {
            throw new PostDeployError(
                "Deployment context is required.",
                "INVALID_CONTEXT"
            );
        }

        if (
            typeof context.deploymentId !== "string" ||
            !context.deploymentId.trim()
        ) {
            throw new PostDeployError(
                "context.deploymentId is required.",
                "INVALID_DEPLOYMENT_ID"
            );
        }

        if (
            typeof context.provider !== "string" ||
            !context.provider.trim()
        ) {
            throw new PostDeployError(
                "context.provider is required.",
                "INVALID_PROVIDER"
            );
        }

        if (
            !context.target ||
            typeof context.target !== "object"
        ) {
            throw new PostDeployError(
                "context.target is required.",
                "INVALID_TARGET"
            );
        }

        return true;
    }

    _addStep(report, name, status, details = {}) {
        const step = {
            name,
            status,
            timestamp: Date.now(),
            ...details
        };

        report.steps.push(step);

        return step;
    }

    /*
    ==========================================
    VERIFICATION
    ==========================================
    */

    async verifyDeployment(report, context) {
        let result;

        try {
            if (typeof this.verifyHandler === "function") {
                result = await this.verifyHandler(context);
            } else if (
                this.verifier &&
                typeof this.verifier.verify === "function"
            ) {
                result = await this.verifier.verify({
                    deploymentId: context.deploymentId,
                    provider: context.provider,
                    target: context.target
                });
            } else if (this.requireVerification) {
                throw new PostDeployError(
                    "A deployment verifier is required.",
                    "VERIFIER_UNAVAILABLE"
                );
            } else {
                this._addStep(
                    report,
                    "verification",
                    "SKIPPED",
                    {
                        reason: "Verification is disabled by configuration."
                    }
                );

                return true;
            }

            const verified =
                result?.success === true ||
                result?.verified === true ||
                result?.status === "VERIFIED";

            if (!verified) {
                throw new PostDeployError(
                    "Deployment verification was not successful.",
                    "VERIFICATION_FAILED"
                );
            }

            this._addStep(
                report,
                "verification",
                "OK",
                {
                    deploymentId: context.deploymentId
                }
            );

            return true;

        } catch (error) {
            this._addStep(
                report,
                "verification",
                "FAILED",
                {
                    error: error.message,
                    code: error.code || "VERIFICATION_FAILED"
                }
            );

            throw error;
        }
    }

    /*
    ==========================================
    HEALTH CHECKS
    ==========================================
    */

    async runHealthChecks(report, context) {
        let result;

        try {
            if (typeof this.healthHandler === "function") {
                result = await this.healthHandler(context);
            } else if (
                this.health &&
                typeof this.health.check === "function"
            ) {
                result = await this.health.check(context);
            } else if (this.requireHealth) {
                throw new PostDeployError(
                    "A health-check service is required.",
                    "HEALTH_SERVICE_UNAVAILABLE"
                );
            } else {
                this._addStep(
                    report,
                    "health",
                    "SKIPPED",
                    {
                        reason: "Health checks are disabled by configuration."
                    }
                );

                return true;
            }

            const healthy =
                result?.healthy === true ||
                result?.status === "HEALTHY";

            if (!healthy) {
                throw new PostDeployError(
                    "Deployment health checks failed.",
                    "HEALTH_CHECK_FAILED"
                );
            }

            this._addStep(
                report,
                "health",
                "OK",
                {
                    deploymentId: context.deploymentId
                }
            );

            return true;

        } catch (error) {
            this._addStep(
                report,
                "health",
                "FAILED",
                {
                    error: error.message,
                    code: error.code || "HEALTH_CHECK_FAILED"
                }
            );

            throw error;
        }
    }

    /*
    ==========================================
    REGISTRY
    ==========================================
    */

    async registerDeployment(report, context) {
        const metadata = {
            type: "deployment",
            deploymentId: context.deploymentId,
            name: context.name || "Deployment",
            version: context.version || null,
            target: context.target,
            provider: context.provider,
            status: "DEPLOYED",
            registeredAt: Date.now()
        };

        try {
            if (typeof this.registerHandler === "function") {
                await this.registerHandler(metadata, context);
            } else if (
                this.registry &&
                typeof this.registry.register === "function"
            ) {
                // Uses the original registry.register(metadata) contract.
                await this.registry.register(metadata);
            } else if (this.requireRegistry) {
                throw new PostDeployError(
                    "A deployment registry is required.",
                    "REGISTRY_UNAVAILABLE"
                );
            } else {
                this._addStep(
                    report,
                    "registry",
                    "SKIPPED",
                    {
                        reason: "Registry registration is disabled."
                    }
                );

                return true;
            }

            this._addStep(
                report,
                "registry",
                "OK",
                {
                    deploymentId: context.deploymentId
                }
            );

            return true;

        } catch (error) {
            this._addStep(
                report,
                "registry",
                "FAILED",
                {
                    error: error.message,
                    code: error.code || "REGISTRY_FAILED"
                }
            );

            throw error;
        }
    }

    /*
    ==========================================
    CLEANUP HOOK
    ==========================================
    */

    async cleanup(report, context) {
        try {
            if (typeof this.cleanupHandler === "function") {
                const result =
                    await this.cleanupHandler(context, report);

                if (result?.success === false) {
                    throw new PostDeployError(
                        "Post-deployment cleanup failed.",
                        "CLEANUP_FAILED"
                    );
                }
            }

            this._addStep(
                report,
                "cleanup",
                "OK"
            );

            return true;

        } catch (error) {
            this._addStep(
                report,
                "cleanup",
                "FAILED",
                {
                    error: error.message,
                    code: error.code || "CLEANUP_FAILED"
                }
            );

            throw error;
        }
    }

    /*
    ==========================================
    REPORT PATH
    ==========================================
    */

    _getReportDirectory() {
        if (
            typeof this.paths.logs !== "string" ||
            !this.paths.logs.trim()
        ) {
            return null;
        }

        return path.resolve(this.paths.logs);
    }

    _createReportFile(directory, deploymentId) {
        const safeId = deploymentId.replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        ).slice(0, 80);

        const uniqueId = crypto.randomUUID();

        return path.join(
            directory,
            `deploy-${safeId}-${uniqueId}.json`
        );
    }

    /*
    ==========================================
    ATOMIC REPORT WRITING
    ==========================================
    */

    async writeReport(report, context) {
        const directory = this._getReportDirectory();

        if (!directory) {
            this._addStep(
                report,
                "report",
                "SKIPPED",
                {
                    reason: "config.paths.logs is not configured."
                }
            );

            return null;
        }

        let tempFile = null;

        try {
            await fs.mkdir(directory, {
                recursive: true
            });

            const directoryStat =
                await fs.lstat(directory);

            if (
                directoryStat.isSymbolicLink() ||
                !directoryStat.isDirectory()
            ) {
                throw new PostDeployError(
                    "Report directory must be a real directory.",
                    "INVALID_REPORT_DIRECTORY"
                );
            }

            const realDirectory =
                await fs.realpath(directory);

            const reportFile = this._createReportFile(
                realDirectory,
                context.deploymentId
            );

            tempFile = path.join(
                realDirectory,
                `.tmp-${crypto.randomUUID()}.json`
            );

            const payload = JSON.stringify(
                report,
                null,
                2
            );

            const handle = await fs.open(
                tempFile,
                "wx",
                0o600
            );

            try {
                await handle.writeFile(payload, "utf8");
                await handle.sync();
            } finally {
                await handle.close();
            }

            await fs.rename(tempFile, reportFile);
            tempFile = null;

            // Record the final report path in memory.
            report.report = reportFile;

            this._addStep(
                report,
                "report",
                "OK",
                {
                    file: reportFile
                }
            );

            return reportFile;

        } catch (error) {
            this._addStep(
                report,
                "report",
                "FAILED",
                {
                    error: error.message,
                    code: error.code || "REPORT_WRITE_FAILED"
                }
            );

            throw error;

        } finally {
            if (tempFile) {
                await fs.rm(tempFile, {
                    force: true
                }).catch(() => {});
            }
        }
    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run(context = {}) {
        if (this.running) {
            throw new PostDeployError(
                "A post-deployment operation is already running.",
                "POSTDEPLOY_ALREADY_RUNNING"
            );
        }

        this.running = true;

        const startedAt = Date.now();

        const report = {
            success: false,
            deployment: context.deployment || null,
            deploymentId: context.deploymentId || null,
            provider: context.provider || null,
            startedAt,
            finishedAt: null,
            durationMs: null,
            steps: [],
            errors: []
        };

        let primaryError = null;

        try {
            this._validateContext(context);

            await this.verifyDeployment(report, context);

            await this.runHealthChecks(report, context);

            await this.registerDeployment(report, context);

            await this.cleanup(report, context);

            report.success = true;

        } catch (error) {
            primaryError = error;

            report.success = false;

            report.errors.push({
                code: error.code || "POSTDEPLOY_FAILED",
                message: error.message
            });

        } finally {
            report.finishedAt = Date.now();

            report.durationMs =
                report.finishedAt - startedAt;

            /*
            Persist the final report after all steps.
            The report step is added after writing,
            so persisted content is finalized below.
            */

            try {
                const reportPath =
                    await this.writeReport(report, context);

                if (reportPath) {
                    report.report = reportPath;

                    // Rewrite once so the persisted report
                    // also contains the successful report step.
                    await this._rewriteFinalReport(report, reportPath);
                }
            } catch (error) {
                report.success = false;

                report.errors.push({
                    code: error.code || "REPORT_WRITE_FAILED",
                    message: error.message
                });

                if (!primaryError) {
                    primaryError = error;
                }
            }

            this.lastReport = report;
            this.running = false;
        }

        return report;
    }

    /*
    ==========================================
    FINAL REPORT UPDATE
    ==========================================
    */

    async _rewriteFinalReport(report, reportPath) {
        const directory = path.dirname(reportPath);

        const tempFile = path.join(
            directory,
            `.tmp-${crypto.randomUUID()}.json`
        );

        try {
            const payload = JSON.stringify(
                report,
                null,
                2
            );

            const handle = await fs.open(
                tempFile,
                "wx",
                0o600
            );

            try {
                await handle.writeFile(payload, "utf8");
                await handle.sync();
            } finally {
                await handle.close();
            }

            await fs.rename(tempFile, reportPath);

        } catch (error) {
            await fs.rm(tempFile, {
                force: true
            }).catch(() => {});

            throw error;
        }
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    healthStatus() {
        return {
            online: !this.running,
            running: this.running,
            service: "post-deploy",
            lastRun: this.lastReport
                ? {
                    success: this.lastReport.success,
                    deploymentId:
                        this.lastReport.deploymentId,
                    finishedAt:
                        this.lastReport.finishedAt
                }
                : null,
            timestamp: Date.now()
        };
    }
}

module.exports = PostDeploy;
module.exports.PostDeployError = PostDeployError;
