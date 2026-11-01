
"use strict";

/*
=========================================================
BXS NETWORK
SSH DEPLOYMENT PROVIDER
Version: 4.2.0
=========================================================

Features:
- SSH connection lifecycle
- Connection and execution timeouts
- SFTP recursive deployment
- Atomic staging and publication
- Safe remote path validation
- Shell argument escaping
- Bounded command output
- Real deployment verification
- Backup and restore
- Rollback
- Per-target operation locks
- Graceful cleanup
- Statistics

Requirements:
npm install ssh2

Security:
- No shell interpolation of untrusted raw values.
- No silent deployment failures.
- No fake contract deployment.
- No fake verification.
=========================================================
*/

const crypto = require("crypto");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { Client } = require("ssh2");

const VERSION = "4.2.0";

class SSHProviderError extends Error {
    constructor(message, code = "SSH_PROVIDER_ERROR", options = {}) {
        super(message);
        this.name = "SSHProviderError";
        this.code = code;

        if (options.cause !== undefined) {
            this.cause = options.cause;
        }

        if (options.details !== undefined) {
            this.details = options.details;
        }
    }
}

class SSHProvider {

    constructor(options = {}) {
        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("SSH options must be an object");
        }

        this.host = options.host || "127.0.0.1";
        this.port = options.port ?? 22;
        this.username = options.username || "root";

        this.password = options.password ?? null;
        this.privateKey = options.privateKey ?? null;
        this.passphrase = options.passphrase ?? undefined;

        this.readyTimeout = options.readyTimeout ?? 15000;
        this.commandTimeout = options.commandTimeout ?? 60000;
        this.transferTimeout = options.transferTimeout ?? 300000;
        this.maxOutputBytes = options.maxOutputBytes ?? 1024 * 1024;
        this.maxSourceFiles = options.maxSourceFiles ?? 100000;
        this.maxSourceBytes = options.maxSourceBytes ?? 1024 * 1024 * 1024;

        this.remotePath = options.remotePath || "/opt/bxs";

        this.hostVerifier = options.hostVerifier ?? null;
        this.agent = options.agent ?? undefined;

        this.running = new Map();
        this.backups = new Map();
        this.locks = new Map();

        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            connections: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            removals: 0,
            rollbacks: 0,
            failures: 0
        };

        this._validateConfig();
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    _validateConfig() {
        if (
            typeof this.host !== "string" ||
            !this.host.trim() ||
            this.host.length > 253
        ) {
            throw new TypeError("Invalid SSH host");
        }

        if (
            !Number.isSafeInteger(this.port) ||
            this.port < 1 ||
            this.port > 65535
        ) {
            throw new RangeError("Invalid SSH port");
        }

        if (
            typeof this.username !== "string" ||
            !/^[a-zA-Z0-9_.-]{1,64}$/.test(this.username)
        ) {
            throw new TypeError("Invalid SSH username");
        }

        for (const [name, value] of [
            ["readyTimeout", this.readyTimeout],
            ["commandTimeout", this.commandTimeout],
            ["transferTimeout", this.transferTimeout],
            ["maxOutputBytes", this.maxOutputBytes],
            ["maxSourceFiles", this.maxSourceFiles],
            ["maxSourceBytes", this.maxSourceBytes]
        ]) {
            if (!Number.isSafeInteger(value) || value < 1) {
                throw new RangeError(`Invalid ${name}`);
            }
        }

        if (
            !path.posix.isAbsolute(this.remotePath) ||
            this.remotePath.includes("\0")
        ) {
            throw new TypeError("remotePath must be an absolute POSIX path");
        }

        if (
            this.remotePath.split("/").some(
                part => part === "." || part === ".."
            )
        ) {
            throw new TypeError("Unsafe remotePath");
        }

        if (this.hostVerifier !== null &&
            typeof this.hostVerifier !== "function") {
            throw new TypeError("hostVerifier must be a function");
        }

        if (
            !this.password &&
            !this.privateKey &&
            !this.agent
        ) {
            throw new SSHProviderError(
                "SSH authentication credentials are required",
                "SSH_CREDENTIALS_REQUIRED"
            );
        }
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new SSHProviderError(
                "SSH provider has been destroyed",
                "PROVIDER_DESTROYED"
            );
        }
    }

    _segment(value, name = "name") {
        if (typeof value !== "string") {
            throw new SSHProviderError(
                `Invalid ${name}`,
                "INVALID_PATH"
            );
        }

        const result = value.trim();

        if (
            !result ||
            result.length > 128 ||
            result === "." ||
            result === ".." ||
            !/^[a-zA-Z0-9._-]+$/.test(result)
        ) {
            throw new SSHProviderError(
                `Unsafe ${name}`,
                "INVALID_PATH"
            );
        }

        return result;
    }

    _remotePath(...segments) {
        const resolved = path.posix.resolve(this.remotePath, ...segments);

        if (
            resolved === this.remotePath ||
            !resolved.startsWith(this.remotePath + "/")
        ) {
            throw new SSHProviderError(
                "Remote path escapes deployment root",
                "REMOTE_PATH_ESCAPE"
            );
        }

        return resolved;
    }

    _quote(value) {
        const text = String(value);

        if (text.includes("\0")) {
            throw new SSHProviderError(
                "Null byte in command argument",
                "INVALID_COMMAND_ARGUMENT"
            );
        }

        return "'" + text.replace(/'/g, "'\\''") + "'";
    }

    _validateSourcePath(value) {
        if (typeof value !== "string" || !value.trim()) {
            throw new SSHProviderError(
                "sourcePath is required",
                "SOURCE_REQUIRED"
            );
        }

        return path.resolve(value);
    }

    async _withLock(key, callback) {
        this._assertAvailable();

        if (this.locks.has(key)) {
            throw new SSHProviderError(
                "Resource is already being modified",
                "RESOURCE_LOCKED"
            );
        }

        const token = Symbol(key);
        this.locks.set(key, token);

        try {
            return await callback();
        } finally {
            if (this.locks.get(key) === token) {
                this.locks.delete(key);
            }
        }
    }

    /* =====================================================
       CONNECTION
    ===================================================== */

    async connect() {
        this._assertAvailable();

        return new Promise((resolve, reject) => {
            const ssh = new Client();
            let settled = false;

            const timer = setTimeout(() => {
                finish(
                    new SSHProviderError(
                        "SSH connection timed out",
                        "SSH_CONNECT_TIMEOUT"
                    )
                );
            }, this.readyTimeout);

            const cleanup = () => {
                clearTimeout(timer);
                ssh.removeListener("ready", onReady);
                ssh.removeListener("error", onError);
            };

            const finish = (error, value) => {
                if (settled) return;
                settled = true;
                cleanup();

                if (error) {
                    try { ssh.end(); } catch (_) {}
                    reject(error);
                } else {
                    this.statisticsData.connections++;
                    resolve(value);
                }
            };

            const onReady = () => finish(null, ssh);
            const onError = error => finish(
                new SSHProviderError(
                    "SSH connection failed",
                    "SSH_CONNECTION_FAILED",
                    { cause: error }
                )
            );

            ssh.once("ready", onReady);
            ssh.once("error", onError);

            const config = {
                host: this.host,
                port: this.port,
                username: this.username,
                readyTimeout: this.readyTimeout,
                keepaliveInterval: 10000,
                keepaliveCountMax: 3
            };

            if (this.password) config.password = this.password;
            if (this.privateKey) config.privateKey = this.privateKey;
            if (this.passphrase) config.passphrase = this.passphrase;
            if (this.agent) config.agent = this.agent;

            if (this.hostVerifier) {
                config.hostVerifier = this.hostVerifier;
            }

            try {
                ssh.connect(config);
            } catch (error) {
                finish(
                    new SSHProviderError(
                        "Could not initialize SSH connection",
                        "SSH_CONNECTION_FAILED",
                        { cause: error }
                    )
                );
            }
        });
    }

    /* =====================================================
       COMMAND EXECUTION
    ===================================================== */

    async _commandWithSSH(ssh, command, options = {}) {
        return new Promise((resolve, reject) => {
            let settled = false;
            let output = "";
            let errorOutput = "";
            let outputBytes = 0;
            let streamRef = null;

            const timeout = options.timeout ?? this.commandTimeout;

            const timer = setTimeout(() => {
                finish(
                    new SSHProviderError(
                        "Remote command timed out",
                        "SSH_COMMAND_TIMEOUT",
                        { details: { command: options.label || "remote-command" } }
                    )
                );
            }, timeout);

            const finish = (error, result) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);

                if (error) {
                    try { streamRef?.close(); } catch (_) {}
                    reject(error);
                } else {
                    resolve(result);
                }
            };

            ssh.exec(command, (error, stream) => {
                if (error) {
                    finish(
                        new SSHProviderError(
                            "Remote command could not start",
                            "SSH_EXEC_FAILED",
                            { cause: error }
                        )
                    );
                    return;
                }

                streamRef = stream;

                stream.on("data", chunk => {
                    outputBytes += chunk.length;

                    if (outputBytes > this.maxOutputBytes) {
                        finish(
                            new SSHProviderError(
                                "Remote command output exceeded limit",
                                "SSH_OUTPUT_LIMIT"
                            )
                        );
                        return;
                    }

                    output += chunk.toString("utf8");
                });

                stream.stderr.on("data", chunk => {
                    outputBytes += chunk.length;

                    if (outputBytes > this.maxOutputBytes) {
                        finish(
                            new SSHProviderError(
                                "Remote command output exceeded limit",
                                "SSH_OUTPUT_LIMIT"
                            )
                        );
                        return;
                    }

                    errorOutput += chunk.toString("utf8");
                });

                stream.on("error", err => {
                    finish(
                        new SSHProviderError(
                            "Remote command stream failed",
                            "SSH_STREAM_ERROR",
                            { cause: err }
                        )
                    );
                });

                stream.on("close", code => {
                    finish(null, {
                        code,
                        output,
                        stderr: errorOutput,
                        success: code === 0
                    });
                });
            });
        });
    }

    async command(command, options = {}) {
        this._assertAvailable();

        if (typeof command !== "string" || !command.trim()) {
            throw new TypeError("Command must be a non-empty string");
        }

        const ssh = await this.connect();

        try {
            const result = await this._commandWithSSH(
                ssh,
                command,
                options
            );

            if (options.requireSuccess !== false && !result.success) {
                throw new SSHProviderError(
                    "Remote command returned a non-zero exit code",
                    "SSH_COMMAND_FAILED",
                    {
                        details: {
                            exitCode: result.code,
                            stderr: result.stderr,
                            output: result.output
                        }
                    }
                );
            }

            return result;
        } finally {
            try { ssh.end(); } catch (_) {}
        }
    }

    /* =====================================================
       SFTP
    ===================================================== */

    async _getSftp(ssh) {
        return new Promise((resolve, reject) => {
            ssh.sftp((error, sftp) => {
                if (error) {
                    reject(
                        new SSHProviderError(
                            "Could not initialize SFTP",
                            "SFTP_INIT_FAILED",
                            { cause: error }
                        )
                    );
                    return;
                }

                resolve(sftp);
            });
        });
    }

    async _sftpCall(sftp, method, ...args) {
        return new Promise((resolve, reject) => {
            sftp[method](...args, (error, result) => {
                if (error) reject(error);
                else resolve(result);
            });
        });
    }

    async _mkdirRemote(sftp, remote) {
        const parts = remote.split("/").filter(Boolean);
        let current = "";

        for (const part of parts) {
            current += "/" + part;

            try {
                await this._sftpCall(sftp, "mkdir", current, { mode: 0o755 });
            } catch (error) {
                if (error.code !== 4 && error.code !== 11 &&
                    !/exist/i.test(error.message || "")) {
                    const stat = await this._sftpCall(
                        sftp,
                        "stat",
                        current
                    ).catch(() => null);

                    if (!stat || !(stat.isDirectory?.())) {
                        throw error;
                    }
                }
            }
        }
    }

    async _uploadFile(sftp, local, remote) {
        const stat = await fsp.lstat(local);

        if (stat.isSymbolicLink() || !stat.isFile()) {
            throw new SSHProviderError(
                "Only regular files may be uploaded",
                "UNSAFE_SOURCE_ENTRY"
            );
        }

        await this._mkdirRemote(
            sftp,
            path.posix.dirname(remote)
        );

        await new Promise((resolve, reject) => {
            const input = fs.createReadStream(local);
            const output = sftp.createWriteStream(remote, {
                flags: "w",
                mode: stat.mode & 0o777
            });

            let settled = false;

            const finish = error => {
                if (settled) return;
                settled = true;

                if (error) {
                    input.destroy();
                    output.destroy();
                    reject(error);
                } else {
                    resolve();
                }
            };

            input.on("error", finish);
            output.on("error", finish);
            output.on("close", () => finish());
            input.pipe(output);
        });
    }

    async _uploadDirectory(sftp, source, destination) {
        let count = 0;
        let bytes = 0;

        const visit = async (local, remote) => {
            await this._mkdirRemote(sftp, remote);

            const entries = await fsp.readdir(local, {
                withFileTypes: true
            });

            for (const entry of entries) {
                count++;

                if (count > this.maxSourceFiles) {
                    throw new SSHProviderError(
                        "Source file count exceeds limit",
                        "SOURCE_FILE_LIMIT"
                    );
                }

                const localPath = path.join(local, entry.name);
                const remotePath = path.posix.join(remote, entry.name);
                const stat = await fsp.lstat(localPath);

                if (stat.isSymbolicLink()) {
                    throw new SSHProviderError(
                        "Symbolic links are not allowed",
                        "SOURCE_SYMLINK"
                    );
                }

                if (stat.isDirectory()) {
                    await visit(localPath, remotePath);
                    continue;
                }

                if (!stat.isFile()) {
                    throw new SSHProviderError(
                        "Unsupported source entry",
                        "UNSUPPORTED_SOURCE_ENTRY"
                    );
                }

                bytes += stat.size;

                if (bytes > this.maxSourceBytes) {
                    throw new SSHProviderError(
                        "Source exceeds maximum upload size",
                        "SOURCE_SIZE_LIMIT"
                    );
                }

                await this._uploadFile(
                    sftp,
                    localPath,
                    remotePath
                );
            }
        };

        await visit(source, destination);

        return { fileCount: count, totalBytes: bytes };
    }

    /* =====================================================
       DEPLOY
    ===================================================== */

    async deploy(request = {}, target = {}) {
        this._assertAvailable();

        if (!request || typeof request !== "object" || Array.isArray(request)) {
            throw new SSHProviderError(
                "Invalid deployment request",
                "INVALID_REQUEST"
            );
        }

        const name = this._segment(
            target.name || request.name || "deployment",
            "target name"
        );

        const source = this._validateSourcePath(
            request.sourcePath ||
            request.artifactPath ||
            request.packagePath
        );

        const sourceStat = await fsp.stat(source);

        if (!sourceStat.isDirectory()) {
            throw new SSHProviderError(
                "Deployment source must be a directory",
                "INVALID_SOURCE"
            );
        }

        const id = crypto.randomUUID();
        const targetPath = this._remotePath(name);
        const finalPath = this._remotePath(name, id);
        const stagingPath = this._remotePath(name, `.staging-${id}`);

        return this._withLock(`target:${name}`, async () => {
            const ssh = await this.connect();
            let published = false;

            try {
                const sftp = await this._getSftp(ssh);

                await this._mkdirRemote(
                    sftp,
                    targetPath
                );

                await this._uploadDirectory(
                    sftp,
                    source,
                    stagingPath
                );

                const move = await this._commandWithSSH(
                    ssh,
                    `mv -- ${this._quote(stagingPath)} ${this._quote(finalPath)}`
                );

                if (!move.success) {
                    throw new SSHProviderError(
                        "Could not publish staged deployment",
                        "DEPLOYMENT_PUBLISH_FAILED",
                        { details: move }
                    );
                }

                published = true;

                const deployment = {
                    id,
                    provider: "ssh",
                    host: this.host,
                    target: name,
                    path: finalPath,
                    status: "DEPLOYED",
                    createdAt: Date.now()
                };

                this.running.set(id, deployment);
                this.statisticsData.deployments++;

                return {
                    success: true,
                    deployment: { ...deployment }
                };
            } catch (error) {
                this.statisticsData.failures++;

                if (!published) {
                    await this._commandWithSSH(
                        ssh,
                        `rm -rf -- ${this._quote(stagingPath)}`
                    ).catch(() => {});
                }

                throw error instanceof SSHProviderError
                    ? error
                    : new SSHProviderError(
                        "SSH deployment failed",
                        "DEPLOYMENT_FAILED",
                        { cause: error }
                    );
            } finally {
                try { ssh.end(); } catch (_) {}
            }
        });
    }

    /* =====================================================
       VERIFY
    ===================================================== */

    async verify(id) {
        this._assertAvailable();

        const key = this._segment(id, "deployment id");
        const deployment = this.running.get(key);

        this.statisticsData.verifications++;

        if (!deployment) {
            return {
                success: false,
                verified: false,
                reason: "NOT_FOUND"
            };
        }

        const result = await this.command(
            `test -d ${this._quote(deployment.path)} && test -r ${this._quote(deployment.path)}`
        );

        return {
            success: result.success,
            verified: result.success,
            id: key,
            path: deployment.path
        };
    }

    /* =====================================================
       REMOVE
    ===================================================== */

    async remove(resource) {
        this._assertAvailable();

        const id = this._segment(
            typeof resource === "string" ? resource : resource?.id,
            "deployment id"
        );

        return this._withLock(`deployment:${id}`, async () => {
            const deployment = this.running.get(id);

            if (!deployment) {
                return {
                    success: false,
                    reason: "NOT_FOUND"
                };
            }

            const expected = this._remotePath(
                deployment.target,
                id
            );

            if (deployment.path !== expected) {
                throw new SSHProviderError(
                    "Deployment path does not match its registered identity",
                    "REMOTE_PATH_MISMATCH"
                );
            }

            await this.command(
                `rm -rf -- ${this._quote(expected)}`
            );

            this.running.delete(id);
            this.statisticsData.removals++;

            return {
                success: true,
                removed: id
            };
        });
    }

    /* =====================================================
       CONTRACT OPERATIONS
    ===================================================== */

    async deployContract() {
        throw new SSHProviderError(
            "SSH provider does not implement blockchain contract deployment",
            "UNSUPPORTED_OPERATION"
        );
    }

    async verifyContract() {
        throw new SSHProviderError(
            "SSH provider cannot cryptographically verify contracts",
            "UNSUPPORTED_OPERATION"
        );
    }

    /* =====================================================
       MIGRATION
    ===================================================== */

    async migrate(request = {}) {
        this._assertAvailable();

        if (
            typeof request.command !== "string" ||
            !request.command.trim()
        ) {
            throw new SSHProviderError(
                "An explicitly configured migration command is required",
                "MIGRATION_COMMAND_REQUIRED"
            );
        }

        if (request.allowShell !== true) {
            throw new SSHProviderError(
                "Arbitrary remote shell execution is disabled",
                "SHELL_EXECUTION_DISABLED"
            );
        }

        const result = await this.command(
            request.command,
            { timeout: request.timeout ?? this.commandTimeout }
        );

        this.statisticsData.migrations++;

        return {
            success: true,
            output: result.output,
            exitCode: result.code
        };
    }

    /* =====================================================
       BACKUP
    ===================================================== */

    async backup(options = {}) {
        this._assertAvailable();

        const deploymentId = this._segment(
            options.deploymentId,
            "deploymentId"
        );

        const deployment = this.running.get(deploymentId);

        if (!deployment) {
            throw new SSHProviderError(
                "Deployment not found",
                "DEPLOYMENT_NOT_FOUND"
            );
        }

        const backupId = crypto.randomUUID();
        const backupRoot = this._remotePath("backups");
        const archive = this._remotePath(
            "backups",
            `${backupId}.tar.gz`
        );

        await this.command(
            `mkdir -p -- ${this._quote(backupRoot)} && tar -czf ${this._quote(archive)} -C ${this._quote(path.posix.dirname(deployment.path))} ${this._quote(path.posix.basename(deployment.path))}`
        );

        const stat = await this.command(
            `test -s ${this._quote(archive)} && stat -c %s ${this._quote(archive)}`
        );

        const size = Number(stat.output.trim());

        if (!Number.isSafeInteger(size) || size < 1) {
            throw new SSHProviderError(
                "Backup archive validation failed",
                "BACKUP_INVALID"
            );
        }

        const record = {
            id: backupId,
            deploymentId,
            file: archive,
            size,
            createdAt: Date.now()
        };

        this.backups.set(backupId, record);
        this.statisticsData.backups++;

        return {
            success: true,
            backup: { ...record }
        };
    }

    /* =====================================================
       RESTORE
    ===================================================== */

    async restore(backupId, options = {}) {
        this._assertAvailable();

        const id = this._segment(backupId, "backupId");
        const backup = this.backups.get(id);

        if (!backup) {
            throw new SSHProviderError(
                "Backup not found in current provider registry",
                "BACKUP_NOT_FOUND"
            );
        }

        const deploymentId = this._segment(
            options.deploymentId || backup.deploymentId,
            "deploymentId"
        );

        const deployment = this.running.get(deploymentId);

        if (!deployment) {
            throw new SSHProviderError(
                "Deployment not found",
                "DEPLOYMENT_NOT_FOUND"
            );
        }

        return this._withLock(`deployment:${deploymentId}`, async () => {
            const staging = this._remotePath(
                deployment.target,
                `.restore-${crypto.randomUUID()}`
            );

            const parent = path.posix.dirname(deployment.path);
            const previous = this._remotePath(
                deployment.target,
                `.previous-${crypto.randomUUID()}`
            );

            await this.command(
                `mkdir -p -- ${this._quote(staging)} && tar -xzf ${this._quote(backup.file)} -C ${this._quote(staging)}`
            );

            const sourceName = path.posix.basename(deployment.path);
            const restoredPath = path.posix.join(staging, sourceName);

            try {
                await this.command(
                    `test -d ${this._quote(restoredPath)}`
                );

                await this.command(
                    `mv -- ${this._quote(deployment.path)} ${this._quote(previous)}`
                );

                try {
                    await this.command(
                        `mv -- ${this._quote(restoredPath)} ${this._quote(deployment.path)}`
                    );
                } catch (error) {
                    await this.command(
                        `mv -- ${this._quote(previous)} ${this._quote(deployment.path)}`
                    ).catch(() => {});
                    throw error;
                }

                await this.command(
                    `rm -rf -- ${this._quote(previous)} ${this._quote(staging)}`
                );

                this.statisticsData.restores++;

                return {
                    success: true,
                    backupId: id,
                    deploymentId
                };
            } catch (error) {
                await this.command(
                    `rm -rf -- ${this._quote(staging)}`
                ).catch(() => {});

                throw error;
            }
        });
    }

    /* =====================================================
       ROLLBACK
    ===================================================== */

    async rollback(id, options = {}) {
        this._assertAvailable();

        const deploymentId = this._segment(id, "deployment id");

        if (options.backupId) {
            const result = await this.restore(
                options.backupId,
                { deploymentId }
            );

            this.statisticsData.rollbacks++;

            return result;
        }

        const result = await this.remove(deploymentId);

        if (result.success) {
            this.statisticsData.rollbacks++;
        }

        return result;
    }

    /* =====================================================
       HEALTH
    ===================================================== */

    async health() {
        this._assertAvailable();

        const started = Date.now();

        try {
            const result = await this.command("printf ok");

            return {
                online: result.success && result.output.trim() === "ok",
                healthy: result.success && result.output.trim() === "ok",
                provider: "ssh",
                host: this.host,
                latency: Date.now() - started,
                deployments: this.running.size
            };
        } catch (error) {
            return {
                online: false,
                healthy: false,
                provider: "ssh",
                host: this.host,
                error: error.code || error.message
            };
        }
    }

    /* =====================================================
       REGISTRY
    ===================================================== */

    exists(id) {
        this._assertAvailable();
        return this.running.has(this._segment(id, "deployment id"));
    }

    get(id) {
        this._assertAvailable();

        const item = this.running.get(
            this._segment(id, "deployment id")
        );

        return item ? { ...item } : null;
    }

    list() {
        this._assertAvailable();

        return Array.from(this.running.values())
            .map(item => ({ ...item }));
    }

    getBackup(id) {
        this._assertAvailable();

        const item = this.backups.get(
            this._segment(id, "backup id")
        );

        return item ? { ...item } : null;
    }

    listBackups() {
        this._assertAvailable();

        return Array.from(this.backups.values())
            .map(item => ({ ...item }));
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics() {
        return {
            running: this.running.size,
            backupsStored: this.backups.size,
            ...this.statisticsData
        };
    }

    healthStatus() {
        return {
            online: !this.destroyed,
            provider: "ssh",
            version: VERSION,
            host: this.host,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /* =====================================================
       DESTROY
    ===================================================== */

    async destroy() {
        if (this.destroyed) return true;

        if (this.locks.size > 0) {
            throw new SSHProviderError(
                "Cannot destroy provider while operations are active",
                "OPERATIONS_ACTIVE"
            );
        }

        this.destroyed = true;
        this.running.clear();
        this.backups.clear();

        return true;
    }
}

module.exports = SSHProvider;
module.exports.SSHProvider = SSHProvider;
module.exports.SSHProviderError = SSHProviderError;
module.exports.VERSION = VERSION;
