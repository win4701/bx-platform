
"use strict";

/*
=========================================================
BXS NETWORK
DEPLOYMENT ENGINE
Version: 4.2.1
=========================================================

Improvements:
- Separate deployment concurrency control
- Mandatory post-deployment verification
- Safer lifecycle and graceful shutdown
- Improved idempotency handling
- Partial-failure tracking
- Operation tracking and history
- Safer event handling
- Explicit dependency validation
- CommonJS compatibility

IMPORTANT:
- Verification adapter must match verifier.js.
- Provider rollback/compensation is never assumed.
- No deployment is automatically retried.
=========================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

const VERSION = "4.2.1";

const STATES = Object.freeze({
    STOPPED: "STOPPED",
    STARTING: "STARTING",
    RUNNING: "RUNNING",
    STOPPING: "STOPPING"
});

class DeployError extends Error {
    constructor(message, code = "DEPLOY_ERROR", options = {}) {
        super(message);

        this.name = "DeployError";
        this.code = code;

        if (options.cause !== undefined) {
            this.cause = options.cause;
        }

        if (options.details !== undefined) {
            this.details = options.details;
        }
    }
}

class Deploy extends EventEmitter {
    constructor(options = {}) {
        super();

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError("Deploy options must be an object");
        }

        const dependencies = [
            "builder",
            "artifacts",
            "packages",
            "release",
            "environments",
            "targets",
            "nodes",
            "services",
            "contracts",
            "migrations",
            "rollback",
            "verifier",
            "health",
            "backup",
            "restore",
            "hooks",
            "secrets",
            "registry",
            "storage",
            "cache"
        ];

        for (const name of dependencies) {
            this[name] = options[name] ?? null;
        }

        this.config = {
            maxConcurrentDeployments: 3,
            maxConcurrentOperations: 50,
            maxHistory: 500,
            shutdownTimeout: 30000,
            idempotencyTTL: 24 * 60 * 60 * 1000,
            requireVerification: true,
            requireTarget: true,
            allowDeploymentWhileStopping: false,
            ...options.config
        };

        this._validateConfig();

        // Optional explicit adapter for the actual verifier contract.
        this.verificationHandler =
            typeof options.verificationHandler === "function"
                ? options.verificationHandler
                : null;

        this.state = STATES.STOPPED;
        this.started = false;
        this.startedAt = null;
        this.stoppedAt = null;
        this.destroyed = false;

        this._activeOperations = new Map();
        this._activeDeployments = new Map();
        this._deploymentLocks = new Map();
        this._idempotency = new Map();
        this._history = [];

        this._operationSequence = 0;
        this._lifecyclePromise = null;
        this._stopPromise = null;

        this.metrics = {
            deployments: 0,
            succeeded: 0,
            failed: 0,
            rollback: 0,
            verified: 0,
            builds: 0,
            packages: 0,
            migrations: 0,
            contracts: 0,
            nodes: 0,
            services: 0,
            backups: 0,
            restores: 0,
            active: 0,
            activeDeployments: 0
        };
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    _validateConfig() {
        const c = this.config;

        const integerRanges = [
            ["maxConcurrentDeployments", 1, 100],
            ["maxConcurrentOperations", 1, 1000],
            ["maxHistory", 1, 100000]
        ];

        for (const [name, min, max] of integerRanges) {
            if (
                !Number.isSafeInteger(c[name]) ||
                c[name] < min ||
                c[name] > max
            ) {
                throw new RangeError(
                    `${name} must be between ${min} and ${max}`
                );
            }
        }

        if (
            !Number.isFinite(c.shutdownTimeout) ||
            c.shutdownTimeout < 0
        ) {
            throw new RangeError(
                "shutdownTimeout must be non-negative"
            );
        }

        if (
            !Number.isFinite(c.idempotencyTTL) ||
            c.idempotencyTTL < 0
        ) {
            throw new RangeError(
                "idempotencyTTL must be non-negative"
            );
        }

        for (const name of [
            "requireVerification",
            "requireTarget",
            "allowDeploymentWhileStopping"
        ]) {
            if (typeof c[name] !== "boolean") {
                throw new TypeError(`${name} must be boolean`);
            }
        }
    }

    getConfig() {
        return { ...this.config };
    }

    /* =====================================================
       HELPERS
    ===================================================== */

    _assertNotDestroyed() {
        if (this.destroyed) {
            throw new DeployError(
                "Deployment engine has been destroyed",
                "ENGINE_DESTROYED"
            );
        }
    }

    _assertRunning() {
        this._assertNotDestroyed();

        if (this.state !== STATES.RUNNING) {
            throw new DeployError(
                "Deployment engine is not running",
                "ENGINE_NOT_RUNNING"
            );
        }
    }

    _assertCanDeploy() {
        this._assertNotDestroyed();

        if (this.state === STATES.RUNNING) {
            return;
        }

        if (
            this.state === STATES.STOPPING &&
            this.config.allowDeploymentWhileStopping
        ) {
            return;
        }

        throw new DeployError(
            "Deployment engine is not accepting deployments",
            "ENGINE_NOT_ACCEPTING_DEPLOYMENTS"
        );
    }

    _requireMethod(dependency, method, operation) {
        const instance = this[dependency];

        if (
            !instance ||
            typeof instance[method] !== "function"
        ) {
            throw new DeployError(
                `${dependency}.${method} is required for ${operation}`,
                "DEPENDENCY_UNAVAILABLE",
                {
                    details: {
                        dependency,
                        method,
                        operation
                    }
                }
            );
        }

        return instance[method].bind(instance);
    }

    _validateIdentifier(id, name = "id") {
        if (
            typeof id !== "string" &&
            typeof id !== "number" &&
            typeof id !== "bigint"
        ) {
            throw new DeployError(
                `Invalid ${name}`,
                "INVALID_IDENTIFIER"
            );
        }

        const value = String(id).trim();

        if (!value || value.length > 256) {
            throw new DeployError(
                `Invalid ${name}`,
                "INVALID_IDENTIFIER"
            );
        }

        return value;
    }

    _snapshot(value) {
        if (value === undefined) {
            return undefined;
        }

        try {
            return structuredClone(value);
        } catch (error) {
            throw new DeployError(
                "Operation data cannot be safely cloned",
                "INVALID_OPERATION_DATA",
                { cause: error }
            );
        }
    }

    _createOperationId(prefix = "deploy") {
        return `${prefix}_${crypto.randomUUID()}`;
    }

    _trimHistory() {
        while (this._history.length > this.config.maxHistory) {
            this._history.shift();
        }
    }

    _record(type, data = {}) {
        const item = {
            type,
            timestamp: Date.now(),
            ...data
        };

        this._history.push(item);
        this._trimHistory();

        this._safeEmit("activity", item);

        return item;
    }

    _safeEmit(event, payload) {
        const listeners = this.rawListeners(event);

        for (const listener of listeners) {
            try {
                const result = listener.call(this, payload);

                if (result && typeof result.then === "function") {
                    result.catch(error => {
                        this._recordListenerError(event, error);
                    });
                }
            } catch (error) {
                this._recordListenerError(event, error);
            }
        }
    }

    _recordListenerError(event, error) {
        this._history.push({
            type: "LISTENER_ERROR",
            event,
            message: error?.message || String(error),
            timestamp: Date.now()
        });

        this._trimHistory();
    }

    _delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /* =====================================================
       OPERATION TRACKING
    ===================================================== */

    async _track(name, callback, metadata = {}) {
        this._assertNotDestroyed();

        if (typeof callback !== "function") {
            throw new TypeError("Operation callback is required");
        }

        if (
            this._activeOperations.size >=
            this.config.maxConcurrentOperations
        ) {
            throw new DeployError(
                "Maximum concurrent operations reached",
                "OPERATION_LIMIT_REACHED"
            );
        }

        const id = this._createOperationId(name);

        const operation = {
            id,
            name,
            metadata: this._snapshot(metadata),
            state: "RUNNING",
            startedAt: Date.now(),
            finishedAt: null,
            error: null
        };

        this._activeOperations.set(id, operation);
        this.metrics.active = this._activeOperations.size;

        this._safeEmit("operation:started", {
            ...operation
        });

        try {
            const result = await callback();

            operation.state = "SUCCEEDED";

            return result;
        } catch (error) {
            operation.state = "FAILED";

            operation.error = {
                message: error?.message || String(error),
                code: error?.code || "OPERATION_FAILED"
            };

            throw error;
        } finally {
            operation.finishedAt = Date.now();

            this._activeOperations.delete(id);
            this.metrics.active = this._activeOperations.size;

            this._record("OPERATION_FINISHED", {
                id,
                name,
                state: operation.state,
                duration:
                    operation.finishedAt - operation.startedAt
            });

            this._safeEmit("operation:finished", {
                ...operation
            });
        }
    }

    /* =====================================================
       LIFECYCLE
    ===================================================== */

    async start() {
        this._assertNotDestroyed();

        if (this.state === STATES.RUNNING) {
            return true;
        }

        if (this._lifecyclePromise) {
            return this._lifecyclePromise;
        }

        if (this._stopPromise) {
            await this._stopPromise;
        }

        this._lifecyclePromise = (async () => {
            this.state = STATES.STARTING;
            this._safeEmit("starting");

            try {
                this.state = STATES.RUNNING;
                this.started = true;
                this.startedAt = Date.now();
                this.stoppedAt = null;

                this._record("ENGINE_STARTED", {
                    version: VERSION
                });

                this._safeEmit("started", {
                    version: VERSION,
                    timestamp: this.startedAt
                });

                return true;
            } catch (error) {
                this.state = STATES.STOPPED;
                this.started = false;
                throw error;
            } finally {
                this._lifecyclePromise = null;
            }
        })();

        return this._lifecyclePromise;
    }

    async stop(options = {}) {
        this._assertNotDestroyed();

        if (this.state === STATES.STOPPED) {
            return true;
        }

        if (this._stopPromise) {
            return this._stopPromise;
        }

        this._stopPromise = (async () => {
            if (this._lifecyclePromise) {
                await this._lifecyclePromise;
            }

            if (this.state === STATES.STOPPED) {
                return true;
            }

            const timeout =
                options.timeout ?? this.config.shutdownTimeout;

            if (!Number.isFinite(timeout) || timeout < 0) {
                throw new RangeError(
                    "Invalid shutdown timeout"
                );
            }

            this.state = STATES.STOPPING;
            this.started = false;

            this._safeEmit("stopping");

            const deadline = Date.now() + timeout;

            while (this._activeOperations.size > 0) {
                if (Date.now() >= deadline) {
                    this._safeEmit("shutdown:timeout", {
                        active: this._activeOperations.size
                    });

                    throw new DeployError(
                        "Shutdown timed out while operations were active",
                        "SHUTDOWN_TIMEOUT",
                        {
                            details: {
                                activeOperations:
                                    this._activeOperations.size
                            }
                        }
                    );
                }

                await this._delay(25);
            }

            this.state = STATES.STOPPED;
            this.stoppedAt = Date.now();

            this._record("ENGINE_STOPPED");

            this._safeEmit("stopped", {
                timestamp: this.stoppedAt
            });

            return true;
        })();

        try {
            return await this._stopPromise;
        } finally {
            this._stopPromise = null;
        }
    }

    /* =====================================================
       BUILD
    ===================================================== */

    async build(project, options = {}) {
        this._assertRunning();

        const build = this._requireMethod(
            "builder",
            "build",
            "build"
        );

        return this._track("build", async () => {
            const result = await build(project, options);

            if (!result) {
                throw new DeployError(
                    "Build returned an empty result",
                    "BUILD_FAILED"
                );
            }

            this.metrics.builds++;

            this._record("BUILD_COMPLETED", {
                project: project?.name || null
            });

            this._safeEmit("build", result);

            return result;
        });
    }

    /* =====================================================
       PACKAGE
    ===================================================== */

    async package(project, options = {}) {
        this._assertRunning();

        const create = this._requireMethod(
            "packages",
            "create",
            "package"
        );

        return this._track("package", async () => {
            const result = await create(project, options);

            if (!result) {
                throw new DeployError(
                    "Package creation returned an empty result",
                    "PACKAGE_FAILED"
                );
            }

            this.metrics.packages++;

            this._record("PACKAGE_CREATED", {
                project: project?.name || null
            });

            this._safeEmit("package", result);

            return result;
        });
    }

    /* =====================================================
       IDEMPOTENCY
    ===================================================== */

    _cleanupIdempotency() {
        const now = Date.now();
        const ttl = this.config.idempotencyTTL;

        for (const [key, record] of this._idempotency) {
            if (
                record.state !== "RUNNING" &&
                ttl > 0 &&
                now - record.createdAt >= ttl
            ) {
                this._idempotency.delete(key);
            }
        }
    }

    /* =====================================================
       DEPLOYMENT
    ===================================================== */

    async deploy(request = {}) {
        this._assertCanDeploy();

        if (
            !request ||
            typeof request !== "object" ||
            Array.isArray(request)
        ) {
            throw new DeployError(
                "Deployment request must be an object",
                "INVALID_DEPLOYMENT_REQUEST"
            );
        }

        if (
            this.config.requireTarget &&
            !this.targets
        ) {
            throw new DeployError(
                "Deployment target manager is unavailable",
                "TARGET_MANAGER_UNAVAILABLE"
            );
        }

        this._cleanupIdempotency();

        const idempotencyKey = request.idempotencyKey
            ? this._validateIdentifier(
                request.idempotencyKey,
                "idempotencyKey"
            )
            : null;

        if (idempotencyKey) {
            const previous =
                this._idempotency.get(idempotencyKey);

            if (previous) {
                if (previous.state === "RUNNING") {
                    return previous.promise;
                }

                if (previous.state === "SUCCEEDED") {
                    return previous.result;
                }

                throw new DeployError(
                    "This idempotency key has already failed",
                    "IDEMPOTENCY_KEY_FAILED",
                    {
                        details: {
                            idempotencyKey,
                            failedAt: previous.finishedAt
                        }
                    }
                );
            }
        }

        if (
            this._activeDeployments.size >=
            this.config.maxConcurrentDeployments
        ) {
            throw new DeployError(
                "Maximum concurrent deployments reached",
                "DEPLOYMENT_LIMIT_REACHED"
            );
        }

        const deployRequest = this._snapshot(request);
        const deploymentId = this._createOperationId();

        const idempotencyRecord = idempotencyKey
            ? {
                state: "RUNNING",
                promise: null,
                result: null,
                createdAt: Date.now(),
                finishedAt: null
            }
            : null;

        const deploymentRecord = {
            deploymentId,
            state: "RUNNING",
            startedAt: Date.now()
        };

        // Reserve capacity synchronously before the first await.
        this._activeDeployments.set(
            deploymentId,
            deploymentRecord
        );

        this.metrics.activeDeployments =
            this._activeDeployments.size;

        if (idempotencyRecord) {
            // Temporary reservation prevents simultaneous duplicate requests.
            idempotencyRecord.promise = null;

            this._idempotency.set(
                idempotencyKey,
                idempotencyRecord
            );
        }

        const execute = async () => {
            let registered = false;
            let deployed = false;
            let verified = false;
            let normalizedResult = null;

            this.metrics.deployments++;

            this._record("DEPLOYMENT_STARTED", {
                deploymentId
            });

            try {
                if (
                    typeof this.hooks?.beforeDeploy === "function"
                ) {
                    await this.hooks.beforeDeploy(deployRequest);
                }

                const deployTarget = this._requireMethod(
                    "targets",
                    "deploy",
                    "deploy"
                );

                const result = await deployTarget({
                    ...deployRequest,
                    deploymentId
                });

                if (
                    !result ||
                    typeof result !== "object" ||
                    result.success !== true
                ) {
                    throw new DeployError(
                        "Target deployment did not report success",
                        "DEPLOYMENT_FAILED",
                        {
                            details: {
                                deploymentId,
                                result
                            }
                        }
                    );
                }

                deployed = true;

                normalizedResult = {
                    ...result,
                    deploymentId
                };

                // Verification is mandatory by default.
                if (this.config.requireVerification) {
                    const verificationInput = {
                        deploymentId,
                        provider:
                            deployRequest.provider ??
                            normalizedResult.provider ??
                            null,
                        target:
                            deployRequest.target ??
                            normalizedResult.target ??
                            null,
                        deployment: normalizedResult
                    };

                    let verificationResult;

                    if (this.verificationHandler) {
                        verificationResult =
                            await this.verificationHandler(
                                verificationInput
                            );
                    } else {
                        const verify = this._requireMethod(
                            "verifier",
                            "verify",
                            "post-deployment verification"
                        );

                        // This object signature must match verifier.js.
                        verificationResult = await verify(
                            verificationInput
                        );
                    }

                    const verificationSucceeded =
                        verificationResult === true ||
                        verificationResult?.success === true ||
                        verificationResult?.verified === true;

                    if (!verificationSucceeded) {
                        throw new DeployError(
                            "Deployment verification failed",
                            "DEPLOYMENT_VERIFICATION_FAILED",
                            {
                                details: {
                                    deploymentId,
                                    verificationResult,
                                    deployed: true
                                }
                            }
                        );
                    }

                    verified = true;
                    this.metrics.verified++;

                    this._record("DEPLOYMENT_VERIFIED", {
                        deploymentId
                    });
                }

                if (
                    typeof this.registry?.register === "function"
                ) {
                    await this.registry.register(
                        normalizedResult
                    );

                    registered = true;
                }

                if (
                    typeof this.hooks?.afterDeploy === "function"
                ) {
                    await this.hooks.afterDeploy(
                        normalizedResult
                    );
                }

                this.metrics.succeeded++;

                deploymentRecord.state = "SUCCEEDED";
                deploymentRecord.finishedAt = Date.now();

                this._record("DEPLOYMENT_SUCCEEDED", {
                    deploymentId,
                    verified,
                    registered
                });

                this._safeEmit("deploy", normalizedResult);

                return normalizedResult;
            } catch (error) {
                this.metrics.failed++;

                deploymentRecord.state = "FAILED";
                deploymentRecord.finishedAt = Date.now();

                const details = {
                    deploymentId,
                    deployed,
                    verified,
                    registered,
                    partialFailure: deployed,
                    recoveryRequired: deployed
                };

                this._record("DEPLOYMENT_FAILED", {
                    ...details,
                    message: error?.message || String(error)
                });

                this._safeEmit("deploy:error", {
                    ...details,
                    error
                });

                if (error instanceof DeployError) {
                    error.details = {
                        ...(error.details || {}),
                        ...details
                    };

                    throw error;
                }

                throw new DeployError(
                    "Deployment operation failed",
                    "DEPLOYMENT_FAILED",
                    {
                        cause: error,
                        details
                    }
                );
            }
        };

        let promise;

        try {
            promise = this._track(
                "deploy",
                execute,
                { deploymentId }
            );
        } catch (error) {
            this._activeDeployments.delete(deploymentId);

            this.metrics.activeDeployments =
                this._activeDeployments.size;

            if (idempotencyKey) {
                this._idempotency.delete(idempotencyKey);
            }

            throw error;
        }

        if (idempotencyRecord) {
            idempotencyRecord.promise = promise;
        }

        try {
            const result = await promise;

            if (idempotencyRecord) {
                idempotencyRecord.state = "SUCCEEDED";
                idempotencyRecord.result = result;
                idempotencyRecord.promise = null;
                idempotencyRecord.finishedAt = Date.now();
            }

            return result;
        } catch (error) {
            if (idempotencyRecord) {
                idempotencyRecord.state = "FAILED";
                idempotencyRecord.promise = null;
                idempotencyRecord.finishedAt = Date.now();
            }

            throw error;
        } finally {
            this._activeDeployments.delete(deploymentId);

            this.metrics.activeDeployments =
                this._activeDeployments.size;
        }
    }

    /* =====================================================
       VERIFY
    ===================================================== */

    async verify(id, options = {}) {
        this._assertRunning();

        const deploymentId = this._validateIdentifier(id);

        const verify = this._requireMethod(
            "verifier",
            "verify",
            "verification"
        );

        return this._track("verify", async () => {
            const result = await verify({
                deploymentId,
                ...options
            });

            const success =
                result === true ||
                result?.success === true ||
                result?.verified === true;

            if (!success) {
                this._safeEmit("verification:failed", {
                    id: deploymentId,
                    result
                });

                return false;
            }

            this.metrics.verified++;

            this._record("DEPLOYMENT_VERIFIED", {
                id: deploymentId
            });

            this._safeEmit("verified", {
                id: deploymentId,
                result
            });

            return true;
        });
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    async check(id, options = {}) {
        this._assertRunning();

        const deploymentId = this._validateIdentifier(id);

        const check = this._requireMethod(
            "health",
            "check",
            "health check"
        );

        return this._track("health", async () => {
            return check(deploymentId, options);
        });
    }

    /* =====================================================
       MIGRATION
    ===================================================== */

    async migrate(target, options = {}) {
        this._assertRunning();

        const run = this._requireMethod(
            "migrations",
            "run",
            "migration"
        );

        return this._track("migration", async () => {
            const result = await run(target, options);

            if (
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Migration failed",
                    "MIGRATION_FAILED",
                    { details: { result } }
                );
            }

            this.metrics.migrations++;

            this._record("MIGRATION_COMPLETED");

            this._safeEmit("migration", result);

            return result;
        });
    }

    /* =====================================================
       CONTRACT
    ===================================================== */

    async contract(data, options = {}) {
        this._assertRunning();

        const deploy = this._requireMethod(
            "contracts",
            "deploy",
            "contract deployment"
        );

        return this._track("contract", async () => {
            const result = await deploy(data, options);

            if (
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Contract deployment failed",
                    "CONTRACT_DEPLOYMENT_FAILED",
                    { details: { result } }
                );
            }

            this.metrics.contracts++;

            this._record("CONTRACT_DEPLOYED");

            this._safeEmit("contract", result);

            return result;
        });
    }

    /* =====================================================
       NODE
    ===================================================== */

    async node(data, options = {}) {
        this._assertRunning();

        const deploy = this._requireMethod(
            "nodes",
            "deploy",
            "node deployment"
        );

        return this._track("node", async () => {
            const result = await deploy(data, options);

            if (
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Node deployment failed",
                    "NODE_DEPLOYMENT_FAILED",
                    { details: { result } }
                );
            }

            this.metrics.nodes++;

            this._record("NODE_DEPLOYED");

            this._safeEmit("node", result);

            return result;
        });
    }

    /* =====================================================
       SERVICE
    ===================================================== */

    async service(data, options = {}) {
        this._assertRunning();

        const deploy = this._requireMethod(
            "services",
            "deploy",
            "service deployment"
        );

        return this._track("service", async () => {
            const result = await deploy(data, options);

            if (
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Service deployment failed",
                    "SERVICE_DEPLOYMENT_FAILED",
                    { details: { result } }
                );
            }

            this.metrics.services++;

            this._record("SERVICE_DEPLOYED");

            this._safeEmit("service", result);

            return result;
        });
    }

    /* =====================================================
       BACKUP
    ===================================================== */

    async createBackup(options = {}) {
        this._assertRunning();

        const create = this._requireMethod(
            "backup",
            "create",
            "backup"
        );

        return this._track("backup", async () => {
            const result = await create(options);

            if (
                !result ||
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Backup creation failed",
                    "BACKUP_FAILED",
                    { details: { result } }
                );
            }

            this.metrics.backups++;

            this._record("BACKUP_CREATED");

            this._safeEmit("backup", result);

            return result;
        });
    }

    /* =====================================================
       RESTORE
    ===================================================== */

    async restoreBackup(id, options = {}) {
        this._assertRunning();

        const backupId = this._validateIdentifier(
            id,
            "backupId"
        );

        const restore = this._requireMethod(
            "restore",
            "restore",
            "restore"
        );

        return this._track("restore", async () => {
            const result = await restore(
                backupId,
                options
            );

            if (
                result === false ||
                result?.success === false
            ) {
                throw new DeployError(
                    "Backup restoration failed",
                    "RESTORE_FAILED",
                    { details: { backupId, result } }
                );
            }

            this.metrics.restores++;

            this._record("BACKUP_RESTORED", {
                id: backupId
            });

            this._safeEmit("restore", result);

            return result;
        });
    }

    /* =====================================================
       ROLLBACK
    ===================================================== */

    async rollbackDeployment(id, options = {}) {
        this._assertRunning();

        const deploymentId = this._validateIdentifier(id);

        if (this._deploymentLocks.has(deploymentId)) {
            throw new DeployError(
                "Deployment rollback is already running",
                "ROLLBACK_IN_PROGRESS"
            );
        }

        const execute = this._requireMethod(
            "rollback",
            "execute",
            "rollback"
        );

        const lock = Symbol(deploymentId);

        this._deploymentLocks.set(deploymentId, lock);

        try {
            return await this._track(
                "rollback",
                async () => {
                    const result = await execute(
                        deploymentId,
                        options
                    );

                    if (
                        result === false ||
                        result?.success === false
                    ) {
                        throw new DeployError(
                            "Rollback was not successful",
                            "ROLLBACK_FAILED",
                            { details: { result } }
                        );
                    }

                    this.metrics.rollback++;

                    this._record("ROLLBACK_COMPLETED", {
                        id: deploymentId
                    });

                    this._safeEmit("rollback", {
                        id: deploymentId,
                        result
                    });

                    return result;
                }
            );
        } finally {
            if (
                this._deploymentLocks.get(deploymentId) === lock
            ) {
                this._deploymentLocks.delete(deploymentId);
            }
        }
    }

    /* =====================================================
       STATUS
    ===================================================== */

    status() {
        const running = this.state === STATES.RUNNING;

        return {
            running,
            state: this.state,
            startedAt: this.startedAt,
            stoppedAt: this.stoppedAt,

            uptime:
                running && this.startedAt
                    ? Date.now() - this.startedAt
                    : 0,

            activeOperations: this._activeOperations.size,
            activeDeployments: this._activeDeployments.size
        };
    }

    /* =====================================================
       DASHBOARD
    ===================================================== */

    async dashboard() {
        this._assertNotDestroyed();

        const collect = async (dependency, method) => {
            try {
                if (
                    typeof this[dependency]?.[method] !== "function"
                ) {
                    return null;
                }

                return await this[dependency][method]();
            } catch (error) {
                return {
                    error: error?.message || String(error)
                };
            }
        };

        const [
            registry,
            targets,
            builder,
            verifier,
            health
        ] = await Promise.all([
            collect("registry", "statistics"),
            collect("targets", "statistics"),
            collect("builder", "statistics"),
            collect("verifier", "statistics"),
            collect("health", "statistics")
        ]);

        return {
            deploy: this.status(),
            metrics: this.statistics(),
            registry,
            targets,
            builder,
            verifier,
            health,
            timestamp: Date.now()
        };
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics() {
        return {
            ...this.metrics,

            deployments: this.metrics.deployments,

            successRate:
                this.metrics.deployments > 0
                    ? this.metrics.succeeded /
                        this.metrics.deployments
                    : 0
        };
    }

    /* =====================================================
       HEALTH STATUS
    ===================================================== */

    healthStatus() {
        return {
            online: this.state === STATES.RUNNING,
            service: "deploy",
            version: VERSION,
            state: this.state,

            uptime:
                this.state === STATES.RUNNING && this.startedAt
                    ? Date.now() - this.startedAt
                    : 0,

            activeOperations: this._activeOperations.size,
            activeDeployments: this._activeDeployments.size,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /* =====================================================
       OPERATION HISTORY
    ===================================================== */

    getHistory(options = {}) {
        const limit = options.limit ?? 100;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > this.config.maxHistory
        ) {
            throw new RangeError("Invalid history limit");
        }

        return this._history
            .slice(-limit)
            .map(item => ({ ...item }));
    }

    getActiveOperations() {
        return Array.from(
            this._activeOperations.values()
        ).map(operation => ({
            ...operation,
            metadata: this._snapshot(operation.metadata),
            error: operation.error
                ? { ...operation.error }
                : null
        }));
    }

    getActiveDeployments() {
        return Array.from(
            this._activeDeployments.values()
        ).map(item => ({ ...item }));
    }

    /* =====================================================
       IDEMPOTENCY MANAGEMENT
    ===================================================== */

    clearIdempotencyKey(key) {
        const id = this._validateIdentifier(
            key,
            "idempotencyKey"
        );

        const record = this._idempotency.get(id);

        if (record?.state === "RUNNING") {
            throw new DeployError(
                "Cannot clear a running idempotency key",
                "IDEMPOTENCY_KEY_IN_USE"
            );
        }

        return this._idempotency.delete(id);
    }

    /* =====================================================
       RESET METRICS
    ===================================================== */

    resetMetrics() {
        if (this._activeOperations.size > 0) {
            throw new DeployError(
                "Cannot reset metrics while operations are active",
                "OPERATIONS_ACTIVE"
            );
        }

        for (const key of Object.keys(this.metrics)) {
            this.metrics[key] = 0;
        }

        return true;
    }

    /* =====================================================
       DESTROY
    ===================================================== */

    async destroy(options = {}) {
        if (this.destroyed) {
            return true;
        }

        if (this.state !== STATES.STOPPED) {
            await this.stop(options);
        }

        if (
            this._activeOperations.size > 0 ||
            this._activeDeployments.size > 0
        ) {
            throw new DeployError(
                "Cannot destroy engine with active operations",
                "OPERATIONS_ACTIVE"
            );
        }

        this._deploymentLocks.clear();
        this._idempotency.clear();

        this.started = false;
        this.state = STATES.STOPPED;
        this.destroyed = true;

        this._record("ENGINE_DESTROYED");

        this._safeEmit("destroyed");

        this.removeAllListeners();

        return true;
    }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = Deploy;

module.exports.Deploy = Deploy;
module.exports.DeployError = DeployError;
module.exports.STATES = STATES;
module.exports.VERSION = VERSION;
