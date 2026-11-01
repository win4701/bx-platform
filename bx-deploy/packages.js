
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY PACKAGE MANAGER
Version: 4.2.0
====================================================

Features:
- Secure package filenames
- SHA-256 integrity verification
- Atomic package creation
- Unique package identifiers
- Persistent package registry
- Registry recovery
- Safe export and deletion
- Package loading and validation
- Cache synchronization
- Bounded registry

Package format:
JSON document stored with .bxs extension.

Node.js 18+
*/

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

class Packages {
    constructor(options = {}) {
        this.version = '4.2.0';

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.output = path.resolve(
            options.output || path.join(process.cwd(), 'packages')
        );

        this.storageKey = options.storageKey || 'deploy.packages';

        this.packages = new Map();
        this.locks = new Map();

        this.maxPackages = Number.isSafeInteger(options.maxPackages) &&
            options.maxPackages > 0
            ? options.maxPackages
            : 10000;

        this.maxPackageBytes = Number.isSafeInteger(options.maxPackageBytes) &&
            options.maxPackageBytes > 0
            ? options.maxPackageBytes
            : 100 * 1024 * 1024;

        this.metrics = {
            created: 0,
            loaded: 0,
            exported: 0,
            deleted: 0,
            verified: 0,
            failed: 0
        };

        this.initialized = false;
        this.initializing = null;
        this.destroyed = false;
        this.listeners = new Set();
    }

    // =================================================
    // UTILITIES
    // =================================================

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error('Package manager has been destroyed');
        }
    }

    _clone(value) {
        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _safeSegment(value, fallback, field) {
        const result = String(value || fallback);

        if (
            result.length > 100 ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(result) ||
            result === '.' ||
            result === '..'
        ) {
            throw new TypeError(`Invalid package ${field}`);
        }

        return result;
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
            throw new Error('Build serialization returned invalid data');
        }

        const bytes = Buffer.byteLength(serialized, 'utf8');

        if (bytes > this.maxPackageBytes) {
            throw new Error('Package exceeds maximum allowed size');
        }

        return {
            serialized,
            normalized: JSON.parse(serialized),
            bytes
        };
    }

    _checksum(content) {
        return crypto
            .createHash('sha256')
            .update(content, 'utf8')
            .digest('hex');
    }

    _validChecksum(value) {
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
            throw new Error('Package path is outside permitted directory');
        }

        return resolvedFile;
    }

    async _ensureOutput() {
        await fs.mkdir(this.output, {
            recursive: true
        });

        return fs.realpath(this.output);
    }

    async _assertRealFile(file, root = this.output) {
        const resolved = this._assertContained(file, root);
        const realRoot = await fs.realpath(root);
        const realFile = await fs.realpath(resolved);

        this._assertContained(realFile, realRoot);

        const stat = await fs.stat(realFile);

        if (!stat.isFile()) {
            throw new Error('Package is not a regular file');
        }

        return realFile;
    }

    _publicPackage(pkg) {
        return pkg ? this._clone(pkg) : null;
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
                // Listener errors must not break package operations.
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
    // PACKAGE DOCUMENT
    // =================================================

    _createDocument(pkg, build) {
        return {
            package: {
                id: pkg.id,
                name: pkg.name,
                version: pkg.version,
                buildId: pkg.buildId,
                filename: pkg.filename,
                checksum: pkg.checksum,
                size: pkg.size,
                createdAt: pkg.createdAt,
                format: 'BXS-JSON-1'
            },
            build
        };
    }

    async _readPackage(file, options = {}) {
        const resolved = path.resolve(file);

        let safeFile = resolved;

        if (options.allowExternal !== true) {
            safeFile = await this._assertRealFile(resolved);
        } else {
            const realFile = await fs.realpath(resolved);
            const stat = await fs.stat(realFile);

            if (!stat.isFile()) {
                throw new Error('Package is not a regular file');
            }

            safeFile = realFile;
        }

        const stat = await fs.stat(safeFile);

        if (stat.size > this.maxPackageBytes * 2) {
            throw new Error('Package file exceeds maximum allowed size');
        }

        const content = await fs.readFile(safeFile, 'utf8');

        let document;

        try {
            document = JSON.parse(content);
        } catch {
            throw new Error('Package contains invalid JSON');
        }

        if (
            !document ||
            typeof document !== 'object' ||
            !document.package ||
            !Object.prototype.hasOwnProperty.call(document, 'build')
        ) {
            throw new Error('Invalid BXS package structure');
        }

        const metadata = document.package;

        if (
            typeof metadata.id !== 'string' ||
            typeof metadata.name !== 'string' ||
            typeof metadata.version !== 'string' ||
            !this._validChecksum(metadata.checksum)
        ) {
            throw new Error('Invalid BXS package metadata');
        }

        const serializedBuild = JSON.stringify(document.build);

        if (typeof serializedBuild !== 'string') {
            throw new Error('Package build data is not serializable');
        }

        const actualChecksum = this._checksum(serializedBuild);

        if (actualChecksum !== metadata.checksum) {
            throw new Error('Package checksum verification failed');
        }

        return {
            document,
            path: safeFile,
            size: stat.size
        };
    }

    // =================================================
    // REGISTRY
    // =================================================

    _normalizeRegistryItem(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            typeof item.id !== 'string' ||
            !this._validChecksum(item.checksum)
        ) {
            throw new Error('Invalid package registry entry');
        }

        if (
            typeof item.filename !== 'string' ||
            path.basename(item.filename) !== item.filename ||
            !item.filename.endsWith('.bxs')
        ) {
            throw new Error('Invalid package filename in registry');
        }

        return {
            id: item.id,
            name: this._safeSegment(item.name, 'application', 'name'),
            version: this._safeSegment(item.version, '1.0.0', 'version'),
            buildId: item.buildId || null,
            filename: item.filename,
            checksum: item.checksum,
            size: Number.isSafeInteger(item.size) ? item.size : 0,
            createdAt: Number.isSafeInteger(item.createdAt)
                ? item.createdAt
                : Date.now(),
            path: this._assertContained(
                path.join(this.output, item.filename)
            )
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

        if (this.storage) {
            if (typeof this.storage.get !== 'function') {
                throw new Error('Storage must implement get()');
            }

            const result = await this.storage.get(this.storageKey);

            if (Array.isArray(result)) {
                stored = result;
            } else if (result !== undefined && result !== null) {
                throw new Error('Invalid stored package registry');
            }
        }

        if (stored.length > this.maxPackages) {
            throw new Error('Package registry exceeds maximum capacity');
        }

        const restored = new Map();

        for (const item of stored) {
            const pkg = this._normalizeRegistryItem(item);

            if (restored.has(pkg.id)) {
                throw new Error(`Duplicate package ID: ${pkg.id}`);
            }

            restored.set(pkg.id, pkg);
        }

        this.packages = restored;
        this.initialized = true;

        this._emit('initialized', {
            total: restored.size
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
            throw new Error('Storage must implement set()');
        }

        await this._withLock('registry:persist', async () => {
            await this.storage.set(
                this.storageKey,
                this.list()
            );
        });

        return true;
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== 'function') {
            throw new Error('Cache must implement set()');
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

        return this._withLock('packages:create', async () => {
            if (this.packages.size >= this.maxPackages) {
                throw new Error('Maximum package capacity reached');
            }

            const serializedBuild = this._serializeBuild(build);

            const name = this._safeSegment(
                build.name,
                'application',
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
                `${name}-${version}-${id.slice(0, 8)}.bxs`;

            const realOutput = await this._ensureOutput();

            const file = this._assertContained(
                path.join(realOutput, filename),
                realOutput
            );

            const pkg = {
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

            const document = this._createDocument(
                pkg,
                serializedBuild.normalized
            );

            const content = JSON.stringify(document, null, 4);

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

                await fs.rename(temporaryFile, file);
                committed = true;

                this.packages.set(id, pkg);

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.packages.delete(id);

                    try {
                        await fs.unlink(file);
                    } catch {
                        // Preserve original persistence error.
                    }

                    throw error;
                }

                this.metrics.created++;

                this._emit('created', {
                    package: this._publicPackage(pkg)
                });

                return this._publicPackage(pkg);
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
    // LOAD
    // =================================================

    async load(file) {
        this._assertAvailable();

        if (typeof file !== 'string' || !file.trim()) {
            throw new TypeError('Package file path is required');
        }

        try {
            // External package files may be loaded intentionally.
            const { document } = await this._readPackage(file, {
                allowExternal: true
            });

            this.metrics.loaded++;

            this._emit('loaded', {
                packageId: document.package.id
            });

            return this._clone(document);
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

        const pkg = this.packages.get(id);

        if (!pkg) {
            return {
                success: false,
                verified: false,
                reason: 'PACKAGE_NOT_FOUND'
            };
        }

        try {
            const { document } = await this._readPackage(pkg.path);

            const metadataMatches =
                document.package.id === pkg.id &&
                document.package.name === pkg.name &&
                document.package.version === pkg.version &&
                document.package.checksum === pkg.checksum &&
                document.package.filename === pkg.filename;

            if (!metadataMatches) {
                throw new Error('Package metadata does not match registry');
            }

            this.metrics.verified++;

            return {
                success: true,
                verified: true,
                id,
                checksum: pkg.checksum,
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

        const pkg = this.packages.get(id);

        if (!pkg) {
            return null;
        }

        if (typeof destination !== 'string' || !destination.trim()) {
            throw new TypeError('Export destination is required');
        }

        const verification = await this.verify(id);

        if (!verification.verified) {
            throw new Error('Cannot export an invalid package');
        }

        const target = path.resolve(destination);

        await fs.mkdir(path.dirname(target), {
            recursive: true
        });

        // Never overwrite an existing export.
        await fs.copyFile(
            pkg.path,
            target,
            fs.constants.COPYFILE_EXCL
        );

        this.metrics.exported++;

        this._emit('exported', {
            packageId: id,
            destination: target
        });

        return target;
    }

    // =================================================
    // DELETE
    // =================================================

    async delete(id) {
        this._assertAvailable();

        return this._withLock(`package:${id}`, async () => {
            const pkg = this.packages.get(id);

            if (!pkg) {
                return false;
            }

            const file = await this._assertRealFile(pkg.path);

            const originalContent = await fs.readFile(file);

            await fs.unlink(file);
            this.packages.delete(id);

            try {
                await this._persistAndCache();
            } catch (error) {
                try {
                    await fs.writeFile(
                        file,
                        originalContent,
                        {
                            flag: 'wx',
                            mode: 0o600
                        }
                    );

                    this.packages.set(id, pkg);
                } catch (restoreError) {
                    throw new Error(
                        `Persistence failed and package restoration failed: ${restoreError.message}`
                    );
                }

                throw error;
            }

            this.metrics.deleted++;

            this._emit('deleted', {
                packageId: id
            });

            return true;
        });
    }

    // =================================================
    // GET / EXISTS
    // =================================================

    get(id) {
        return this._publicPackage(this.packages.get(id));
    }

    exists(id) {
        return this.packages.has(id);
    }

    // =================================================
    // LIST
    // =================================================

    list(options = {}) {
        let result = Array.from(this.packages.values());

        if (options.name) {
            result = result.filter(
                pkg => pkg.name === options.name
            );
        }

        if (options.version) {
            result = result.filter(
                pkg => pkg.version === options.version
            );
        }

        if (options.newestFirst !== false) {
            result.sort((a, b) => b.createdAt - a.createdAt);
        }

        if (options.limit !== undefined) {
            if (
                !Number.isSafeInteger(options.limit) ||
                options.limit < 0
            ) {
                throw new TypeError('Invalid list limit');
            }

            result = result.slice(0, options.limit);
        }

        return result.map(pkg => this._publicPackage(pkg));
    }

    // =================================================
    // SEARCH
    // =================================================

    search(keyword) {
        const query = String(keyword || '').trim().toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(pkg =>
            pkg.name.toLowerCase().includes(query) ||
            pkg.version.toLowerCase().includes(query) ||
            String(pkg.buildId || '').toLowerCase().includes(query)
        );
    }

    // =================================================
    // STATISTICS
    // =================================================

    statistics() {
        return {
            total: this.packages.size,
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
            const output = await this._ensureOutput();

            const probe = path.join(
                output,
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
            service: 'deploy-packages',
            version: this.version,
            initialized: this.initialized,
            output: this.output,
            packages: this.packages.size,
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
            throw new Error(
                'Cannot destroy while package operations are active'
            );
        }

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

module.exports = Packages;
