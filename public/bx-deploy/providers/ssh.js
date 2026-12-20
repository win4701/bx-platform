
'use strict';

/*
====================================================
BXS NETWORK
SSH DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Features:
- SSH connection management
- SSH host fingerprint verification
- SFTP deployment
- Remote directory validation
- Deployment verification
- Safe remote removal
- Connection and operation timeouts
- Fail-closed blockchain operations

Requirements:
npm install ssh2

Production:
- Configure hostFingerprint or hostVerifier.
- Use SSH keys instead of passwords where possible.
- Restrict the SSH account to the deployment directory.
====================================================
*/

const crypto = require('crypto');
const path = require('path');
const posix = path.posix;
const fs = require('fs/promises');
const { Client } = require('ssh2');

class SSHProvider {

    constructor(options = {}) {

        this.host = options.host || '127.0.0.1';
        this.port = options.port || 22;
        this.username = options.username || 'root';

        this.password = options.password || undefined;
        this.privateKey = options.privateKey || undefined;
        this.passphrase = options.passphrase || undefined;

        this.remotePath = posix.normalize(
            options.remotePath || '/opt/bxs'
        );

        this.hostFingerprint =
            options.hostFingerprint || null;

        this.hostVerifier =
            typeof options.hostVerifier === 'function'
                ? options.hostVerifier
                : null;

        this.connectionTimeout =
            options.connectionTimeout || 15000;

        this.commandTimeout =
            options.commandTimeout || 60000;

        this.transferTimeout =
            options.transferTimeout || 120000;

        this.maxFiles = options.maxFiles || 10000;

        this.maxTotalBytes =
            options.maxTotalBytes ||
            5 * 1024 * 1024 * 1024;

        this.running = new Map();
        this.locks = new Map();

        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            removals: 0,
            connections: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            failures: 0
        };

        this._validateConfiguration();
    }

    // ================================================
    // CONFIGURATION
    // ================================================

    _validateConfiguration() {

        if (
            typeof this.host !== 'string' ||
            !this.host.trim()
        ) {
            throw new Error('INVALID_SSH_HOST');
        }

        if (
            !Number.isInteger(this.port) ||
            this.port < 1 ||
            this.port > 65535
        ) {
            throw new Error('INVALID_SSH_PORT');
        }

        if (
            typeof this.username !== 'string' ||
            !this.username.trim()
        ) {
            throw new Error('INVALID_SSH_USERNAME');
        }

        if (
            !this.remotePath.startsWith('/') ||
            this.remotePath === '/' ||
            this.remotePath.includes('\0') ||
            this.remotePath.split('/').includes('..')
        ) {
            throw new Error('INVALID_REMOTE_PATH');
        }

        if (
            !this.password &&
            !this.privateKey
        ) {
            throw new Error(
                'SSH_PASSWORD_OR_PRIVATE_KEY_REQUIRED'
            );
        }
    }

    _assertActive() {

        if (this.destroyed) {
            throw new Error('SSH_PROVIDER_DESTROYED');
        }
    }

    _assertHostVerification() {

        if (
            !this.hostFingerprint &&
            !this.hostVerifier
        ) {
            throw new Error(
                'SSH_HOST_VERIFICATION_REQUIRED'
            );
        }
    }

    _safeName(value, label = 'name') {

        if (
            typeof value !== 'string' ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(value) ||
            value === '.' ||
            value === '..'
        ) {
            throw new Error(`INVALID_${label.toUpperCase()}`);
        }

        return value;
    }

    _remotePath(name) {

        const safeName = this._safeName(name);

        const result = posix.resolve(
            this.remotePath,
            safeName
        );

        if (
            result === this.remotePath ||
            !result.startsWith(`${this.remotePath}/`)
        ) {
            throw new Error('REMOTE_PATH_ESCAPE');
        }

        return result;
    }

    _quote(value) {

        if (typeof value !== 'string' || value.includes('\0')) {
            throw new Error('INVALID_SHELL_ARGUMENT');
        }

        return "'" + value.replace(/'/g, "'\\''") + "'";
    }

    // ================================================
    // LOCK
    // ================================================

    async _withLock(key, operation) {

        const previous =
            this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {
            this._assertActive();
            return await operation();
        } finally {

            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }
        }
    }

    // ================================================
    // CONNECTION
    // ================================================

    connect() {

        this._assertActive();
        this._assertHostVerification();

        return new Promise((resolve, reject) => {

            const ssh = new Client();

            let settled = false;

            const timer = setTimeout(() => {

                if (!settled) {
                    settled = true;
                    ssh.end();
                    reject(new Error('SSH_CONNECTION_TIMEOUT'));
                }

            }, this.connectionTimeout);

            const fail = error => {

                if (settled) return;

                settled = true;
                clearTimeout(timer);
                ssh.end();
                reject(error);
            };

            ssh.on('ready', () => {

                if (settled) return;

                settled = true;
                clearTimeout(timer);

                this.statisticsData.connections++;

                resolve(ssh);
            });

            ssh.on('error', fail);

            const config = {
                host: this.host,
                port: this.port,
                username: this.username,
                readyTimeout: this.connectionTimeout,
                keepaliveInterval: 10000,
                keepaliveCountMax: 3
            };

            if (this.password) {
                config.password = this.password;
            }

            if (this.privateKey) {
                config.privateKey = this.privateKey;
            }

            if (this.passphrase) {
                config.passphrase = this.passphrase;
            }

            config.hostVerifier = key => {

                try {

                    if (this.hostVerifier) {
                        return this.hostVerifier(key) === true;
                    }

                    const actual = crypto
                        .createHash('sha256')
                        .update(key)
                        .digest('base64');

                    const expected = String(
                        this.hostFingerprint
                    ).replace(/^SHA256:/, '').replace(/=$/, '');

                    return actual.replace(/=$/, '') === expected;

                } catch {
                    return false;
                }
            };

            try {
                ssh.connect(config);
            } catch (error) {
                fail(error);
            }
        });
    }

    // ================================================
    // SSH COMMAND
    // ================================================

    async command(command, options = {}) {

        this._assertActive();

        if (
            typeof command !== 'string' ||
            !command.trim() ||
            command.includes('\0')
        ) {
            throw new Error('INVALID_SSH_COMMAND');
        }

        const ssh = await this.connect();

        const timeout =
            options.timeout || this.commandTimeout;

        try {

            return await new Promise((resolve, reject) => {

                let stdout = '';
                let stderr = '';
                let finished = false;

                const timer = setTimeout(() => {

                    if (finished) return;

                    finished = true;

                    ssh.end();

                    reject(new Error('SSH_COMMAND_TIMEOUT'));

                }, timeout);

                const finish = (error, result) => {

                    if (finished) return;

                    finished = true;
                    clearTimeout(timer);
                    ssh.end();

                    if (error) {
                        reject(error);
                    } else {
                        resolve(result);
                    }
                };

                ssh.exec(command, (error, stream) => {

                    if (error) {
                        return finish(error);
                    }

                    stream.on('data', data => {
                        stdout += data.toString();
                    });

                    stream.stderr.on('data', data => {
                        stderr += data.toString();
                    });

                    stream.on('error', finish);

                    stream.on('close', (code, signal) => {

                        if (code !== 0) {

                            return finish(
                                new Error(
                                    `SSH_COMMAND_FAILED (${code}): ${stderr}`
                                )
                            );
                        }

                        finish(null, {
                            code,
                            signal,
                            stdout,
                            stderr
                        });
                    });
                });
            });

        } catch (error) {

            this.statisticsData.failures++;

            throw error;
        }
    }

    // ================================================
    // SFTP
    // ================================================

    async withSftp(operation) {

        this._assertActive();

        const ssh = await this.connect();

        try {

            const sftp = await new Promise((resolve, reject) => {

                ssh.sftp((error, client) => {

                    if (error) {
                        reject(error);
                    } else {
                        resolve(client);
                    }
                });
            });

            return await operation(sftp);

        } finally {
            ssh.end();
        }
    }

    _sftpMkdir(sftp, directory) {

        return new Promise((resolve, reject) => {

            sftp.mkdir(directory, { mode: 0o750 }, error => {

                if (!error || error.code === 4) {
                    resolve();
                } else {
                    reject(error);
                }
            });
        });
    }

    _sftpStat(sftp, remote) {

        return new Promise((resolve, reject) => {

            sftp.lstat(remote, (error, stats) => {

                if (error) {
                    reject(error);
                } else {
                    resolve(stats);
                }
            });
        });
    }

    _sftpUpload(sftp, local, remote) {

        return new Promise((resolve, reject) => {

            sftp.fastPut(
                local,
                remote,
                {
                    concurrency: 4,
                    chunkSize: 32768
                },
                error => {
                    if (error) reject(error);
                    else resolve();
                }
            );
        });
    }

    _sftpDownload(sftp, remote, local) {

        return new Promise((resolve, reject) => {

            sftp.fastGet(
                remote,
                local,
                error => {
                    if (error) reject(error);
                    else resolve();
                }
            );
        });
    }

    async _ensureRemoteDirectory(directory) {

        const parts = directory.split('/').filter(Boolean);
        let current = '';

        await this.withSftp(async sftp => {

            for (const part of parts) {

                current += `/${part}`;

                try {

                    const stat = await this._sftpStat(
                        sftp,
                        current
                    );

                    if (
                        stat.isSymbolicLink() ||
                        !stat.isDirectory()
                    ) {
                        throw new Error(
                            'UNSAFE_REMOTE_DIRECTORY'
                        );
                    }

                } catch (error) {

                    if (error.code !== 2) {
                        throw error;
                    }

                    await this._sftpMkdir(
                        sftp,
                        current
                    );
                }
            }
        });
    }

    // ================================================
    // LOCAL SOURCE VALIDATION
    // ================================================

    async _scanSource(source) {

        const root = await fs.realpath(source);

        const rootStat = await fs.lstat(root);

        if (
            !rootStat.isDirectory() ||
            rootStat.isSymbolicLink()
        ) {
            throw new Error('SOURCE_MUST_BE_DIRECTORY');
        }

        const files = [];
        const queue = [root];

        let totalBytes = 0;

        while (queue.length) {

            const current = queue.pop();

            const entries = await fs.readdir(current, {
                withFileTypes: true
            });

            for (const entry of entries) {

                const full = path.join(current, entry.name);
                const stat = await fs.lstat(full);

                if (stat.isSymbolicLink()) {
                    throw new Error('SOURCE_SYMLINK_NOT_ALLOWED');
                }

                if (stat.isDirectory()) {
                    queue.push(full);
                    continue;
                }

                if (!stat.isFile()) {
                    throw new Error('UNSUPPORTED_SOURCE_ENTRY');
                }

                if (files.length >= this.maxFiles) {
                    throw new Error('MAX_FILES_EXCEEDED');
                }

                totalBytes += stat.size;

                if (totalBytes > this.maxTotalBytes) {
                    throw new Error('MAX_TOTAL_BYTES_EXCEEDED');
                }

                files.push({
                    local: full,
                    relative: path.relative(root, full),
                    size: stat.size
                });
            }
        }

        return {
            root,
            files,
            totalBytes
        };
    }

    // ================================================
    // DEPLOY
    // ================================================

    async deploy(request = {}, target = {}) {

        this._assertActive();

        if (
            !request ||
            typeof request.sourcePath !== 'string'
        ) {
            throw new Error('SOURCE_PATH_REQUIRED');
        }

        const name = this._safeName(
            target.name || request.name || 'deployment'
        );

        const remote = this._remotePath(name);

        return this._withLock(remote, async () => {

            const source = await this._scanSource(
                request.sourcePath
            );

            const staging = this._remotePath(
                `.staging-${crypto.randomUUID()}`
            );

            await this._ensureRemoteDirectory(this.remotePath);

            // لا نستبدل نشرًا موجودًا بصمت.
            const existing = await this.command(
                `if test -e ${this._quote(remote)}; then printf EXISTS; else printf MISSING; fi`
            );

            if (existing.stdout.trim() !== 'MISSING') {
                throw new Error('REMOTE_DEPLOYMENT_ALREADY_EXISTS');
            }

            await this._ensureRemoteDirectory(staging);

            try {

                await this.withSftp(async sftp => {

                    for (const file of source.files) {

                        const relative = file.relative
                            .split(path.sep)
                            .join('/');

                        const remoteFile = posix.join(
                            staging,
                            relative
                        );

                        const remoteDir = posix.dirname(
                            remoteFile
                        );

                        // Create parent directories.
                        const parts = remoteDir
                            .split('/')
                            .filter(Boolean);

                        let current = '';

                        for (const part of parts) {

                            current += `/${part}`;

                            try {

                                const stat = await this._sftpStat(
                                    sftp,
                                    current
                                );

                                if (
                                    stat.isSymbolicLink() ||
                                    !stat.isDirectory()
                                ) {
                                    throw new Error(
                                        'UNSAFE_REMOTE_DIRECTORY'
                                    );
                                }

                            } catch (error) {

                                if (error.code !== 2) {
                                    throw error;
                                }

                                await this._sftpMkdir(
                                    sftp,
                                    current
                                );
                            }
                        }

                        await this._sftpUpload(
                            sftp,
                            file.local,
                            remoteFile
                        );

                        const uploaded = await this._sftpStat(
                            sftp,
                            remoteFile
                        );

                        if (
                            !uploaded.isFile() ||
                            uploaded.size !== file.size
                        ) {
                            throw new Error(
                                `UPLOAD_VERIFICATION_FAILED: ${relative}`
                            );
                        }
                    }
                });

                // Rename staging directory atomically on same filesystem.
                await this.command(
                    `mv -- ${this._quote(staging)} ${this._quote(remote)}`
                );

                const deployment = {
                    id: crypto.randomUUID(),
                    provider: 'ssh',
                    host: this.host,
                    target: name,
                    path: remote,
                    status: 'DEPLOYED',
                    createdAt: Date.now(),
                    files: source.files.length,
                    size: source.totalBytes
                };

                this.running.set(
                    deployment.id,
                    deployment
                );

                this.statisticsData.deployments++;

                return {
                    success: true,
                    deployment
                };

            } catch (error) {

                await this.command(
                    `rm -rf -- ${this._quote(staging)}`
                ).catch(() => {});

                this.statisticsData.failures++;

                throw error;
            }
        });
    }

    // ================================================
    // REMOVE
    // ================================================

    async remove(resource = {}) {

        this._assertActive();

        const deployment = this.running.get(resource.id);

        if (!deployment) {
            throw new Error('DEPLOYMENT_NOT_FOUND');
        }

        const remote = deployment.path;

        if (
            typeof remote !== 'string' ||
            !remote.startsWith(`${this.remotePath}/`)
        ) {
            throw new Error('INVALID_DEPLOYMENT_PATH');
        }

        return this._withLock(remote, async () => {

            const check = await this.command(
                `if test -L ${this._quote(remote)}; then printf SYMLINK; elif test -d ${this._quote(remote)}; then printf DIRECTORY; else printf MISSING; fi`
            );

            const state = check.stdout.trim();

            if (state === 'MISSING') {
                throw new Error('REMOTE_DEPLOYMENT_MISSING');
            }

            if (state !== 'DIRECTORY') {
                throw new Error('UNSAFE_REMOTE_DEPLOYMENT');
            }

            await this.command(
                `rm -rf -- ${this._quote(remote)}`
            );

            this.running.delete(resource.id);
            this.statisticsData.removals++;

            return {
                success: true,
                removed: resource.id
            };
        });
    }

    // ================================================
    // VERIFY
    // ================================================

    async verify(resource = {}) {

        this._assertActive();

        const deployment = this.running.get(resource.id);

        if (!deployment) {
            return {
                success: false,
                verified: false,
                reason: 'DEPLOYMENT_NOT_FOUND'
            };
        }

        try {

            const result = await this.command(
                `if test -L ${this._quote(deployment.path)}; then printf SYMLINK; elif test -d ${this._quote(deployment.path)}; then printf DIRECTORY; else printf MISSING; fi`
            );

            const state = result.stdout.trim();

            if (state !== 'DIRECTORY') {
                return {
                    success: false,
                    verified: false,
                    reason: 'REMOTE_DIRECTORY_INVALID'
                };
            }

            const count = await this.command(
                `find ${this._quote(deployment.path)} -type f | wc -l`
            );

            const files = Number(count.stdout.trim());

            const verified =
                Number.isSafeInteger(files) &&
                files === deployment.files;

            this.statisticsData.verifications++;

            return {
                success: verified,
                verified,
                deploymentId: deployment.id,
                expectedFiles: deployment.files,
                actualFiles: files
            };

        } catch (error) {

            return {
                success: false,
                verified: false,
                reason: error.message
            };
        }
    }

    // ================================================
    // BACKUP
    // ================================================

    async backup(options = {}) {

        this._assertActive();

        const deployment = this.running.get(
            options.deploymentId
        );

        if (!deployment) {
            throw new Error('DEPLOYMENT_NOT_FOUND');
        }

        const backupName = this._safeName(
            options.name || `backup-${Date.now()}`
        );

        const remoteBackup = this._remotePath(
            `${backupName}.tar.gz`
        );

        const temporary = `${remoteBackup}.tmp-${crypto.randomUUID()}`;

        return this._withLock(remoteBackup, async () => {

            await this.command(
                `tar -czf ${this._quote(temporary)} -C ${this._quote(this.remotePath)} ${this._quote(posix.basename(deployment.path))}`
            );

            await this.command(
                `mv -- ${this._quote(temporary)} ${this._quote(remoteBackup)}`
            );

            const stat = await this.command(
                `stat -c %s ${this._quote(remoteBackup)}`
            );

            const size = Number(stat.stdout.trim());

            if (!Number.isSafeInteger(size) || size < 1) {
                throw new Error('INVALID_REMOTE_BACKUP_SIZE');
            }

            this.statisticsData.backups++;

            return {
                success: true,
                name: backupName,
                file: remoteBackup,
                size
            };
        });
    }

    // ================================================
    // RESTORE
    // ================================================

    async restore() {

        this._assertActive();

        throw new Error(
            'SSH_RESTORE_REQUIRES_A_VERIFIED_ARCHIVE_TRANSFER_AND_EXTRACTION_POLICY'
        );
    }

    // ================================================
    // BLOCKCHAIN OPERATIONS
    // ================================================

    async deployContract() {

        throw new Error(
            'SSH_PROVIDER_DOES_NOT_IMPLEMENT_BXS_CONTRACT_DEPLOYMENT'
        );
    }

    async verifyContract() {

        throw new Error(
            'SSH_PROVIDER_DOES_NOT_IMPLEMENT_ON_CHAIN_CONTRACT_VERIFICATION'
        );
    }

    async migrate() {

        throw new Error(
            'SSH_MIGRATION_HANDLER_REQUIRED'
        );
    }

    async rollback() {

        throw new Error(
            'SSH_ROLLBACK_HANDLER_REQUIRED'
        );
    }

    // ================================================
    // HEALTH
    // ================================================

    async health() {

        const started = Date.now();

        try {

            await this.command('printf BXS_SSH_OK');

            return {
                online: true,
                healthy: true,
                provider: 'ssh',
                host: this.host,
                deployments: this.running.size,
                latency: Date.now() - started
            };

        } catch (error) {

            return {
                online: false,
                healthy: false,
                provider: 'ssh',
                host: this.host,
                deployments: this.running.size,
                error: error.message
            };
        }
    }

    healthStatus() {

        return {
            online: !this.destroyed,
            provider: 'ssh',
            host: this.host,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // ================================================
    // REGISTRY
    // ================================================

    exists(id) {

        return this.running.has(id);
    }

    get(id) {

        const deployment = this.running.get(id);

        return deployment
            ? { ...deployment }
            : null;
    }

    list() {

        return Array.from(
            this.running.values(),
            item => ({ ...item })
        );
    }

    statistics() {

        return {
            running: this.running.size,
            ...this.statisticsData
        };
    }

    // ================================================
    // DESTROY
    // ================================================

    async destroy() {

        if (this.destroyed) {
            return true;
        }

        this.destroyed = true;

        await Promise.allSettled(
            Array.from(this.locks.values())
        );

        this.running.clear();

        return true;
    }
}

module.exports = SSHProvider;
