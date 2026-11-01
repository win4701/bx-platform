
"use strict";

/*
====================================================
BXS NETWORK
DOCKER DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Requirements:
  Docker Engine
  Docker CLI

Optional handlers:
  deployContract
  verifyContract
  migrate
  rollback

Security:
  - execFile instead of shell command interpolation
  - validated Docker arguments
  - no simulated success
  - explicit Docker command failures
====================================================
*/

const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { EventEmitter } = require("events");

const executeFile = promisify(execFile);

class DockerProvider extends EventEmitter {
    constructor(options = {}) {
        super();

        this.image = options.image || "bxs:latest";
        this.network = options.network || "bridgex";
        this.binary = options.binary || "docker";

        this.timeout = options.timeout ?? 120000;
        this.maxBuffer = options.maxBuffer ?? 10 * 1024 * 1024;
        this.maxDeployments = options.maxDeployments ?? 100;

        this.running = new Map();
        this.operations = new Set();
        this.locks = new Map();

        this.destroyed = false;
        this.initialized = false;

        this.handlers = {
            deployContract: options.contractDeployer || null,
            verifyContract: options.contractVerifier || null,
            migrate: options.migrationHandler || null,
            rollback: options.rollbackHandler || null
        };

        this.statisticsData = {
            deployments: 0,
            containers: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            removals: 0,
            failures: 0
        };

        this._validateConfiguration();
    }

    _validateConfiguration() {
        if (typeof this.image !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,254}$/.test(this.image)) {
            throw new TypeError("Invalid Docker image reference");
        }

        if (typeof this.network !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(this.network)) {
            throw new TypeError("Invalid Docker network name");
        }

        if (typeof this.binary !== "string" || !this.binary.trim()) {
            throw new TypeError("Docker binary path is required");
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
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error("Docker provider has been destroyed");
        }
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

    async _exec(args, options = {}) {
        this._assertActive();

        if (!Array.isArray(args) ||
            args.some(arg => typeof arg !== "string")) {
            throw new TypeError("Docker arguments must be strings");
        }

        const result = await executeFile(this.binary, args, {
            timeout: options.timeout || this.timeout,
            maxBuffer: this.maxBuffer,
            windowsHide: true,
            encoding: "utf8",
            env: options.env || process.env,
            cwd: options.cwd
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
            throw new Error("Docker returned invalid JSON");
        }
    }

    async initialize() {
        return this._track(async () => {
            await this._exec(["version", "--format", "{{json .}}"]);

            await this._exec([
                "network",
                "inspect",
                this.network
            ]);

            this.initialized = true;

            this.emit("initialized", {
                provider: "docker",
                network: this.network
            });

            return true;
        });
    }

    _validateName(name) {
        if (typeof name !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(name)) {
            throw new TypeError("Invalid Docker container name");
        }

        return name;
    }

    _validateContainerId(id) {
        if (typeof id !== "string" ||
            !/^[a-f0-9]{12,64}$/i.test(id)) {
            throw new TypeError("Invalid Docker container ID");
        }

        return id;
    }

    _validateEnvironment(environment = {}) {
        if (!environment ||
            typeof environment !== "object" ||
            Array.isArray(environment)) {
            throw new TypeError("Environment must be an object");
        }

        const result = [];

        for (const [key, value] of Object.entries(environment)) {
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
                throw new TypeError(`Invalid environment key: ${key}`);
            }

            if (typeof value !== "string" &&
                typeof value !== "number" &&
                typeof value !== "boolean") {
                throw new TypeError(`Invalid environment value: ${key}`);
            }

            result.push(`${key}=${String(value)}`);
        }

        return result;
    }

    _validatePorts(ports = []) {
        if (!Array.isArray(ports)) {
            throw new TypeError("ports must be an array");
        }

        return ports.map(item => {
            if (!item || typeof item !== "object") {
                throw new TypeError("Invalid port mapping");
            }

            const host = Number(item.host);
            const container = Number(item.container);

            if (!Number.isInteger(host) || host < 1 || host > 65535 ||
                !Number.isInteger(container) ||
                container < 1 || container > 65535) {
                throw new TypeError("Invalid port number");
            }

            const protocol = item.protocol || "tcp";

            if (!["tcp", "udp"].includes(protocol)) {
                throw new TypeError("Invalid port protocol");
            }

            const hostIp = item.hostIp || "127.0.0.1";

            if (typeof hostIp !== "string" ||
                !/^(?:[0-9a-fA-F:.]+)$/.test(hostIp)) {
                throw new TypeError("Invalid host IP");
            }

            return `${hostIp}:${host}:${container}/${protocol}`;
        });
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
    DEPLOY
    ==========================================
    */

    async deploy(request = {}, target = {}) {
        return this._track(async () => {
            if (!request || typeof request !== "object" ||
                Array.isArray(request)) {
                throw new TypeError("Invalid deployment request");
            }

            if (!target || typeof target !== "object" ||
                Array.isArray(target)) {
                throw new TypeError("Invalid deployment target");
            }

            if (this.running.size >= this.maxDeployments) {
                throw new Error("Docker deployment limit reached");
            }

            const id = crypto.randomUUID();

            const name = this._validateName(
                target.name || `bxs-${id.slice(0, 8)}`
            );

            const image = target.image || request.image || this.image;

            if (typeof image !== "string" ||
                !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,254}$/.test(image)) {
                throw new TypeError("Invalid deployment image");
            }

            const network = target.network || this.network;

            if (typeof network !== "string" ||
                !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(network)) {
                throw new TypeError("Invalid deployment network");
            }

            const env = this._validateEnvironment(
                target.environment || request.environment || {}
            );

            const ports = this._validatePorts(
                target.ports || request.ports || []
            );

            return this._withLock(`container:${name}`, async () => {
                const args = [
                    "run",
                    "-d",
                    "--name",
                    name,
                    "--network",
                    network,
                    "--label",
                    "bxs.provider=docker",
                    "--label",
                    `bxs.deployment=${id}`
                ];

                for (const entry of env) {
                    args.push("-e", entry);
                }

                for (const port of ports) {
                    args.push("-p", port);
                }

                const command = target.command || request.command;

                if (command !== undefined) {
                    if (!Array.isArray(command) ||
                        command.length === 0 ||
                        command.some(item => typeof item !== "string")) {
                        throw new TypeError("command must be a non-empty string array");
                    }
                }

                args.push(image);

                if (command) {
                    args.push(...command);
                }

                const result = await this._exec(args);
                const containerId = result.stdout.trim();

                if (!/^[a-f0-9]{12,64}$/i.test(containerId)) {
                    // Avoid leaving an untracked container if Docker returned
                    // an unexpected response but the name was created.
                    try {
                        await this._exec(["rm", "-f", name]);
                    } catch {
                        // Preserve the original error.
                    }

                    throw new Error("Docker did not return a valid container ID");
                }

                let inspected;

                try {
                    inspected = await this._json([
                        "inspect",
                        containerId
                    ]);
                } catch (error) {
                    try {
                        await this._exec(["rm", "-f", containerId]);
                    } catch {
                        // Manual reconciliation may be required.
                    }

                    throw error;
                }

                const details = inspected[0];

                if (!details ||
                    details.Id !== containerId ||
                    !details.State ||
                    details.State.Running !== true) {
                    try {
                        await this._exec(["rm", "-f", containerId]);
                    } catch {
                        // Preserve the original failure.
                    }

                    throw new Error("Docker container did not reach RUNNING state");
                }

                const deployment = {
                    id,
                    provider: "docker",
                    container: name,
                    containerId,
                    image,
                    network,
                    target: target.name || null,
                    status: "RUNNING",
                    createdAt: Date.now()
                };

                this.running.set(id, deployment);

                this.statisticsData.deployments++;
                this.statisticsData.containers++;

                this.emit("deployed", structuredClone(deployment));

                return {
                    success: true,
                    deployment: structuredClone(deployment)
                };
            });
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

            const deployment = resource.id
                ? this.running.get(resource.id)
                : null;

            const containerId = resource.containerId ||
                deployment?.containerId;

            const containerName = resource.container ||
                deployment?.container;

            if (!containerId && !containerName) {
                throw new Error("Container ID or name is required");
            }

            const identifier = containerId
                ? this._validateContainerId(containerId)
                : this._validateName(containerName);

            await this._exec(["rm", "-f", identifier]);

            if (resource.id) {
                this.running.delete(resource.id);
            }

            this.statisticsData.removals++;

            this.emit("removed", {
                id: resource.id || null,
                container: identifier
            });

            return { success: true };
        });
    }

    /*
    ==========================================
    DEPLOY CONTRACT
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
    VERIFY CONTRACT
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
    VERIFY CONTAINER
    ==========================================
    */

    async verify(resource = {}) {
        return this._track(async () => {
            const deployment = resource.id
                ? this.running.get(resource.id)
                : null;

            const identifier = resource.containerId ||
                deployment?.containerId ||
                resource.container;

            if (!identifier) {
                throw new Error("Container identifier is required");
            }

            const safeIdentifier = /^[a-f0-9]{12,64}$/i.test(identifier)
                ? this._validateContainerId(identifier)
                : this._validateName(identifier);

            const inspected = await this._json([
                "inspect",
                safeIdentifier
            ]);

            const container = inspected[0];

            const verified = Boolean(
                container &&
                container.State &&
                container.State.Running === true
            );

            this.statisticsData.verifications++;

            return {
                success: verified,
                verified,
                container: container?.Name || null,
                status: container?.State?.Status || "unknown",
                health: container?.State?.Health?.Status || null
            };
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
                throw new Error("Docker migration handler is not configured");
            }

            const result = await this.handlers.migrate(migration);

            if (!result || result.success !== true) {
                throw new Error("Migration was not confirmed");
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
            if (typeof this.handlers.rollback !== "function") {
                throw new Error("Docker rollback handler is not configured");
            }

            const result = await this.handlers.rollback(deployment);

            if (!result || result.success !== true) {
                throw new Error("Rollback was not confirmed");
            }

            this.emit("rollback", {
                deploymentId: deployment.id || null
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
            if (!backup || typeof backup !== "object") {
                throw new TypeError("Backup request is required");
            }

            const deployment = backup.id
                ? this.running.get(backup.id)
                : null;

            const identifier = backup.containerId ||
                deployment?.containerId ||
                backup.container;

            if (!identifier) {
                throw new Error("Backup container is required");
            }

            const safeIdentifier = /^[a-f0-9]{12,64}$/i.test(identifier)
                ? this._validateContainerId(identifier)
                : this._validateName(identifier);

            const name = backup.name || `bxs-${Date.now()}`;

            if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,120}$/.test(name)) {
                throw new TypeError("Invalid backup name");
            }

            const output = await this._exec([
                "export",
                safeIdentifier
            ], {
                maxBuffer: this.maxBuffer,
                timeout: this.timeout
            });

            const buffer = Buffer.from(output.stdout, "utf8");

            if (buffer.length > this.maxBuffer) {
                throw new Error("Backup exceeds configured maxBuffer");
            }

            const checksum = crypto
                .createHash("sha256")
                .update(buffer)
                .digest("hex");

            this.statisticsData.backups++;

            return {
                success: true,
                file: `${name}.tar`,
                size: buffer.length,
                checksum,
                data: buffer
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
            if (!restoreRequest || typeof restoreRequest !== "object") {
                throw new TypeError("Restore request is required");
            }

            const data = restoreRequest.data;

            if (!Buffer.isBuffer(data) ||
                data.length === 0 ||
                data.length > this.maxBuffer) {
                throw new TypeError("A valid backup Buffer is required");
            }

            const name = this._validateName(
                restoreRequest.name || `bxs-restore-${Date.now()}`
            );

            const image = restoreRequest.image || this.image;

            if (typeof image !== "string" ||
                !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,254}$/.test(image)) {
                throw new TypeError("Invalid restore image");
            }

            const checksum = crypto
                .createHash("sha256")
                .update(data)
                .digest("hex");

            if (restoreRequest.checksum &&
                restoreRequest.checksum !== checksum) {
                throw new Error("Backup checksum mismatch");
            }

            const imported = await this._exec(
                ["import", "-", image],
                { timeout: this.timeout }
            );

            const imageId = imported.stdout.trim();

            if (!imageId.startsWith("sha256:") &&
                !/^[a-f0-9]{12,64}$/i.test(imageId)) {
                throw new Error("Docker import did not return a valid image ID");
            }

            this.statisticsData.restores++;

            return {
                success: true,
                image: imageId,
                name,
                checksum,
                restoredAt: Date.now()
            };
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
                    "info",
                    "--format",
                    "{{json .}}"
                ]);

                const containers = await this._json([
                    "ps",
                    "-a",
                    "--format",
                    "{{json .}}"
                ]).catch(async () => {
                    const result = await this._exec([
                        "ps",
                        "-a",
                        "--format",
                        "json"
                    ]);

                    return result.stdout
                        .split("\n")
                        .filter(Boolean)
                        .map(line => JSON.parse(line));
                });

                return {
                    online: true,
                    healthy: true,
                    provider: "docker",
                    containers: Array.isArray(containers)
                        ? containers.length
                        : this.running.size,
                    latency: Date.now() - start
                };
            } catch (error) {
                return {
                    online: false,
                    healthy: false,
                    provider: "docker",
                    containers: this.running.size,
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

        const deployment = this.running.get(id);

        return deployment
            ? structuredClone(deployment)
            : null;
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
            provider: "docker",
            network: this.network,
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

module.exports = DockerProvider;
