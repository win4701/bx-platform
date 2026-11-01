
'use strict';

/*
====================================================
BXS NETWORK
LOCAL DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

ملاحظات:
- يتطلب request.sourcePath مجلدًا موجودًا يحتوي ملفات النشر.
- النسخ الاحتياطي يُخزّن كمجلد فعلي، وليس ZIP.
- عمليات العقود والترحيل وRollback الخاصة بالبلوكشين
  تفشل صراحةً ما لم يتم توفير Handler حقيقي.
- لا تعتبر هذه النسخة متوافقة مع managers قبل اختبار
  عقد الدوال الفعلي بينها وبين هذا المزود.
*/

const fs = require('fs/promises');
const crypto = require('crypto');
const path = require('path');

class LocalProvider {

    constructor(options = {}) {

        this.root = path.resolve(
            options.root || process.cwd()
        );

        this.workspace = path.resolve(
            options.workspace ||
            path.join(this.root, 'workspace')
        );

        this.backupDirectory = path.resolve(
            options.backupDirectory ||
            path.join(this.workspace, '.backups')
        );

        this.maxFiles = Number.isSafeInteger(options.maxFiles)
            ? options.maxFiles
            : 10000;

        this.maxFileBytes = Number.isSafeInteger(options.maxFileBytes)
            ? options.maxFileBytes
            : 1024 * 1024 * 1024;

        this.maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes)
            ? options.maxTotalBytes
            : 5 * 1024 * 1024 * 1024;

        this.running = new Map();
        this.locks = new Map();
        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            removals: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0
        };
    }

    // ================================================
    // INTERNAL HELPERS
    // ================================================

    _assertActive() {

        if (this.destroyed) {
            throw new Error('LocalProvider has been destroyed');
        }
    }

    _inside(parent, child) {

        const relative = path.relative(
            parent,
            child
        );

        return (
            relative === '' ||
            (
                !relative.startsWith(`..${path.sep}`) &&
                relative !== '..' &&
                !path.isAbsolute(relative)
            )
        );
    }

    _safeName(value, label = 'name') {

        if (
            typeof value !== 'string' ||
            !value.trim() ||
            value.length > 100 ||
            value === '.' ||
            value === '..' ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value)
        ) {
            throw new Error(`Invalid ${label}`);
        }

        return value;
    }

    _resolveInside(parent, name) {

        const resolved = path.resolve(parent, name);

        if (!this._inside(parent, resolved)) {
            throw new Error('Path escapes allowed directory');
        }

        return resolved;
    }

    async _ensureDirectory(directory) {

        await fs.mkdir(directory, {
            recursive: true
        });

        const stat = await fs.lstat(directory);

        if (!stat.isDirectory() || stat.isSymbolicLink()) {
            throw new Error('Expected a real directory');
        }

        const real = await fs.realpath(directory);

        if (path.resolve(real) !== path.resolve(directory)) {
            throw new Error('Directory resolves outside its expected path');
        }
    }

    async _assertNoSymlinks(directory) {

        const root = await fs.realpath(directory);
        const queue = [root];

        let fileCount = 0;
        let totalBytes = 0;

        while (queue.length) {

            const current = queue.pop();
            const entries = await fs.readdir(current, {
                withFileTypes: true
            });

            for (const entry of entries) {

                fileCount++;

                if (fileCount > this.maxFiles) {
                    throw new Error('Maximum file count exceeded');
                }

                const fullPath = path.join(
                    current,
                    entry.name
                );

                const stat = await fs.lstat(fullPath);

                if (stat.isSymbolicLink()) {
                    throw new Error(
                        `Symbolic links are not allowed: ${entry.name}`
                    );
                }

                if (stat.isDirectory()) {
                    queue.push(fullPath);
                    continue;
                }

                if (!stat.isFile()) {
                    throw new Error('Unsupported filesystem entry');
                }

                if (stat.size > this.maxFileBytes) {
                    throw new Error('Maximum file size exceeded');
                }

                totalBytes += stat.size;

                if (totalBytes > this.maxTotalBytes) {
                    throw new Error('Maximum total size exceeded');
                }
            }
        }

        return {
            files: fileCount,
            bytes: totalBytes,
            root
        };
    }

    async _manifest(directory) {

        const root = await fs.realpath(directory);
        const result = [];

        const walk = async (current) => {

            const entries = await fs.readdir(current, {
                withFileTypes: true
            });

            entries.sort((a, b) =>
                a.name.localeCompare(b.name)
            );

            for (const entry of entries) {

                const fullPath = path.join(
                    current,
                    entry.name
                );

                const relative = path.relative(
                    root,
                    fullPath
                ).split(path.sep).join('/');

                const stat = await fs.lstat(fullPath);

                if (stat.isSymbolicLink()) {
                    throw new Error('Symlink detected during manifest creation');
                }

                if (stat.isDirectory()) {
                    await walk(fullPath);
                    continue;
                }

                if (!stat.isFile()) {
                    throw new Error('Unsupported file type');
                }

                const content = await fs.readFile(fullPath);

                result.push({
                    path: relative,
                    size: stat.size,
                    sha256: crypto
                        .createHash('sha256')
                        .update(content)
                        .digest('hex')
                });
            }
        };

        await walk(root);

        return result;
    }

    _manifestHash(manifest) {

        const canonical = JSON.stringify(
            [...manifest].sort((a, b) =>
                a.path.localeCompare(b.path)
            )
        );

        return crypto
            .createHash('sha256')
            .update(canonical)
            .digest('hex');
    }

    async _copyDirectory(source, destination) {

        await this._assertNoSymlinks(source);

        await fs.cp(source, destination, {
            recursive: true,
            force: false,
            errorOnExist: true,
            dereference: false,
            preserveTimestamps: true
        });

        await this._assertNoSymlinks(destination);
    }

    async _withLock(key, operation) {

        const previous = this.locks.get(key) ||
            Promise.resolve();

        let release;

        const current = new Promise((resolve) => {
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

    async initialize() {

        this._assertActive();

        await this._ensureDirectory(this.workspace);
        await this._ensureDirectory(this.backupDirectory);

        return {
            success: true,
            provider: 'local',
            workspace: this.workspace
        };
    }

    // ================================================
    // DEPLOY
    // ================================================

    async deploy(request = {}, target = {}) {

        this._assertActive();

        const targetName = this._safeName(
            target.name || request.name,
            'deployment target'
        );

        if (
            typeof request.sourcePath !== 'string' ||
            !request.sourcePath.trim()
        ) {
            throw new Error(
                'request.sourcePath is required for local deployment'
            );
        }

        const source = path.resolve(request.sourcePath);

        const destination = this._resolveInside(
            this.workspace,
            targetName
        );

        const staging = this._resolveInside(
            this.workspace,
            `.staging-${crypto.randomUUID()}`
        );

        return this._withLock(destination, async () => {

            await this._ensureDirectory(this.workspace);

            const sourceStat = await fs.lstat(source);

            if (
                !sourceStat.isDirectory() ||
                sourceStat.isSymbolicLink()
            ) {
                throw new Error('Source must be a real directory');
            }

            const sourceReal = await fs.realpath(source);

            await this._assertNoSymlinks(sourceReal);

            try {
                await fs.lstat(destination);
                throw new Error('Deployment target already exists');
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }

            let committed = false;

            try {

                await this._copyDirectory(
                    sourceReal,
                    staging
                );

                const manifest = await this._manifest(staging);

                await fs.rename(staging, destination);
                committed = true;

                const deployment = {
                    id: crypto.randomUUID(),
                    provider: 'local',
                    target: targetName,
                    location: destination,
                    status: 'DEPLOYED',
                    createdAt: Date.now(),
                    manifestHash: this._manifestHash(manifest),
                    files: manifest.length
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

                if (!committed) {
                    await fs.rm(staging, {
                        recursive: true,
                        force: true
                    }).catch(() => {});
                }

                throw error;
            }
        });
    }

    // ================================================
    // REMOVE
    // ================================================

    async remove(resource = {}) {

        this._assertActive();

        if (!resource || typeof resource !== 'object') {
            throw new Error('Invalid deployment resource');
        }

        const id = resource.id;

        if (typeof id !== 'string' || !id) {
            throw new Error('Deployment id is required');
        }

        const deployment = this.running.get(id);

        if (!deployment) {
            throw new Error('Deployment is not managed by this provider');
        }

        return this._withLock(deployment.location, async () => {

            const location = path.resolve(
                deployment.location
            );

            if (!this._inside(this.workspace, location) ||
                location === this.workspace) {
                throw new Error('Invalid deployment location');
            }

            const stat = await fs.lstat(location);

            if (!stat.isDirectory() || stat.isSymbolicLink()) {
                throw new Error('Deployment directory is invalid');
            }

            const real = await fs.realpath(location);

            if (real !== location) {
                throw new Error('Deployment path changed unexpectedly');
            }

            await fs.rm(location, {
                recursive: true,
                force: false
            });

            this.running.delete(id);
            this.statisticsData.removals++;

            return {
                success: true,
                removed: id
            };
        });
    }

    // ================================================
    // VERIFY DEPLOYMENT
    // ================================================

    async verify(resource = {}) {

        this._assertActive();

        const id = resource.id;
        const deployment = this.running.get(id);

        if (!deployment) {
            return {
                success: false,
                verified: false,
                reason: 'Deployment not found'
            };
        }

        try {

            const stat = await fs.lstat(
                deployment.location
            );

            if (!stat.isDirectory() || stat.isSymbolicLink()) {
                throw new Error('Deployment directory is invalid');
            }

            await this._assertNoSymlinks(
                deployment.location
            );

            const manifest = await this._manifest(
                deployment.location
            );

            const hash = this._manifestHash(manifest);

            const verified = hash === deployment.manifestHash;

            this.statisticsData.verifications++;

            return {
                success: verified,
                verified,
                deploymentId: id,
                manifestHash: hash,
                files: manifest.length
            };

        } catch (error) {

            return {
                success: false,
                verified: false,
                deploymentId: id,
                reason: error.message
            };
        }
    }

    // ================================================
    // BACKUP
    // ================================================

    async backup(options = {}) {

        this._assertActive();

        const backupName = this._safeName(
            options.name || `backup-${Date.now()}`,
            'backup name'
        );

        const backupPath = this._resolveInside(
            this.backupDirectory,
            backupName
        );

        let source;

        if (options.deploymentId) {

            const deployment = this.running.get(
                options.deploymentId
            );

            if (!deployment) {
                throw new Error('Deployment not found');
            }

            source = deployment.location;

        } else if (options.sourcePath) {

            source = path.resolve(options.sourcePath);

        } else {
            throw new Error(
                'deploymentId or sourcePath is required'
            );
        }

        return this._withLock(backupPath, async () => {

            const sourceStat = await fs.lstat(source);

            if (!sourceStat.isDirectory() || sourceStat.isSymbolicLink()) {
                throw new Error('Backup source must be a real directory');
            }

            await this._assertNoSymlinks(source);

            try {
                await fs.lstat(backupPath);
                throw new Error('Backup already exists');
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }

            const staging = this._resolveInside(
                this.backupDirectory,
                `.backup-staging-${crypto.randomUUID()}`
            );

            try {

                await this._copyDirectory(
                    source,
                    staging
                );

                const manifest = await this._manifest(staging);
                const manifestHash = this._manifestHash(manifest);

                await fs.writeFile(
                    path.join(staging, 'bxs-backup-manifest.json'),
                    JSON.stringify({
                        version: 1,
                        createdAt: Date.now(),
                        manifest,
                        manifestHash
                    }, null, 2),
                    {
                        flag: 'wx',
                        mode: 0o600
                    }
                );

                await fs.rename(staging, backupPath);

                this.statisticsData.backups++;

                return {
                    success: true,
                    name: backupName,
                    file: backupPath,
                    size: manifest.reduce(
                        (sum, item) => sum + item.size,
                        0
                    ),
                    files: manifest.length,
                    checksum: manifestHash
                };

            } catch (error) {

                await fs.rm(staging, {
                    recursive: true,
                    force: true
                }).catch(() => {});

                throw error;
            }
        });
    }

    // ================================================
    // RESTORE
    // ================================================

    async restore(options = {}) {

        this._assertActive();

        if (
            typeof options.backupPath !== 'string' ||
            !options.backupPath.trim()
        ) {
            throw new Error('backupPath is required');
        }

        const backupPath = path.resolve(
            options.backupPath
        );

        if (!this._inside(this.backupDirectory, backupPath) ||
            backupPath === this.backupDirectory) {
            throw new Error('Backup path is outside backup directory');
        }

        const targetName = this._safeName(
            options.targetName,
            'restore target'
        );

        const destination = this._resolveInside(
            this.workspace,
            targetName
        );

        const staging = this._resolveInside(
            this.workspace,
            `.restore-staging-${crypto.randomUUID()}`
        );

        return this._withLock(destination, async () => {

            const backupStat = await fs.lstat(backupPath);

            if (!backupStat.isDirectory() || backupStat.isSymbolicLink()) {
                throw new Error('Backup directory is invalid');
            }

            const manifestFile = path.join(
                backupPath,
                'bxs-backup-manifest.json'
            );

            const metadata = JSON.parse(
                await fs.readFile(manifestFile, 'utf8')
            );

            if (
                metadata.version !== 1 ||
                !Array.isArray(metadata.manifest) ||
                typeof metadata.manifestHash !== 'string'
            ) {
                throw new Error('Invalid backup manifest');
            }

            const expectedHash = this._manifestHash(
                metadata.manifest
            );

            if (expectedHash !== metadata.manifestHash) {
                throw new Error('Backup manifest checksum mismatch');
            }

            try {
                await fs.lstat(destination);
                throw new Error('Restore target already exists');
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }

            try {

                await fs.mkdir(staging, {
                    recursive: false
                });

                const entries = await fs.readdir(
                    backupPath
                );

                for (const entry of entries) {

                    if (entry === 'bxs-backup-manifest.json') {
                        continue;
                    }

                    await fs.cp(
                        path.join(backupPath, entry),
                        path.join(staging, entry),
                        {
                            recursive: true,
                            force: false,
                            errorOnExist: true,
                            dereference: false
                        }
                    );
                }

                await this._assertNoSymlinks(staging);

                const restoredManifest = await this._manifest(
                    staging
                );

                const restoredHash = this._manifestHash(
                    restoredManifest
                );

                if (restoredHash !== metadata.manifestHash) {
                    throw new Error('Restored data checksum mismatch');
                }

                await fs.rename(staging, destination);

                const deployment = {
                    id: crypto.randomUUID(),
                    provider: 'local',
                    target: targetName,
                    location: destination,
                    status: 'RESTORED',
                    createdAt: Date.now(),
                    manifestHash: restoredHash,
                    files: restoredManifest.length
                };

                this.running.set(
                    deployment.id,
                    deployment
                );

                this.statisticsData.restores++;

                return {
                    success: true,
                    deployment
                };

            } catch (error) {

                await fs.rm(staging, {
                    recursive: true,
                    force: true
                }).catch(() => {});

                throw error;
            }
        });
    }

    // ================================================
    // BLOCKCHAIN OPERATIONS
    // ================================================

    async deployContract() {

        throw new Error(
            'deployContract requires a real BXS chain deployment adapter'
        );
    }

    async verifyContract() {

        throw new Error(
            'verifyContract requires a real on-chain verification adapter'
        );
    }

    async migrate() {

        throw new Error(
            'migrate requires a real migration executor'
        );
    }

    async rollback() {

        throw new Error(
            'rollback requires a real rollback executor'
        );
    }

    // ================================================
    // HEALTH
    // ================================================

    async health() {

        this._assertActive();

        try {

            await this._ensureDirectory(this.workspace);
            await this._ensureDirectory(this.backupDirectory);

            await fs.access(
                this.workspace
            );

            return {
                online: true,
                healthy: true,
                provider: 'local',
                latency: 0,
                deployments: this.running.size
            };

        } catch (error) {

            return {
                online: false,
                healthy: false,
                provider: 'local',
                error: error.message,
                deployments: this.running.size
            };
        }
    }

    healthStatus() {

        return {
            online: !this.destroyed,
            provider: 'local',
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
            deployment => ({ ...deployment })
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

        // Prevent new operations.
        this.destroyed = true;

        // Wait for currently queued locks to settle.
        await Promise.allSettled(
            Array.from(this.locks.values())
        );

        this.running.clear();

        return true;
    }
}

module.exports = LocalProvider;
