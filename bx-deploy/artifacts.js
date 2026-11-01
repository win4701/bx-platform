
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY ARTIFACTS ENGINE
Version: 4.2.0
====================================================

Features:
- Secure artifact filenames
- SHA-256 integrity verification
- Atomic file creation
- Unique artifact IDs and filenames
- Persistent artifact registry
- Safe export and deletion
- Artifact loading and validation
- Cache synchronization
- Bounded metadata registry

Node.js 18+
*/

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

class Artifacts {
    constructor(options = {}) {
        this.version = '4.2.0';

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.output = path.resolve(
            options.output || path.join(process.cwd(), 'artifacts')
        );

        this.storageKey = options.storageKey || 'deploy.artifacts';

        this.artifacts = new Map();

        this.metrics = {
            created: 0,
            loaded: 0,
            deleted: 0,
            exported: 0,
            verified: 0,
            failed: 0
        };

        this.maxArtifacts = this._positiveInteger(
            options.maxArtifacts,
            10000
        );

        this.maxArtifactBytes = this._positiveInteger(
            options.maxArtifactBytes,
            100 * 1024 * 1024
        );

        this.destroyed = false;
        this.initialized = false;
        this.initializing = null;
        this.locks = new Map();
        this.listeners = new Set();
    }

    // =================================================
    // UTILITIES
    // =================================================

    _positiveInteger(value, fallback) {
        return Number.isSafeInteger(value) && value > 0
            ? value
            : fallback;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error('Artifacts engine has been destroyed');
        }
    }

    _clone(value) {
        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _emit(event, payload = {}) {
        const data = {
            event,
            timestamp: Date.now(),
            ...payload
        };

        for (const listener of this.listeners) {
            try {
                const result = listener(data);

                if (result && typeof result.catch === 'function') {
                    result.catch(() => {});
                }
            } catch {
                // Listener errors must not break artifact operations.
            }
        }
    }

    on(listener) {
        if (typeof listener !== 'function') {
            throw new TypeError('Listener must be a function');
        }

        this.listeners.add(listener);

        return () => this.listeners.delete(listener);
    }

    _safeSegment(value, fallback, field) {
        const segment = String(value || fallback);

        if (
            segment.length > 100 ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(segment) ||
            segment === '.' ||
            segment === '..'
        ) {
            throw new TypeError(`Invalid artifact ${field}`);
        }

        return segment;
    }

    _serializeBuild(build) {
        if (
            !build ||
            typeof build !== 'object' ||
            Array.isArray(build)
        ) {
            throw new TypeError('Build must be an object');
        }

        let serialized;

        try {
            serialized = JSON.stringify(build);
        } catch (error) {
            throw new Error(
                `Build cannot be serialized: ${error.message}`
            );
        }

        if (typeof serialized !== 'string') {
            throw new Error('Build serialization returned an invalid result');
        }

        const bytes = Buffer.byteLength(serialized, 'utf8');

        if (bytes > this.maxArtifactBytes) {
            throw new Error('Artifact exceeds maximum allowed size');
        }

        let normalized;

        try {
            normalized = JSON.parse(serialized);
        } catch {
            throw new Error('Build serialization produced invalid JSON');
        }

        return {
            serialized,
            normalized,
            bytes
        };
    }

    _checksum(serialized) {
        return crypto
            .createHash('sha256')
            .update(serialized, 'utf8')
            .digest('hex');
    }

    _isValidChecksum(value) {
        return (
            typeof value === 'string' &&
            /^[a-f0-9]{64}$/i.test(value)
        );
    }

    _assertContained(file, root = this.output) {
        const resolvedRoot = path.resolve(root);
        const resolvedFile = path.resolve(file);
        const relative = path.relative(resolvedRoot, resolvedFile);

        if (
            relative === '' ||
            relative === '..' ||
            relative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relative)
        ) {
            throw new Error('Artifact path is outside the permitted directory');
        }

        return resolvedFile;
    }

    async _ensureOutput() {
        await fs.mkdir(this.output, {
            recursive: true
        });

        const realOutput = await fs.realpath(this.output);

        return realOutput;
    }

    async _assertRealFile(file, root = this.output) {
        const resolved = this._assertContained(file, root);
        const realRoot = await fs.realpath(root);
        const realFile = await fs.realpath(resolved);

        this._assertContained(realFile, realRoot);

        const stat = await fs.stat(realFile);

        if (!stat.isFile()) {
            throw new Error('Artifact path is not a regular file');
        }

        return realFile;
    }

    // =================================================
    // LOCKING
    // =================================================

    async _withLock(key, callback) {
        const previous = this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {
            return await callback();
        } finally {
            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }
        }
    }

    // =================================================
    // REGISTRY
    // =================================================

    _publicArtifact(artifact) {
        return artifact ? this._clone(artifact) : null;
    }

    _normalizeRegistryItem(item) {
        if (!item || typeof item !== 'object') {
            throw new Error('Invalid artifact registry entry');
        }

        if (
            typeof item.id !== 'string' ||
            !/^[a-f0-9-]{36}$/i.test(item.id)
        ) {
            throw new Error('Invalid artifact ID in registry');
        }

        if (!this._isValidChecksum(item.checksum)) {
            throw new Error('Invalid artifact checksum in registry');
        }

        if (
            typeof item.filename !== 'string' ||
            path.basename(item.filename) !== item.filename ||
            !item.filename.endsWith('.json')
        ) {
            throw new Error('Invalid artifact filename in registry');
        }

        const file = this._assertContained(
            path.join(this.output, item.filename)
        );

        return {
            id: item.id,
            name: this._safeSegment(item.name, 'unknown', 'name'),
            version: this._safeSegment(item.version, '1.0.0', 'version'),
            buildId: item.buildId || null,
            filename: item.filename,
            checksum: item.checksum,
            size: Number.isSafeInteger(item.size) ? item.size : 0,
            createdAt: Number.isSafeInteger(item.createdAt)
                ? item.createdAt
                : Date.now(),
            path: file
        };
    }

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && options.force !== true) {
            return this.list();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = this._initializeInternal();

        try {
            return await this.initializing;
        } finally {
            this.initializing = null;
        }
    }

    async _initializeInternal() {
        await this._ensureOutput();

        let stored = [];

        if (this.storage && typeof this.storage.get === 'function') {
            const result = await this.storage.get(this.storageKey);

            if (Array.isArray(result)) {
                stored = result;
            } else if (result !== undefined && result !== null) {
                throw new Error('Stored artifact registry has invalid format');
            }
        }

        if (stored.length > this.maxArtifacts) {
            throw new Error('Artifact registry exceeds configured capacity');
        }

        const restored = new Map();

        for (const item of stored) {
            const artifact = this._normalizeRegistryItem(item);

            if (restored.has(artifact.id)) {
                throw new Error(`Duplicate artifact ID: ${artifact.id}`);
            }

            restored.set(artifact.id, artifact);
        }

        this.artifacts = restored;
        this.initialized = true;

        this._emit('initialized', {
            count: restored.size
        });

        return this.list();
    }

    // =================================================
    // PERSISTENCE
    // =================================================

    async persist() {
        this._assertAvailable();

        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== 'function') {
            throw new Error('Storage does not implement set()');
        }

        await this.storage.set(
            this.storageKey,
            this.list()
        );

        return true;
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== 'function') {
            throw new Error('Cache does not implement set()');
        }

        await this.cache.set(
            this.storageKey,
            this.list()
        );

        return true;
    }

    async _persistAndCache() {
        await this.persist();

        if (this.cache) {
            await this.warmCache();
        }
    }

    // =================================================
    // CREATE
    // =================================================

    async create(build = {}) {
        this._assertAvailable();

        return this._withLock('artifacts:create', async () => {
            if (this.artifacts.size >= this.maxArtifacts) {
                throw new Error('Maximum artifact capacity reached');
            }

            const serializedBuild = this._serializeBuild(build);

            const name = this._safeSegment(
                build.name,
                'unknown',
                'name'
            );

            const version = this._safeSegment(
                build.version,
                '1.0.0',
                'version'
            );

            const id = crypto.randomUUID();

            const checksum = this._checksum(
                serializedBuild.serialized
            );

            const filename =
                `${name}-${version}-${id.slice(0, 8)}.json`;

            const realOutput = await this._ensureOutput();

            const file = this._assertContained(
                path.join(realOutput, filename),
                realOutput
            );

            const artifact = {
                id,
                name,
                version,
                buildId: build.id || null,
                filename,
                checksum,
                size: serializedBuild.bytes,
                createdAt: Date.now(),
                path: file
            };

            const envelope = {
                artifact: {
                    id: artifact.id,
                    name: artifact.name,
                    version: artifact.version,
                    buildId: artifact.buildId,
                    filename: artifact.filename,
                    checksum: artifact.checksum,
                    size: artifact.size,
                    createdAt: artifact.createdAt
                },
                build: serializedBuild.normalized
            };

            const content = JSON.stringify(envelope, null, 4);

            const temporaryFile = path.join(
                realOutput,
                `.${id}.tmp`
            );

            let committed = false;

            try {
                await fs.writeFile(
                    temporaryFile,
                    content,
                    {
                        encoding: 'utf8',
                        flag: 'wx',
                        mode: 0o600
                    }
                );

                // UUID-based filename prevents accidental overwrite.
                await fs.rename(temporaryFile, file);

                committed = true;

                this.artifacts.set(id, artifact);

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.artifacts.delete(id);

                    try {
                        await fs.unlink(file);
                    } catch {
                        // Preserve the persistence error.
                    }

                    throw error;
                }

                this.metrics.created++;

                this._emit('created', {
                    artifact: this._publicArtifact(artifact)
                });

                return this._publicArtifact(artifact);
            } catch (error) {
                if (!committed) {
                    try {
                        await fs.unlink(temporaryFile);
                    } catch {
                        // Temporary file may not exist.
                    }
                }

                this.metrics.failed++;
                throw error;
            }
        });
    }

    // =================================================
    // READ / LOAD
    // =================================================

    async _readArtifact(file) {
        const safeFile = await this._assertRealFile(file);

        const stat = await fs.stat(safeFile);

        if (stat.size > this.maxArtifactBytes * 2) {
            throw new Error('Artifact file exceeds maximum allowed size');
        }

        const content = await fs.readFile(safeFile, 'utf8');

        let data;

        try {
            data = JSON.parse(content);
        } catch {
            throw new Error('Artifact contains invalid JSON');
        }

        if (
            !data ||
            typeof data !== 'object' ||
            !data.artifact ||
            !Object.prototype.hasOwnProperty.call(data, 'build')
        ) {
            throw new Error('Invalid artifact document structure');
        }

        const serializedBuild = JSON.stringify(data.build);

        if (typeof serializedBuild !== 'string') {
            throw new Error('Artifact build is not serializable');
        }

        const actualChecksum = this._checksum(serializedBuild);

        if (
            !this._isValidChecksum(data.artifact.checksum) ||
            actualChecksum !== data.artifact.checksum
        ) {
            throw new Error('Artifact checksum verification failed');
        }

        return {
            data,
            path: safeFile,
            size: stat.size
        };
    }

    async load(file) {
        this._assertAvailable();

        if (typeof file !== 'string' || !file.trim()) {
            throw new TypeError('Artifact file path is required');
        }

        try {
            const resolved = path.resolve(file);

            const { data } = await this._readArtifact(resolved);

            this.metrics.loaded++;

            this._emit('loaded', {
                artifactId: data.artifact.id
            });

            return data;
        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    // =================================================
    // VERIFY
    // =================================================

    async verify(id) {
        this._assertAvailable();

        const artifact = this.artifacts.get(id);

        if (!artifact) {
            return {
                success: false,
                verified: false,
                reason: 'ARTIFACT_NOT_FOUND'
            };
        }

        try {
            const { data } = await this._readArtifact(artifact.path);

            const metadataMatches =
                data.artifact.id === artifact.id &&
                data.artifact.checksum === artifact.checksum &&
                data.artifact.filename === artifact.filename;

            if (!metadataMatches) {
                throw new Error('Artifact metadata does not match registry');
            }

            this.metrics.verified++;

            return {
                success: true,
                verified: true,
                id,
                checksum: artifact.checksum,
                timestamp: Date.now()
            };
        } catch (error) {
            this.metrics.failed++;

            return {
                success: false,
                verified: false,
                id,
                reason: error.message
            };
        }
    }

    // =================================================
    // EXPORT
    // =================================================

    async export(id, destination) {
        this._assertAvailable();

        const artifact = this.artifacts.get(id);

        if (!artifact) {
            return null;
        }

        if (typeof destination !== 'string' || !destination.trim()) {
            throw new TypeError('Export destination is required');
        }

        const verified = await this.verify(id);

        if (!verified.verified) {
            throw new Error('Cannot export an invalid artifact');
        }

        const target = path.resolve(destination);

        await fs.mkdir(path.dirname(target), {
            recursive: true
        });

        // COPYFILE_EXCL prevents overwriting an existing destination.
        await fs.copyFile(
            artifact.path,
            target,
            fs.constants.COPYFILE_EXCL
        );

        this.metrics.exported++;

        this._emit('exported', {
            artifactId: id,
            destination: target
        });

        return target;
    }

    // =================================================
    // DELETE
    // =================================================

    async delete(id) {
        this._assertAvailable();

        return this._withLock(`artifact:${id}`, async () => {
            const artifact = this.artifacts.get(id);

            if (!artifact) {
                return false;
            }

            const file = await this._assertRealFile(artifact.path);

            // Preserve bytes so registry persistence can be rolled back.
            const originalContent = await fs.readFile(file);

            await fs.unlink(file);

            this.artifacts.delete(id);

            try {
                await this._persistAndCache();
            } catch (error) {
                // Restore the deleted file if metadata persistence fails.
                try {
                    await fs.writeFile(
                        file,
                        originalContent,
                        {
                            flag: 'wx',
                            mode: 0o600
                        }
                    );

                    this.artifacts.set(id, artifact);
                } catch (restoreError) {
                    throw new Error(
                        `Registry persistence failed and artifact restoration failed: ${restoreError.message}`
                    );
                }

                throw error;
            }

            this.metrics.deleted++;

            this._emit('deleted', {
                artifactId: id
            });

            return true;
        });
    }

    // =================================================
    // GET / LIST
    // =================================================

    get(id) {
        return this._publicArtifact(this.artifacts.get(id));
    }

    exists(id) {
        return this.artifacts.has(id);
    }

    list() {
        return Array.from(this.artifacts.values()).map(
            artifact => this._publicArtifact(artifact)
        );
    }

    // =================================================
    // SEARCH
    // =================================================

    search(keyword) {
        const query = String(keyword || '').trim().toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(artifact =>
            artifact.name.toLowerCase().includes(query) ||
            artifact.version.toLowerCase().includes(query) ||
            String(artifact.buildId || '').toLowerCase().includes(query)
        );
    }

    // =================================================
    // STATISTICS
    // =================================================

    statistics() {
        return {
            total: this.artifacts.size,
            ...this.metrics
        };
    }

    // =================================================
    // HEALTH
    // =================================================

    async health() {
        this._assertAvailable();

        let writable = false;

        try {
            await this._ensureOutput();

            const probe = path.join(
                this.output,
                `.health-${crypto.randomUUID()}.tmp`
            );

            await fs.writeFile(probe, 'ok', {
                flag: 'wx',
                mode: 0o600
            });

            await fs.unlink(probe);

            writable = true;
        } catch {
            writable = false;
        }

        return {
            online: true,
            healthy: writable,
            writable,
            service: 'deploy-artifacts',
            version: this.version,
            output: this.output,
            artifacts: this.artifacts.size,
            initialized: this.initialized,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // =================================================
    // DESTROY
    // =================================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        if (this.locks.size > 0 || this.initializing) {
            throw new Error('Cannot destroy while operations are active');
        }

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

module.exports = Artifacts;
