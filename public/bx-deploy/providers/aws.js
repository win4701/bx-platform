
"use strict";

/*
====================================================
BXS NETWORK
AWS DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

AWS SDK v3 integration.

Supported:
- EC2 instance deployment.
- EC2 instance termination.
- EC2 deployment verification.
- EC2 health checks.
- S3 backup upload.
- S3 backup retrieval.
- Injectable migration and rollback handlers.
- Injectable smart contract deployment and verification.

Requirements:
- @aws-sdk/client-ec2
- @aws-sdk/client-s3

No simulated deployments or fake success responses.
*/

const crypto = require("crypto");

class AWSProvider {

    constructor(options = {}) {

        this.region = options.region || "us-east-1";
        this.cluster = options.cluster || "bxs-cluster";

        this.ec2Client = options.ec2Client || null;
        this.s3Client = options.s3Client || null;

        this.bucket = options.bucket || null;

        this.commands = options.commands || {};

        this.migrationHandler =
            options.migrationHandler || null;

        this.rollbackHandler =
            options.rollbackHandler || null;

        this.contractDeployer =
            options.contractDeployer || null;

        this.contractVerifier =
            options.contractVerifier || null;

        this.running = new Map();

        this.operations = new Set();

        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            instances: 0,
            terminated: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            rollbacks: 0,
            verifications: 0,
            failures: 0
        };

        this.maxDeployments =
            options.maxDeployments || 10000;

        this.maxBackupBytes =
            options.maxBackupBytes || 100 * 1024 * 1024;

        this.s3Prefix =
            options.s3Prefix || "bxs-backups";

        this.defaultTags = {
            ...(options.tags || {}),
            ManagedBy: "BXS-Network",
            BXSCluster: this.cluster
        };
    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    _assertActive() {

        if (this.destroyed) {
            throw new Error("AWS provider has been destroyed");
        }
    }

    _track(operation) {

        this._assertActive();

        const promise = Promise.resolve().then(operation);

        this.operations.add(promise);

        promise.finally(() => {
            this.operations.delete(promise);
        }).catch(() => {});

        return promise;
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _requiredString(value, name) {

        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new Error(`${name} is required`);
        }

        return value.trim();
    }

    _validateRegion(region) {

        return this._requiredString(
            region || this.region,
            "AWS region"
        );
    }

    _validateInstanceConfig(request = {}, target = {}) {

        const config = {
            ...(request.instanceConfig || {}),
            ...(target.instanceConfig || {})
        };

        const imageId =
            config.ImageId ||
            request.ImageId ||
            target.ImageId;

        const instanceType =
            config.InstanceType ||
            request.InstanceType ||
            target.InstanceType;

        const subnetId =
            config.SubnetId ||
            request.SubnetId ||
            target.SubnetId;

        const securityGroupIds =
            config.SecurityGroupIds ||
            request.SecurityGroupIds ||
            target.SecurityGroupIds;

        const image = this._requiredString(
            imageId,
            "EC2 ImageId"
        );

        const type = this._requiredString(
            instanceType,
            "EC2 InstanceType"
        );

        const subnet = this._requiredString(
            subnetId,
            "EC2 SubnetId"
        );

        if (
            !Array.isArray(securityGroupIds) ||
            securityGroupIds.length === 0 ||
            securityGroupIds.some(
                id => typeof id !== "string" || !id.trim()
            )
        ) {
            throw new Error(
                "At least one valid SecurityGroupId is required"
            );
        }

        const minCount = config.MinCount ?? 1;
        const maxCount = config.MaxCount ?? 1;

        if (
            !Number.isInteger(minCount) ||
            !Number.isInteger(maxCount) ||
            minCount < 1 ||
            maxCount < minCount ||
            maxCount > 10
        ) {
            throw new Error("Invalid EC2 instance count");
        }

        const name = String(
            target.name || request.name || "bxs-deployment"
        );

        if (
            name.length > 128 ||
            !/^[a-zA-Z0-9._-]+$/.test(name)
        ) {
            throw new Error("Invalid deployment name");
        }

        return {
            imageId: image,
            instanceType: type,
            subnetId: subnet,
            securityGroupIds,
            minCount,
            maxCount,
            name,
            keyName: config.KeyName || undefined,
            userData: config.UserData || undefined,
            iamInstanceProfile: config.IamInstanceProfile || undefined,
            blockDeviceMappings:
                config.BlockDeviceMappings || undefined,
            metadataOptions:
                config.MetadataOptions || undefined,
            monitoring:
                config.Monitoring || undefined,
            associatePublicIp:
                config.AssociatePublicIpAddress === true
        };
    }

    _validateResource(resource) {

        if (!resource || typeof resource !== "object") {
            throw new Error("Invalid AWS resource");
        }

        return {
            id: resource.id || null,
            instanceId: this._requiredString(
                resource.instanceId,
                "EC2 instanceId"
            ),
            region: this._validateRegion(resource.region)
        };
    }

    /*
    ==========================================
    AWS COMMAND LOADING
    ==========================================
    */

    _getCommand(name, packageName) {

        if (this.commands[name]) {
            return this.commands[name];
        }

        try {

            const sdk = require(packageName);

            if (typeof sdk[name] !== "function") {
                throw new Error(`${name} is unavailable`);
            }

            return sdk[name];

        } catch (error) {

            throw new Error(
                `AWS SDK dependency or command unavailable: ${name}. ${error.message}`
            );
        }
    }

    async _send(client, commandName, packageName, input) {

        this._assertActive();

        if (!client || typeof client.send !== "function") {
            throw new Error(
                `AWS client is not configured for ${commandName}`
            );
        }

        const Command = this._getCommand(
            commandName,
            packageName
        );

        return client.send(new Command(input));
    }

    /*
    ==========================================
    DEPLOY EC2
    ==========================================
    */

    async deploy(request = {}, target = {}) {

        return this._track(async () => {

            if (this.running.size >= this.maxDeployments) {
                throw new Error("Maximum deployment limit reached");
            }

            const config = this._validateInstanceConfig(
                request,
                target
            );

            const region = this._validateRegion(
                target.region || request.region || this.region
            );

            const id = crypto.randomUUID();

            const tags = {
                ...this.defaultTags,
                ...(request.tags || {}),
                ...(target.tags || {}),
                Name: config.name,
                BXSDeploymentId: id
            };

            const tagSpecifications = [{
                ResourceType: "instance",
                Tags: Object.entries(tags).map(
                    ([Key, Value]) => ({
                        Key,
                        Value: String(Value)
                    })
                )
            }];

            const input = {
                ImageId: config.imageId,
                InstanceType: config.instanceType,
                MinCount: config.minCount,
                MaxCount: config.maxCount,
                SubnetId: config.subnetId,
                SecurityGroupIds: config.securityGroupIds,
                TagSpecifications: tagSpecifications
            };

            if (config.keyName) {
                input.KeyName = config.keyName;
            }

            if (config.userData) {
                input.UserData = Buffer
                    .from(config.userData, "utf8")
                    .toString("base64");
            }

            if (config.iamInstanceProfile) {
                input.IamInstanceProfile =
                    config.iamInstanceProfile;
            }

            if (config.blockDeviceMappings) {
                input.BlockDeviceMappings =
                    config.blockDeviceMappings;
            }

            if (config.metadataOptions) {
                input.MetadataOptions =
                    config.metadataOptions;
            }

            if (config.monitoring) {
                input.Monitoring = config.monitoring;
            }

            if (config.associatePublicIp) {
                input.NetworkInterfaces = [{
                    DeviceIndex: 0,
                    SubnetId: config.subnetId,
                    Groups: config.securityGroupIds,
                    AssociatePublicIpAddress: true
                }];

                delete input.SubnetId;
                delete input.SecurityGroupIds;
            }

            let response;

            try {

                response = await this._send(
                    this.ec2Client,
                    "RunInstancesCommand",
                    "@aws-sdk/client-ec2",
                    input
                );

            } catch (error) {

                this.statisticsData.failures++;
                throw error;
            }

            const instances = response?.Instances || [];

            if (
                instances.length < config.minCount ||
                instances.some(instance => !instance.InstanceId)
            ) {
                this.statisticsData.failures++;

                throw new Error(
                    "AWS did not return the expected EC2 instance IDs"
                );
            }

            const deployment = {
                id,
                provider: "aws",
                region,
                cluster: this.cluster,
                target: config.name,
                instanceId: instances[0].InstanceId,
                instanceIds: instances.map(
                    instance => instance.InstanceId
                ),
                status: "PENDING",
                imageId: config.imageId,
                instanceType: config.instanceType,
                createdAt: Date.now()
            };

            this.running.set(id, deployment);

            this.statisticsData.deployments++;
            this.statisticsData.instances += instances.length;

            return {
                success: true,
                deployment: this._clone(deployment)
            };
        });
    }

    /*
    ==========================================
    REMOVE / TERMINATE EC2
    ==========================================
    */

    async remove(resource) {

        return this._track(async () => {

            const validated = this._validateResource(resource);

            const instanceIds =
                Array.isArray(resource.instanceIds) &&
                resource.instanceIds.length
                    ? resource.instanceIds
                    : [validated.instanceId];

            const response = await this._send(
                this.ec2Client,
                "TerminateInstancesCommand",
                "@aws-sdk/client-ec2",
                {
                    InstanceIds: instanceIds
                }
            );

            const stateChanges =
                response?.TerminatingInstances || [];

            if (
                stateChanges.length !== instanceIds.length
            ) {
                throw new Error(
                    "AWS termination response did not confirm all requested instances"
                );
            }

            if (validated.id) {
                this.running.delete(validated.id);
            }

            this.statisticsData.terminated +=
                stateChanges.length;

            return {
                success: true,
                terminated: stateChanges.map(item => ({
                    instanceId: item.InstanceId,
                    previousState: item.PreviousState?.Name,
                    currentState: item.CurrentState?.Name
                }))
            };
        });
    }

    /*
    ==========================================
    VERIFY DEPLOYMENT
    ==========================================
    */

    async verify(request = {}) {

        return this._track(async () => {

            const instanceId = this._requiredString(
                request.instanceId ||
                request.resource?.instanceId,
                "EC2 instanceId"
            );

            const region = this._validateRegion(
                request.region
            );

            const response = await this._send(
                this.ec2Client,
                "DescribeInstancesCommand",
                "@aws-sdk/client-ec2",
                {
                    InstanceIds: [instanceId]
                }
            );

            const instance = response
                ?.Reservations
                ?.flatMap(item => item.Instances || [])
                .find(item => item.InstanceId === instanceId);

            if (!instance) {
                this.statisticsData.verifications++;

                return {
                    success: false,
                    verified: false,
                    instanceId,
                    reason: "INSTANCE_NOT_FOUND"
                };
            }

            const state = instance.State?.Name;

            const verified = state === "running";

            this.statisticsData.verifications++;

            return {
                success: verified,
                verified,
                instanceId,
                state,
                region,
                imageId: instance.ImageId,
                instanceType: instance.InstanceType,
                launchTime: instance.LaunchTime
                    ? new Date(instance.LaunchTime).getTime()
                    : null
            };
        });
    }

    /*
    ==========================================
    CONTRACT DEPLOYMENT
    ==========================================
    */

    async deployContract(request = {}) {

        this._assertActive();

        if (typeof this.contractDeployer !== "function") {
            throw new Error(
                "A real contractDeployer handler is required"
            );
        }

        const result = await this.contractDeployer(request);

        if (
            !result ||
            typeof result !== "object" ||
            result.success !== true ||
            !result.address ||
            !result.tx
        ) {
            throw new Error(
                "Contract deployment was not explicitly confirmed"
            );
        }

        return result;
    }

    /*
    ==========================================
    CONTRACT VERIFICATION
    ==========================================
    */

    async verifyContract(request = {}) {

        this._assertActive();

        if (typeof this.contractVerifier !== "function") {
            throw new Error(
                "A real contractVerifier handler is required"
            );
        }

        const result = await this.contractVerifier(request);

        if (
            !result ||
            typeof result !== "object" ||
            typeof result.success !== "boolean"
        ) {
            throw new Error(
                "Invalid contract verification response"
            );
        }

        this.statisticsData.verifications++;

        return result;
    }

    /*
    ==========================================
    MIGRATION
    ==========================================
    */

    async migrate(migration = {}) {

        this._assertActive();

        if (typeof this.migrationHandler !== "function") {
            throw new Error(
                "AWS migrationHandler is not configured"
            );
        }

        const result = await this.migrationHandler(migration);

        if (!result || result.success !== true) {
            this.statisticsData.failures++;

            throw new Error(
                result?.error || "AWS migration failed"
            );
        }

        this.statisticsData.migrations++;

        return result;
    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(request = {}) {

        this._assertActive();

        if (typeof this.rollbackHandler !== "function") {
            throw new Error(
                "AWS rollbackHandler is not configured"
            );
        }

        const result = await this.rollbackHandler(request);

        if (!result || result.success !== true) {
            this.statisticsData.failures++;

            throw new Error(
                result?.error || "AWS rollback failed"
            );
        }

        this.statisticsData.rollbacks++;

        return result;
    }

    /*
    ==========================================
    BACKUP TO S3
    ==========================================
    */

    async backup(backup = {}) {

        return this._track(async () => {

            if (!this.bucket) {
                throw new Error("S3 backup bucket is required");
            }

            if (
                backup.body === undefined ||
                backup.body === null
            ) {
                throw new Error(
                    "Backup body is required; empty placeholder backups are not allowed"
                );
            }

            const body = Buffer.isBuffer(backup.body)
                ? backup.body
                : Buffer.from(
                    typeof backup.body === "string"
                        ? backup.body
                        : JSON.stringify(backup.body),
                    "utf8"
                );

            if (body.length > this.maxBackupBytes) {
                throw new Error("Backup exceeds configured size limit");
            }

            const name = this._requiredString(
                backup.name,
                "Backup name"
            );

            if (
                name.includes("..") ||
                name.includes("/") ||
                name.includes("\\")
            ) {
                throw new Error("Invalid backup name");
            }

            const key = [
                this.s3Prefix.replace(/^\/+|\/+$/g, ""),
                `${Date.now()}-${crypto.randomUUID()}-${name}`
            ].join("/");

            const checksum = crypto
                .createHash("sha256")
                .update(body)
                .digest("hex");

            const result = await this._send(
                this.s3Client,
                "PutObjectCommand",
                "@aws-sdk/client-s3",
                {
                    Bucket: this.bucket,
                    Key: key,
                    Body: body,
                    ContentLength: body.length,
                    ContentType: backup.contentType ||
                        "application/octet-stream",
                    Metadata: {
                        "bxs-sha256": checksum
                    },
                    ServerSideEncryption:
                        backup.serverSideEncryption || "AES256"
                }
            );

            this.statisticsData.backups++;

            return {
                success: true,
                bucket: this.bucket,
                object: key,
                size: body.length,
                checksum,
                etag: result?.ETag || null,
                versionId: result?.VersionId || null
            };
        });
    }

    /*
    ==========================================
    RESTORE FROM S3
    ==========================================
    */

    async restore(request = {}) {

        return this._track(async () => {

            const bucket = request.bucket || this.bucket;

            if (!bucket) {
                throw new Error("S3 restore bucket is required");
            }

            const key = this._requiredString(
                request.object || request.key,
                "S3 object key"
            );

            if (
                key.includes("..") ||
                key.startsWith("/")
            ) {
                throw new Error("Invalid S3 object key");
            }

            const result = await this._send(
                this.s3Client,
                "GetObjectCommand",
                "@aws-sdk/client-s3",
                {
                    Bucket: bucket,
                    Key: key,
                    VersionId: request.versionId
                }
            );

            if (!result?.Body) {
                throw new Error("S3 object body is missing");
            }

            const chunks = [];
            let size = 0;

            for await (const chunk of result.Body) {

                const buffer = Buffer.from(chunk);

                size += buffer.length;

                if (size > this.maxBackupBytes) {
                    throw new Error(
                        "Restored backup exceeds configured size limit"
                    );
                }

                chunks.push(buffer);
            }

            const body = Buffer.concat(chunks);

            const checksum = crypto
                .createHash("sha256")
                .update(body)
                .digest("hex");

            const expectedChecksum =
                result.Metadata?.["bxs-sha256"];

            if (
                expectedChecksum &&
                expectedChecksum !== checksum
            ) {
                throw new Error(
                    "S3 backup checksum verification failed"
                );
            }

            this.statisticsData.restores++;

            return {
                success: true,
                bucket,
                object: key,
                size: body.length,
                checksum,
                body,
                contentType: result.ContentType || null,
                versionId: result.VersionId || null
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

            const startedAt = Date.now();

            await this._send(
                this.ec2Client,
                "DescribeInstancesCommand",
                "@aws-sdk/client-ec2",
                {
                    MaxResults: 5
                }
            );

            return {
                online: true,
                healthy: true,
                provider: "aws",
                region: this.region,
                cluster: this.cluster,
                deployments: this.running.size,
                latency: Date.now() - startedAt
            };
        });
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        this._assertActive();

        return this.running.has(id);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        this._assertActive();

        const deployment = this.running.get(id);

        return deployment
            ? this._clone(deployment)
            : null;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        this._assertActive();

        return Array.from(
            this.running.values()
        ).map(item => this._clone(item));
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
            online: true,
            provider: "aws",
            region: this.region,
            cluster: this.cluster,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    CLONE
    ==========================================
    */

    _clone(value) {

        return JSON.parse(JSON.stringify(value));
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {

        if (this.destroyed) {
            return true;
        }

        // Wait for already-started provider operations.
        await Promise.allSettled(
            Array.from(this.operations)
        );

        this.running.clear();

        this.destroyed = true;

        return true;
    }

}

module.exports = AWSProvider;
