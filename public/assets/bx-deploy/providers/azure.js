
"use strict";

/*
====================================================
BXS NETWORK
AZURE DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Requirements:
  npm install @azure/identity @azure/arm-resources
  npm install @azure/arm-compute @azure/arm-storage
  npm install @azure/storage-blob

Authentication:
  Azure DefaultAzureCredential

Important:
  - No simulated deployment success.
  - No fabricated Azure resource IDs.
  - Contract deployment requires an injected BXS handler.
  - Migration and rollback require explicit handlers.
====================================================
*/

const crypto = require("crypto");
const { EventEmitter } = require("events");

class AzureProvider extends EventEmitter {
    constructor(options = {}) {
        super();

        this.provider = "azure";
        this.region = options.region || "eastus";
        this.resourceGroup = options.resourceGroup || "bxs-network";
        this.subscriptionId = options.subscriptionId || process.env.AZURE_SUBSCRIPTION_ID;

        this.credential = options.credential || null;

        this.clients = {
            resources: options.resourcesClient || null,
            compute: options.computeClient || null,
            storage: options.storageClient || null
        };

        this.commandHandlers = {
            deploy: options.deployHandler || null,
            verify: options.verifyHandler || null,
            deployContract: options.contractDeployer || null,
            verifyContract: options.contractVerifier || null,
            migrate: options.migrationHandler || null,
            rollback: options.rollbackHandler || null,
            backup: options.backupHandler || null,
            restore: options.restoreHandler || null
        };

        this.storageAccount = options.storageAccount || null;
        this.backupContainer = options.backupContainer || "backups";

        this.maxDeployments = options.maxDeployments ?? 100;
        this.maxBackupBytes = options.maxBackupBytes ?? 100 * 1024 * 1024;

        this.running = new Map();
        this.operations = new Set();
        this.locks = new Map();

        this.destroyed = false;
        this.initialized = false;

        this.statisticsData = {
            deployments: 0,
            resources: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            failures: 0
        };

        this._validateConfiguration();
    }

    _validateConfiguration() {
        if (!/^[a-z0-9-]{1,90}$/i.test(this.resourceGroup)) {
            throw new TypeError("Invalid Azure resource group name");
        }

        if (!/^[a-z0-9-]{3,24}$/.test(this.backupContainer)) {
            throw new TypeError("Invalid Azure Blob container name");
        }

        if (!Number.isSafeInteger(this.maxDeployments) || this.maxDeployments < 1) {
            throw new TypeError("maxDeployments must be a positive integer");
        }

        if (!Number.isSafeInteger(this.maxBackupBytes) || this.maxBackupBytes < 1) {
            throw new TypeError("maxBackupBytes must be a positive integer");
        }

        if (this.subscriptionId &&
            !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(this.subscriptionId)) {
            throw new TypeError("Invalid Azure subscription ID");
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error("Azure provider has been destroyed");
        }
    }

    _requireSubscription() {
        this._assertActive();

        if (!this.subscriptionId) {
            throw new Error("AZURE_SUBSCRIPTION_ID is required");
        }

        return this.subscriptionId;
    }

    async _track(operation) {
        this._assertActive();

        const promise = Promise.resolve().then(operation);
        this.operations.add(promise);

        try {
            return await promise;
        } catch (error) {
            this.statisticsData.failures++;
            throw error;
        } finally {
            this.operations.delete(promise);
        }
    }

    async _loadAzure() {
        this._assertActive();

        if (!this.credential) {
            const identity = require("@azure/identity");
            this.credential = new identity.DefaultAzureCredential();
        }

        if (!this.clients.compute) {
            const compute = require("@azure/arm-compute");
            this.clients.compute = new compute.ComputeManagementClient(
                this.credential,
                this._requireSubscription()
            );
        }

        if (!this.clients.resources) {
            const resources = require("@azure/arm-resources");
            this.clients.resources = new resources.ResourceManagementClient(
                this.credential,
                this._requireSubscription()
            );
        }

        if (!this.clients.storage && this.storageAccount) {
            const storage = require("@azure/storage-blob");

            const accountUrl = `https://${this.storageAccount}.blob.core.windows.net`;

            this.clients.storage = new storage.BlobServiceClient(
                accountUrl,
                this.credential
            );
        }

        return this.clients;
    }

    async initialize() {
        this._assertActive();

        await this._loadAzure();

        this.initialized = true;

        this.emit("initialized", {
            provider: this.provider,
            region: this.region,
            resourceGroup: this.resourceGroup
        });

        return true;
    }

    _validateDeploymentRequest(request, target) {
        if (!request || typeof request !== "object" || Array.isArray(request)) {
            throw new TypeError("Deployment request must be an object");
        }

        if (!target || typeof target !== "object" || Array.isArray(target)) {
            throw new TypeError("Deployment target must be an object");
        }

        const name = target.name || request.name;

        if (typeof name !== "string" ||
            !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,62}$/.test(name)) {
            throw new TypeError("Invalid Azure deployment name");
        }

        return {
            name,
            region: target.region || this.region,
            resourceGroup: target.resourceGroup || this.resourceGroup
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
            const config = this._validateDeploymentRequest(request, target);

            if (this.running.size >= this.maxDeployments) {
                throw new Error("Azure deployment limit reached");
            }

            if (typeof this.commandHandlers.deploy !== "function") {
                throw new Error(
                    "Azure deployment handler is not configured. " +
                    "Configure deployHandler with a real Azure deployment implementation."
                );
            }

            this._requireSubscription();

            return this._withLock(`deploy:${config.name}`, async () => {
                const result = await this.commandHandlers.deploy({
                    request,
                    target,
                    name: config.name,
                    region: config.region,
                    resourceGroup: config.resourceGroup,
                    subscriptionId: this.subscriptionId,
                    credential: this.credential,
                    clients: await this._loadAzure()
                });

                if (!result || result.success !== true || !result.resourceId) {
                    throw new Error("Azure deployment did not return a confirmed resource ID");
                }

                const deployment = {
                    id: result.id || crypto.randomUUID(),
                    provider: this.provider,
                    region: config.region,
                    resourceGroup: config.resourceGroup,
                    target: config.name,
                    resourceId: result.resourceId,
                    resourceType: result.resourceType || null,
                    status: result.status || "RUNNING",
                    createdAt: Date.now(),
                    metadata: result.metadata || {}
                };

                if (this.running.has(deployment.id)) {
                    throw new Error("Duplicate deployment ID returned by Azure handler");
                }

                this.running.set(deployment.id, deployment);

                this.statisticsData.deployments++;
                this.statisticsData.resources++;

                this.emit("deployed", { ...deployment });

                return {
                    success: true,
                    deployment: { ...deployment }
                };
            });
        });
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(resource) {
        return this._track(async () => {
            if (!resource || typeof resource !== "object") {
                throw new TypeError("Resource object is required");
            }

            const deployment = this.running.get(resource.id) || resource;

            if (!deployment.resourceId ||
                typeof deployment.resourceId !== "string") {
                throw new Error("A real Azure resourceId is required");
            }

            const clients = await this._loadAzure();

            if (typeof resource.removeHandler === "function") {
                await resource.removeHandler({
                    resourceId: deployment.resourceId,
                    resourceGroup: deployment.resourceGroup || this.resourceGroup,
                    clients
                });
            } else {
                throw new Error(
                    "Resource removal handler is not configured. " +
                    "Refusing to report a successful deletion."
                );
            }

            if (resource.id) {
                this.running.delete(resource.id);
            }

            this.emit("removed", {
                id: resource.id || null,
                resourceId: deployment.resourceId
            });

            return { success: true };
        });
    }

    /*
    ==========================================
    CONTRACT DEPLOYMENT
    ==========================================
    */

    async deployContract(request = {}, target = {}) {
        return this._track(async () => {
            const handler = this.commandHandlers.deployContract;

            if (typeof handler !== "function") {
                throw new Error("BXS contract deployer is not configured");
            }

            const result = await handler({
                request,
                target,
                region: this.region,
                resourceGroup: this.resourceGroup,
                subscriptionId: this._requireSubscription(),
                clients: await this._loadAzure()
            });

            if (!result ||
                result.success !== true ||
                typeof result.address !== "string" ||
                typeof result.tx !== "string") {
                throw new Error("Contract deployment was not confirmed");
            }

            // BXS contract address prefix is xb.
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
            if (typeof this.commandHandlers.verifyContract !== "function") {
                throw new Error("BXS contract verifier is not configured");
            }

            const result = await this.commandHandlers.verifyContract({
                contract,
                clients: await this._loadAzure()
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
    VERIFY
    ==========================================
    */

    async verify(resource) {
        return this._track(async () => {
            if (typeof this.commandHandlers.verify !== "function") {
                throw new Error("Azure verification handler is not configured");
            }

            const result = await this.commandHandlers.verify({
                resource,
                clients: await this._loadAzure()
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
            if (typeof this.commandHandlers.migrate !== "function") {
                throw new Error("Azure migration handler is not configured");
            }

            const result = await this.commandHandlers.migrate({
                migration,
                clients: await this._loadAzure()
            });

            if (!result || result.success !== true) {
                throw new Error("Azure migration was not confirmed");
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
            if (typeof this.commandHandlers.rollback !== "function") {
                throw new Error("Azure rollback handler is not configured");
            }

            const result = await this.commandHandlers.rollback({
                deployment,
                clients: await this._loadAzure()
            });

            if (!result || result.success !== true) {
                throw new Error("Azure rollback was not confirmed");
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
            if (typeof this.commandHandlers.backup === "function") {
                const result = await this.commandHandlers.backup({
                    backup,
                    clients: await this._loadAzure(),
                    storageAccount: this.storageAccount,
                    container: this.backupContainer
                });

                if (!result || result.success !== true) {
                    throw new Error("Azure backup was not confirmed");
                }

                this.statisticsData.backups++;

                return result;
            }

            if (!this.storageAccount) {
                throw new Error("Azure storageAccount is required for Blob backups");
            }

            const clients = await this._loadAzure();

            if (!clients.storage) {
                throw new Error("Azure Blob Storage client is unavailable");
            }

            const data = backup.body;

            if (data === undefined || data === null) {
                throw new TypeError("backup.body is required");
            }

            const buffer = Buffer.isBuffer(data)
                ? data
                : Buffer.from(
                    typeof data === "string" ? data : JSON.stringify(data)
                );

            if (buffer.length > this.maxBackupBytes) {
                throw new Error("Backup exceeds maxBackupBytes");
            }

            const name = backup.name || crypto.randomUUID();

            if (!/^[a-zA-Z0-9._-]{1,180}$/.test(name)) {
                throw new TypeError("Invalid backup name");
            }

            const checksum = crypto
                .createHash("sha256")
                .update(buffer)
                .digest("hex");

            const container = clients.storage.getContainerClient(
                this.backupContainer
            );

            await container.createIfNotExists();

            const blobName = `${name}.backup`;
            const blob = container.getBlockBlobClient(blobName);

            await blob.uploadData(buffer, {
                blobHTTPHeaders: {
                    blobContentType: "application/octet-stream"
                },
                metadata: {
                    sha256: checksum
                }
            });

            this.statisticsData.backups++;

            return {
                success: true,
                storageAccount: this.storageAccount,
                container: this.backupContainer,
                file: blobName,
                size: buffer.length,
                checksum,
                url: blob.url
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
            if (typeof this.commandHandlers.restore !== "function") {
                throw new Error("Azure restore handler is not configured");
            }

            const result = await this.commandHandlers.restore({
                restoreRequest,
                clients: await this._loadAzure(),
                storageAccount: this.storageAccount,
                container: this.backupContainer
            });

            if (!result || result.success !== true) {
                throw new Error("Azure restore was not confirmed");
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
            try {
                const clients = await this._loadAzure();

                let azureReachable = false;

                if (clients.resources &&
                    typeof clients.resources.resourceGroups.get === "function") {
                    await clients.resources.resourceGroups.get(this.resourceGroup);
                    azureReachable = true;
                } else if (clients.compute &&
                    typeof clients.compute.virtualMachines.list === "function") {
                    const iterator = clients.compute.virtualMachines.list(
                        this.resourceGroup
                    );

                    await iterator.next();
                    azureReachable = true;
                } else {
                    throw new Error("No Azure health probe is available");
                }

                return {
                    online: azureReachable,
                    healthy: azureReachable,
                    provider: this.provider,
                    region: this.region,
                    resourceGroup: this.resourceGroup,
                    deployments: this.running.size,
                    latency: null
                };
            } catch (error) {
                return {
                    online: false,
                    healthy: false,
                    provider: this.provider,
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

        return deployment ? structuredClone(deployment) : null;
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
            provider: this.provider,
            region: this.region,
            resourceGroup: this.resourceGroup,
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

        await Promise.allSettled(Array.from(this.operations));

        this.destroyed = true;
        this.running.clear();
        this.locks.clear();

        this.removeAllListeners();

        return true;
    }
}

module.exports = AzureProvider;
