
"use strict";

/*
====================================================
BXS NETWORK
GOOGLE CLOUD PLATFORM DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Packages:
  npm install google-auth-library
  npm install @google-cloud/storage

Authentication:
  Application Default Credentials (ADC)

Required handlers:
  deployHandler
  removeHandler

Optional handlers:
  verifyHandler
  contractDeployer
  contractVerifier
  migrationHandler
  rollbackHandler
  backupHandler
  restoreHandler

No simulated cloud operations.
====================================================
*/

const crypto = require("crypto");
const { EventEmitter } = require("events");

class GCPProvider extends EventEmitter {
    constructor(options = {}) {
        super();

        this.project = options.project || process.env.GOOGLE_CLOUD_PROJECT || null;
        this.region = options.region || "us-central1";
        this.zone = options.zone || "us-central1-a";
        this.cluster = options.cluster || "bxs-cluster";

        this.bucket = options.bucket || null;
        this.storageClient = options.storageClient || null;
        this.authClient = options.authClient || null;

        this.handlers = {
            deploy: options.deployHandler || null,
            remove: options.removeHandler || null,
            verify: options.verifyHandler || null,
            deployContract: options.contractDeployer || null,
            verifyContract: options.contractVerifier || null,
            migrate: options.migrationHandler || null,
            rollback: options.rollbackHandler || null,
            backup: options.backupHandler || null,
            restore: options.restoreHandler || null
        };

        this.maxDeployments = options.maxDeployments ?? 100;
        this.maxBackupBytes = options.maxBackupBytes ?? 100 * 1024 * 1024;
        this.timeout = options.timeout ?? 120000;

        this.running = new Map();
        this.operations = new Set();
        this.locks = new Map();

        this.initialized = false;
        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            instances: 0,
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
        if (this.project !== null &&
            (typeof this.project !== "string" ||
             !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(this.project))) {
            throw new TypeError("Invalid GCP project ID");
        }

        if (typeof this.region !== "string" ||
            !/^[a-z]+-[a-z0-9]+[0-9]$/.test(this.region)) {
            throw new TypeError("Invalid GCP region");
        }

        if (typeof this.zone !== "string" ||
            !this.zone.startsWith(`${this.region}-`)) {
            throw new TypeError("GCP zone must belong to configured region");
        }

        if (typeof this.cluster !== "string" ||
            !/^[a-z][a-z0-9-]{0,38}$/.test(this.cluster)) {
            throw new TypeError("Invalid GCP cluster name");
        }

        if (this.bucket !== null &&
            (typeof this.bucket !== "string" ||
             !/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(this.bucket))) {
            throw new TypeError("Invalid GCP bucket name");
        }

        if (!Number.isSafeInteger(this.maxDeployments) ||
            this.maxDeployments < 1) {
            throw new TypeError("Invalid maxDeployments");
        }

        if (!Number.isSafeInteger(this.maxBackupBytes) ||
            this.maxBackupBytes < 1) {
            throw new TypeError("Invalid maxBackupBytes");
        }

        if (!Number.isSafeInteger(this.timeout) || this.timeout < 1000) {
            throw new TypeError("Invalid timeout");
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error("GCP provider has been destroyed");
        }
    }

    _requireProject() {
        this._assertActive();

        if (!this.project) {
            throw new Error("GCP project ID is required");
        }

        return this.project;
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

    async _loadStorage() {
        this._assertActive();

        if (!this.storageClient) {
            const { Storage } = require("@google-cloud/storage");

            this.storageClient = new Storage({
                projectId: this._requireProject()
            });
        }

        return this.storageClient;
    }

    async initialize() {
        return this._track(async () => {
            this._requireProject();

            if (this.bucket) {
                const storage = await this._loadStorage();
                const [exists] = await storage.bucket(this.bucket).exists();

                if (!exists) {
                    throw new Error(
                        `Configured GCP bucket does not exist: ${this.bucket}`
                    );
                }
            }

            if (this.authClient &&
                typeof this.authClient.getAccessToken === "function") {
                await this.authClient.getAccessToken();
            }

            this.initialized = true;

            this.emit("initialized", {
                provider: "gcp",
                project: this.project,
                region: this.region,
                zone: this.zone
            });

            return true;
        });
    }

    _validateRequest(request, target) {
        if (!request || typeof request !== "object" ||
            Array.isArray(request)) {
            throw new TypeError("Deployment request must be an object");
        }

        if (!target || typeof target !== "object" ||
            Array.isArray(target)) {
            throw new TypeError("Deployment target must be an object");
        }

        const name = target.name || request.name || "default";

        if (typeof name !== "string" ||
            !/^[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) {
            throw new TypeError("Invalid GCP deployment name");
        }

        const region = target.region || this.region;
        const zone = target.zone || this.zone;

        if (typeof region !== "string" ||
            !/^[a-z]+-[a-z0-9]+[0-9]$/.test(region)) {
            throw new TypeError("Invalid GCP region");
        }

        if (typeof zone !== "string" ||
            !zone.startsWith(`${region}-`)) {
            throw new TypeError("GCP zone does not match region");
        }

        return {
            name,
            region,
            zone,
            project: target.project || this.project,
            cluster: target.cluster || this.cluster
        };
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
            const config = this._validateRequest(request, target);

            if (this.running.size >= this.maxDeployments) {
                throw new Error("GCP deployment limit reached");
            }

            if (typeof this.handlers.deploy !== "function") {
                throw new Error(
                    "GCP deployHandler is required. " +
                    "No simulated deployment is allowed."
                );
            }

            this._requireProject();

            if (config.project !== this.project) {
                throw new Error(
                    "Cross-project deployment requires a dedicated configured provider"
                );
            }

            return this._withLock(`deploy:${config.name}`, async () => {
                const result = await this.handlers.deploy({
                    request,
                    target,
                    config,
                    project: this.project,
                    region: config.region,
                    zone: config.zone
                });

                if (!result ||
                    result.success !== true ||
                    typeof result.resourceId !== "string" ||
                    !result.resourceId.trim()) {
                    throw new Error(
                        "GCP deployment handler did not confirm a real resource ID"
                    );
                }

                const deployment = {
                    id: result.id || crypto.randomUUID(),
                    provider: "gcp",
                    project: this.project,
                    region: config.region,
                    zone: config.zone,
                    cluster: config.cluster,
                    target: config.name,
                    resourceId: result.resourceId,
                    instanceId: result.instanceId || null,
                    status: result.status || "RUNNING",
                    createdAt: Date.now(),
                    metadata: result.metadata || {}
                };

                if (this.running.has(deployment.id)) {
                    throw new Error("Duplicate GCP deployment ID");
                }

                this.running.set(deployment.id, deployment);

                this.statisticsData.deployments++;
                this.statisticsData.instances++;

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
                throw new TypeError("Resource object is required");
            }

            const deployment = resource.id
                ? this.running.get(resource.id)
                : null;

            const resourceId = resource.resourceId ||
                deployment?.resourceId;

            if (typeof resourceId !== "string" || !resourceId.trim()) {
                throw new Error("Real GCP resourceId is required");
            }

            if (typeof this.handlers.remove !== "function") {
                throw new Error("GCP removeHandler is not configured");
            }

            const result = await this.handlers.remove({
                resource,
                deployment,
                resourceId,
                project: this._requireProject()
            });

            if (!result || result.success !== true) {
                throw new Error("GCP resource removal was not confirmed");
            }

            if (resource.id) {
                this.running.delete(resource.id);
            }

            this.statisticsData.removals++;

            this.emit("removed", {
                id: resource.id || null,
                resourceId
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
                target,
                project: this._requireProject()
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

            const result = await this.handlers.verifyContract({
                contract,
                project: this._requireProject()
            });

            if (!result || result.success !== true) {
                return false;
            }

            this.statisticsData.verifications++;

            return true;
        });
    }

    /*
    ==========================================
    VERIFY RESOURCE
    ==========================================
    */

    async verify(resource = {}) {
        return this._track(async () => {
            if (typeof this.handlers.verify !== "function") {
                throw new Error("GCP verifyHandler is not configured");
            }

            const deployment = resource.id
                ? this.running.get(resource.id)
                : null;

            const resourceId = resource.resourceId ||
                deployment?.resourceId;

            if (!resourceId) {
                throw new Error("GCP resourceId is required");
            }

            const result = await this.handlers.verify({
                resource,
                deployment,
                resourceId,
                project: this._requireProject()
            });

            if (!result || result.success !== true) {
                return {
                    success: false,
                    verified: false
                };
            }

            this.statisticsData.verifications++;

            return {
                success: true,
                verified: true,
                details: result.details || null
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
                throw new Error("GCP migration handler is not configured");
            }

            const result = await this.handlers.migrate({
                migration,
                project: this._requireProject()
            });

            if (!result || result.success !== true) {
                throw new Error("GCP migration was not confirmed");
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
                throw new Error("GCP rollback handler is not configured");
            }

            const result = await this.handlers.rollback({
                deployment,
                project: this._requireProject()
            });

            if (!result || result.success !== true) {
                throw new Error("GCP rollback was not confirmed");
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

            if (typeof this.handlers.backup === "function") {
                const result = await this.handlers.backup({
                    backup,
                    project: this._requireProject(),
                    bucket: this.bucket
                });

                if (!result || result.success !== true) {
                    throw new Error("GCP backup was not confirmed");
                }

                this.statisticsData.backups++;

                return result;
            }

            if (!this.bucket) {
                throw new Error("GCP Cloud Storage bucket is required");
            }

            const data = backup.body;

            if (data === undefined || data === null) {
                throw new TypeError("backup.body is required");
            }

            const buffer = Buffer.isBuffer(data)
                ? data
                : Buffer.from(
                    typeof data === "string"
                        ? data
                        : JSON.stringify(data)
                );

            if (buffer.length > this.maxBackupBytes) {
                throw new Error("Backup exceeds maxBackupBytes");
            }

            const name = backup.name || crypto.randomUUID();

            if (typeof name !== "string" ||
                !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,150}$/.test(name)) {
                throw new TypeError("Invalid backup name");
            }

            const checksum = crypto
                .createHash("sha256")
                .update(buffer)
                .digest("hex");

            const storage = await this._loadStorage();
            const fileName = `${name}.backup`;
            const file = storage.bucket(this.bucket).file(fileName);

            await file.save(buffer, {
                resumable: false,
                validation: "crc32c",
                metadata: {
                    contentType: "application/octet-stream",
                    metadata: {
                        sha256: checksum,
                        provider: "bxs-gcp"
                    }
                }
            });

            this.statisticsData.backups++;

            return {
                success: true,
                bucket: this.bucket,
                object: fileName,
                size: buffer.length,
                checksum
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
            if (typeof this.handlers.restore === "function") {
                const result = await this.handlers.restore({
                    restoreRequest,
                    project: this._requireProject(),
                    bucket: this.bucket
                });

                if (!result || result.success !== true) {
                    throw new Error("GCP restore was not confirmed");
                }

                this.statisticsData.restores++;

                return result;
            }

            if (!this.bucket) {
                throw new Error("GCP Cloud Storage bucket is required");
            }

            if (typeof restoreRequest.object !== "string" ||
                !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,150}\.backup$/.test(
                    restoreRequest.object
                )) {
                throw new TypeError("Invalid backup object name");
            }

            const storage = await this._loadStorage();
            const file = storage.bucket(this.bucket).file(
                restoreRequest.object
            );

            const [exists] = await file.exists();

            if (!exists) {
                throw new Error("GCP backup object does not exist");
            }

            const [metadata] = await file.getMetadata();

            const size = Number(metadata.size);

            if (!Number.isSafeInteger(size) ||
                size < 0 ||
                size > this.maxBackupBytes) {
                throw new Error("Backup size is invalid or exceeds limit");
            }

            const [buffer] = await file.download();

            if (buffer.length !== size) {
                throw new Error("Downloaded backup size mismatch");
            }

            const checksum = crypto
                .createHash("sha256")
                .update(buffer)
                .digest("hex");

            const expected = metadata.metadata?.sha256;

            if (!expected || expected !== checksum) {
                throw new Error("GCP backup checksum verification failed");
            }

            this.statisticsData.restores++;

            return {
                success: true,
                object: restoreRequest.object,
                size: buffer.length,
                checksum,
                data: buffer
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
            try {
                this._requireProject();

                if (!this.authClient) {
                    const { GoogleAuth } = require("google-auth-library");

                    this.authClient = new GoogleAuth({
                        scopes: [
                            "https://www.googleapis.com/auth/cloud-platform"
                        ]
                    });
                }

                const client = await this.authClient.getClient();

                await client.getAccessToken();

                return {
                    online: true,
                    healthy: true,
                    provider: "gcp",
                    project: this.project,
                    region: this.region,
                    zone: this.zone,
                    deployments: this.running.size,
                    latency: null
                };
            } catch (error) {
                return {
                    online: false,
                    healthy: false,
                    provider: "gcp",
                    project: this.project,
                    region: this.region,
                    deployments: this.running.size,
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
            provider: "gcp",
            project: this.project,
            region: this.region,
            zone: this.zone,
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

module.exports = GCPProvider;
