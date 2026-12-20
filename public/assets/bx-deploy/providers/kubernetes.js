
"use strict";

/*
====================================================
BXS NETWORK
KUBERNETES DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Requirements:
  - Kubernetes cluster
  - kubectl installed
  - Valid kubeconfig / cluster credentials

Optional handlers:
  deployContract
  verifyContract
  migrate
  rollback
  backup
  restore

Security:
  - execFile (no shell interpolation)
  - validated resource names
  - no swallowed command errors
  - no simulated success
====================================================
*/

const crypto = require("crypto");
const { EventEmitter } = require("events");
const { execFile } = require("child_process");
const { promisify } = require("util");

const executeFile = promisify(execFile);

class KubernetesProvider extends EventEmitter {
    constructor(options = {}) {
        super();

        this.namespace = options.namespace || "default";
        this.image = options.image || "bxs:latest";
        this.binary = options.binary || "kubectl";
        this.context = options.context || null;

        this.timeout = options.timeout ?? 120000;
        this.maxBuffer = options.maxBuffer ?? 10 * 1024 * 1024;
        this.maxDeployments = options.maxDeployments ?? 100;

        this.labels = {
            "app.kubernetes.io/managed-by": "bxs-network",
            ...(options.labels || {})
        };

        this.handlers = {
            deployContract: options.contractDeployer || null,
            verifyContract: options.contractVerifier || null,
            migrate: options.migrationHandler || null,
            rollback: options.rollbackHandler || null,
            backup: options.backupHandler || null,
            restore: options.restoreHandler || null
        };

        this.running = new Map();
        this.operations = new Set();
        this.locks = new Map();

        this.initialized = false;
        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            pods: 0,
            services: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            removals: 0,
            failures: 0
        };

        this._validateConfiguration();
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _validateConfiguration() {
        this._validateNamespace(this.namespace);

        if (typeof this.image !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,254}$/.test(this.image)) {
            throw new TypeError("Invalid Kubernetes image");
        }

        if (typeof this.binary !== "string" || !this.binary.trim()) {
            throw new TypeError("kubectl binary path is required");
        }

        if (!Number.isSafeInteger(this.timeout) || this.timeout < 1000) {
            throw new TypeError("timeout must be at least 1000ms");
        }

        if (!Number.isSafeInteger(this.maxBuffer) || this.maxBuffer < 1024) {
            throw new TypeError("Invalid maxBuffer");
        }

        if (!Number.isSafeInteger(this.maxDeployments) ||
            this.maxDeployments < 1) {
            throw new TypeError("Invalid maxDeployments");
        }

        if (!this.labels ||
            typeof this.labels !== "object" ||
            Array.isArray(this.labels)) {
            throw new TypeError("labels must be an object");
        }

        for (const [key, value] of Object.entries(this.labels)) {
            if (!/^[a-zA-Z0-9./_-]{1,253}$/.test(key) ||
                typeof value !== "string" ||
                !/^[a-zA-Z0-9._-]{1,63}$/.test(value)) {
                throw new TypeError("Invalid Kubernetes label");
            }
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error("Kubernetes provider has been destroyed");
        }
    }

    _validateNamespace(namespace) {
        if (typeof namespace !== "string" ||
            !/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(namespace) ||
            namespace.length > 63) {
            throw new TypeError("Invalid Kubernetes namespace");
        }

        return namespace;
    }

    _validateName(name) {
        if (typeof name !== "string" ||
            !/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(name) ||
            name.length > 63) {
            throw new TypeError("Invalid Kubernetes resource name");
        }

        return name;
    }

    _validateImage(image) {
        if (typeof image !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,254}$/.test(image)) {
            throw new TypeError("Invalid container image");
        }

        return image;
    }

    async _track(callback) {
        this._assertActive();

        const operation = Promise.resolve().then(callback);
        this.operations.add(operation);

        try {
            return await operation;
        } catch (error) {
            this.statisticsData.failures++;
            throw error;
        } finally {
            this.operations.delete(operation);
        }
    }

    /*
    ==========================================
    KUBECTL EXECUTION
    ==========================================
    */

    async _exec(args, options = {}) {
        this._assertActive();

        if (!Array.isArray(args) ||
            args.some(arg => typeof arg !== "string")) {
            throw new TypeError("kubectl arguments must be strings");
        }

        const finalArgs = [];

        if (this.context) {
            finalArgs.push("--context", this.context);
        }

        finalArgs.push(...args);

        const result = await executeFile(this.binary, finalArgs, {
            timeout: options.timeout || this.timeout,
            maxBuffer: this.maxBuffer,
            windowsHide: true,
            encoding: "utf8",
            env: options.env || process.env
        });

        return {
            stdout: result.stdout || "",
            stderr: result.stderr || ""
        };
    }

    async _json(args) {
        const result = await this._exec(args);

        try {
            return JSON.parse(result.stdout);
        } catch {
            throw new Error("kubectl returned invalid JSON");
        }
    }

    async _withLock(key, callback) {
        const previous = this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous.catch(() => {});

        try {
            return await callback();
        } finally {
            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }
        }
    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {
        return this._track(async () => {
            await this._exec([
                "version",
                "--client",
                "-o",
                "json"
            ]);

            await this._exec([
                "get",
                "namespace",
                this.namespace
            ]);

            await this._exec([
                "auth",
                "can-i",
                "get",
                "deployments",
                "-n",
                this.namespace
            ]);

            this.initialized = true;

            this.emit("initialized", {
                provider: "kubernetes",
                namespace: this.namespace,
                context: this.context
            });

            return true;
        });
    }

    /*
    ==========================================
    DEPLOYMENT CONFIGURATION
    ==========================================
    */

    _validateDeployment(request, target) {
        if (!request || typeof request !== "object" ||
            Array.isArray(request)) {
            throw new TypeError("Deployment request must be an object");
        }

        if (!target || typeof target !== "object" ||
            Array.isArray(target)) {
            throw new TypeError("Deployment target must be an object");
        }

        const id = crypto.randomUUID();

        const name = this._validateName(
            target.name || `bxs-${id.slice(0, 8)}`
        );

        const namespace = this._validateNamespace(
            target.namespace || this.namespace
        );

        const image = this._validateImage(
            target.image || request.image || this.image
        );

        const replicas = target.replicas ?? request.replicas ?? 1;

        if (!Number.isSafeInteger(replicas) ||
            replicas < 1 ||
            replicas > 1000) {
            throw new TypeError("replicas must be between 1 and 1000");
        }

        const labels = {
            ...this.labels,
            ...(target.labels || {}),
            "bxs.network/deployment-id": id
        };

        for (const [key, value] of Object.entries(labels)) {
            if (!/^[a-zA-Z0-9./_-]{1,253}$/.test(key) ||
                typeof value !== "string" ||
                !/^[a-zA-Z0-9._-]{1,63}$/.test(value)) {
                throw new TypeError("Invalid deployment label");
            }
        }

        return {
            id,
            name,
            namespace,
            image,
            replicas,
            labels
        };
    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(request = {}, target = {}) {
        return this._track(async () => {
            const config = this._validateDeployment(request, target);

            if (this.running.size >= this.maxDeployments) {
                throw new Error("Kubernetes deployment limit reached");
            }

            return this._withLock(
                `${config.namespace}:${config.name}`,
                async () => {
                    const existing = await this._exec([
                        "get",
                        "deployment",
                        config.name,
                        "-n",
                        config.namespace
                    ]).then(() => true).catch(error => {
                        if (error.code === 1 ||
                            /not found/i.test(error.stderr || error.message)) {
                            return false;
                        }

                        throw error;
                    });

                    if (existing) {
                        throw new Error(
                            `Deployment already exists: ${config.name}`
                        );
                    }

                    const args = [
                        "create",
                        "deployment",
                        config.name,
                        `--image=${config.image}`,
                        `--replicas=${config.replicas}`,
                        "-n",
                        config.namespace
                    ];

                    const result = await this._exec(args);

                    try {
                        const labelArgs = [
                            "label",
                            "deployment",
                            config.name,
                            "-n",
                            config.namespace,
                            "--overwrite"
                        ];

                        for (const [key, value] of Object.entries(config.labels)) {
                            labelArgs.push(`${key}=${value}`);
                        }

                        await this._exec(labelArgs);

                        await this._exec([
                            "rollout",
                            "status",
                            `deployment/${config.name}`,
                            "-n",
                            config.namespace,
                            `--timeout=${Math.floor(this.timeout / 1000)}s`
                        ]);
                    } catch (error) {
                        // Do not silently claim success if rollout failed.
                        // Keep the resource available for manual inspection.
                        this.emit("deploymentFailed", {
                            id: config.id,
                            name: config.name,
                            namespace: config.namespace,
                            error: error.message
                        });

                        throw error;
                    }

                    const inspected = await this._json([
                        "get",
                        "deployment",
                        config.name,
                        "-n",
                        config.namespace,
                        "-o",
                        "json"
                    ]);

                    if (!inspected ||
                        inspected.metadata?.name !== config.name ||
                        inspected.status?.availableReplicas < config.replicas) {
                        throw new Error(
                            "Kubernetes deployment has not reached the requested replica count"
                        );
                    }

                    const deployment = {
                        id: config.id,
                        provider: "kubernetes",
                        deployment: config.name,
                        namespace: config.namespace,
                        image: config.image,
                        replicas: config.replicas,
                        target: target.name || null,
                        status: "RUNNING",
                        createdAt: Date.now(),
                        resourceVersion: inspected.metadata?.resourceVersion || null,
                        generation: inspected.metadata?.generation || null
                    };

                    this.running.set(config.id, deployment);

                    this.statisticsData.deployments++;
                    this.statisticsData.pods +=
                        inspected.status?.readyReplicas || 0;

                    this.emit("deployed", structuredClone(deployment));

                    return {
                        success: true,
                        deployment: structuredClone(deployment),
                        output: result.stdout
                    };
                }
            );
        });
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(resource = {}) {
        return this._track(async () => {
            if (!resource || typeof resource !== "object") {
                throw new TypeError("Resource is required");
            }

            const stored = resource.id
                ? this.running.get(resource.id)
                : null;

            const name = this._validateName(
                resource.deployment || stored?.deployment
            );

            const namespace = this._validateNamespace(
                resource.namespace || stored?.namespace || this.namespace
            );

            await this._withLock(`${namespace}:${name}`, async () => {
                await this._exec([
                    "delete",
                    "deployment",
                    name,
                    "-n",
                    namespace,
                    "--wait=true"
                ]);

                if (resource.id) {
                    this.running.delete(resource.id);
                }

                this.statisticsData.removals++;

                this.emit("removed", {
                    id: resource.id || null,
                    deployment: name,
                    namespace
                });
            });

            return { success: true };
        });
    }

    /*
    ==========================================
    VERIFY DEPLOYMENT
    ==========================================
    */

    async verify(resource = {}) {
        return this._track(async () => {
            const stored = resource.id
                ? this.running.get(resource.id)
                : null;

            const name = this._validateName(
                resource.deployment || stored?.deployment
            );

            const namespace = this._validateNamespace(
                resource.namespace || stored?.namespace || this.namespace
            );

            const deployment = await this._json([
                "get",
                "deployment",
                name,
                "-n",
                namespace,
                "-o",
                "json"
            ]);

            const desired = deployment.spec?.replicas ?? 1;
            const ready = deployment.status?.readyReplicas ?? 0;
            const available = deployment.status?.availableReplicas ?? 0;

            const verified =
                desired > 0 &&
                ready >= desired &&
                available >= desired;

            const pods = await this._json([
                "get",
                "pods",
                "-n",
                namespace,
                "-l",
                `app=${name}`,
                "-o",
                "json"
            ]);

            const podItems = Array.isArray(pods.items)
                ? pods.items
                : [];

            const podSummary = podItems.map(pod => ({
                name: pod.metadata?.name || null,
                phase: pod.status?.phase || "Unknown",
                ready: (pod.status?.conditions || []).some(
                    condition =>
                        condition.type === "Ready" &&
                        condition.status === "True"
                )
            }));

            this.statisticsData.verifications++;

            return {
                success: verified,
                verified,
                deployment: name,
                namespace,
                desired,
                ready,
                available,
                pods: podSummary
            };
        });
    }

    /*
    ==========================================
    CONTRACT DEPLOYMENT
    ==========================================
    */

    async deployContract(request = {}, target = {}) {
        return this._track(async () => {
            if (typeof this.handlers.deployContract !== "function") {
                throw new Error("BXS contract deployer is not configured");
            }

            const result = await this.handlers.deployContract({
                request,
                target
            });

            if (!result ||
                result.success !== true ||
                typeof result.address !== "string" ||
                typeof result.tx !== "string") {
                throw new Error("Contract deployment was not confirmed");
            }

            if (!result.address.startsWith("xb")) {
                throw new Error("Invalid BXS contract address prefix");
            }

            return {
                address: result.address,
                tx: result.tx,
                resourceId: result.resourceId || null
            };
        });
    }

    /*
    ==========================================
    CONTRACT VERIFICATION
    ==========================================
    */

    async verifyContract(contract) {
        return this._track(async () => {
            if (typeof this.handlers.verifyContract !== "function") {
                throw new Error("BXS contract verifier is not configured");
            }

            const result = await this.handlers.verifyContract(contract);

            if (!result || result.success !== true) {
                return false;
            }

            this.statisticsData.verifications++;

            return true;
        });
    }

    /*
    ==========================================
    MIGRATION
    ==========================================
    */

    async migrate(migration = {}) {
        return this._track(async () => {
            if (typeof this.handlers.migrate !== "function") {
                throw new Error("Kubernetes migration handler is not configured");
            }

            const result = await this.handlers.migrate(migration);

            if (!result || result.success !== true) {
                throw new Error("Kubernetes migration was not confirmed");
            }

            this.statisticsData.migrations++;

            return result;
        });
    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(deployment = {}) {
        return this._track(async () => {
            const name = this._validateName(
                deployment.deployment || deployment.name
            );

            const namespace = this._validateNamespace(
                deployment.namespace || this.namespace
            );

            if (deployment.useKubernetesRollback === true) {
                const result = await this._exec([
                    "rollout",
                    "undo",
                    `deployment/${name}`,
                    "-n",
                    namespace
                ]);

                await this._exec([
                    "rollout",
                    "status",
                    `deployment/${name}`,
                    "-n",
                    namespace,
                    `--timeout=${Math.floor(this.timeout / 1000)}s`
                ]);

                this.emit("rollback", {
                    deployment: name,
                    namespace
                });

                return {
                    success: true,
                    output: result.stdout
                };
            }

            if (typeof this.handlers.rollback !== "function") {
                throw new Error(
                    "Rollback handler is not configured. " +
                    "Set useKubernetesRollback=true for native Deployment rollback."
                );
            }

            const result = await this.handlers.rollback(deployment);

            if (!result || result.success !== true) {
                throw new Error("Rollback was not confirmed");
            }

            this.emit("rollback", {
                deployment: name,
                namespace
            });

            return result;
        });
    }

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    async backup(backup = {}) {
        return this._track(async () => {
            if (typeof this.handlers.backup === "function") {
                const result = await this.handlers.backup(backup);

                if (!result || result.success !== true) {
                    throw new Error("Kubernetes backup was not confirmed");
                }

                this.statisticsData.backups++;

                return result;
            }

            const name = this._validateName(
                backup.deployment || backup.name
            );

            const namespace = this._validateNamespace(
                backup.namespace || this.namespace
            );

            const deployment = await this._json([
                "get",
                "deployment",
                name,
                "-n",
                namespace,
                "-o",
                "json"
            ]);

            const checksum = crypto
                .createHash("sha256")
                .update(JSON.stringify(deployment))
                .digest("hex");

            this.statisticsData.backups++;

            return {
                success: true,
                type: "deployment-manifest",
                deployment: name,
                namespace,
                checksum,
                data: deployment,
                createdAt: Date.now()
            };
        });
    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(restoreRequest = {}) {
        return this._track(async () => {
            if (typeof this.handlers.restore !== "function") {
                throw new Error(
                    "Kubernetes restoreHandler is required. " +
                    "A deployment manifest alone is not a full cluster backup."
                );
            }

            const result = await this.handlers.restore(restoreRequest);

            if (!result || result.success !== true) {
                throw new Error("Kubernetes restore was not confirmed");
            }

            this.statisticsData.restores++;

            return result;
        });
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {
        return this._track(async () => {
            const start = Date.now();

            try {
                await this._exec([
                    "get",
                    "--raw=/readyz"
                ]);

                const nodes = await this._json([
                    "get",
                    "nodes",
                    "-o",
                    "json"
                ]);

                const items = Array.isArray(nodes.items)
                    ? nodes.items
                    : [];

                const readyNodes = items.filter(node =>
                    (node.status?.conditions || []).some(
                        condition =>
                            condition.type === "Ready" &&
                            condition.status === "True"
                    )
                ).length;

                return {
                    online: true,
                    healthy: items.length > 0 &&
                        readyNodes === items.length,
                    provider: "kubernetes",
                    namespace: this.namespace,
                    nodes: items.length,
                    readyNodes,
                    deployments: this.running.size,
                    latency: Date.now() - start
                };
            } catch (error) {
                return {
                    online: false,
                    healthy: false,
                    provider: "kubernetes",
                    namespace: this.namespace,
                    deployments: this.running.size,
                    latency: Date.now() - start,
                    error: error.message
                };
            }
        });
    }

    /*
    ==========================================
    EXISTS / GET / LIST
    ==========================================
    */

    exists(id) {
        this._assertActive();
        return this.running.has(id);
    }

    get(id) {
        this._assertActive();

        const item = this.running.get(id);

        return item ? structuredClone(item) : null;
    }

    list() {
        this._assertActive();

        return Array.from(
            this.running.values(),
            item => structuredClone(item)
        );
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this._assertActive();

        return {
            running: this.running.size,
            ...this.statisticsData
        };
    }

    /*
    ==========================================
    HEALTH STATUS
    ==========================================
    */

    healthStatus() {
        this._assertActive();

        return {
            online: this.initialized,
            provider: "kubernetes",
            namespace: this.namespace,
            context: this.context,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {
        if (this.destroyed) return true;

        await Promise.allSettled(
            Array.from(this.operations)
        );

        this.destroyed = true;

        this.running.clear();
        this.locks.clear();

        this.removeAllListeners();

        return true;
    }
}

module.exports = KubernetesProvider;
