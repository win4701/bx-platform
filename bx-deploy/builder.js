
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY BUILDER ENGINE
Version: 4.2.0
====================================================

Features:
- Build lifecycle management
- Artifact and package orchestration
- Persistent build registry
- Build recovery
- Safe event dispatch
- Partial artifact compensation
- Immutable public snapshots
- Concurrent build tracking
- Metrics and health reporting

Node.js 18+
*/

const crypto = require('crypto');
const EventEmitter = require('events');

class Builder extends EventEmitter {
    constructor(options = {}) {
        super();

        this.version = '4.2.0';

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.artifacts = options.artifacts || null;
        this.packages = options.packages || null;
        this.config = options.config || {};

        this.builds = new Map();
        this.activeBuilds = new Set();
        this.locks = new Map();

        this.maxBuilds = this._positiveInteger(
            options.maxBuilds,
            5000
        );

        this.maxConcurrentBuilds = this._positiveInteger(
            options.maxConcurrentBuilds,
            5
        );

        this.storageKey = options.storageKey || 'deploy.builds';

        this.metrics = {
            builds: 0,
            succeeded: 0,
            failed: 0,
            cleaned: 0,
            recovered: 0,
            persistenceErrors: 0
        };

        this.initialized = false;
        this.initializing = null;
        this.destroyed = false;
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
            throw new Error('Builder has been destroyed');
        }
    }

    _clone(value) {
        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _safeString(value, fallback, field) {
        const result = String(value || fallback);

        if (
            !result.trim() ||
            result.length > 128 ||
            /[\u0000-\u001f\u007f]/.test(result)
        ) {
            throw new TypeError(`Invalid build ${field}`);
        }

        return result.trim();
    }

    _normalizeProject(project = {}) {
        if (
            !project ||
            typeof project !== 'object' ||
            Array.isArray(project)
        ) {
            throw new TypeError('Project must be an object');
        }

        let snapshot;

        try {
            snapshot = JSON.parse(JSON.stringify(project));
        } catch (error) {
            throw new Error(
                `Project cannot be serialized: ${error.message}`
            );
        }

        if (!snapshot || typeof snapshot !== 'object') {
            throw new Error('Invalid project data');
        }

        return snapshot;
    }

    _publicBuild(build) {
        return build ? this._clone(build) : null;
    }

    _emitSafe(event, payload) {
        // Preserve EventEmitter API while isolating listener failures.
        for (const listener of this.rawListeners(event)) {
            try {
                const result = listener.call(this, payload);

                if (result && typeof result.then === 'function') {
                    result.catch(error => {
                        this._recordListenerError(event, error);
                    });
                }
            } catch (error) {
                this._recordListenerError(event, error);
            }
        }
    }

    _recordListenerError(event, error) {
        this._emitInternalError({
            event,
            message: error?.message || 'Unknown listener error'
        });
    }

    _emitInternalError(details) {
        // Avoid recursive error-event dispatch.
        for (const listener of this.rawListeners('builder:listener-error')) {
            try {
                const result = listener.call(this, details);

                if (result && typeof result.then === 'function') {
                    result.catch(() => {});
                }
            } catch {
                // Listener errors are isolated.
            }
        }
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

    _recalculateMetrics() {
        const values = Array.from(this.builds.values());

        this.metrics.builds = values.length;
        this.metrics.succeeded = values.filter(
            item => item.status === 'SUCCESS'
        ).length;

        this.metrics.failed = values.filter(
            item => item.status === 'FAILED'
        ).length;

        this.metrics.cleaned = values.filter(
            item => Boolean(item.cleanedAt)
        ).length;
    }

    // =================================================
    // DEPENDENCIES
    // =================================================

    _validateDependencies() {
        if (
            !this.artifacts ||
            typeof this.artifacts.create !== 'function'
        ) {
            throw new Error(
                'Artifacts provider with create() is required'
            );
        }

        if (
            this.packages &&
            typeof this.packages.create !== 'function'
        ) {
            throw new Error(
                'Packages provider must implement create()'
            );
        }

        return true;
    }

    // =================================================
    // INITIALIZATION
    // =================================================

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
        let stored = [];

        if (this.storage) {
            if (typeof this.storage.get !== 'function') {
                throw new Error('Storage must implement get()');
            }

            const result = await this.storage.get(this.storageKey);

            if (Array.isArray(result)) {
                stored = result;
            } else if (result !== undefined && result !== null) {
                throw new Error('Invalid stored build registry');
            }
        }

        if (stored.length > this.maxBuilds) {
            throw new Error('Stored build registry exceeds capacity');
        }

        const restored = new Map();

        for (const item of stored) {
            if (
                !item ||
                typeof item !== 'object' ||
                typeof item.id !== 'string' ||
                typeof item.name !== 'string' ||
                !['BUILDING', 'SUCCESS', 'FAILED'].includes(item.status)
            ) {
                throw new Error('Invalid build registry entry');
            }

            if (restored.has(item.id)) {
                throw new Error(`Duplicate build ID: ${item.id}`);
            }

            const build = this._clone(item);

            // A process restart means an interrupted build.
            if (build.status === 'BUILDING') {
                build.status = 'FAILED';
                build.error = 'Build interrupted by process restart';
                build.finishedAt = Date.now();
                build.recovered = true;
                this.metrics.recovered++;
            }

            restored.set(build.id, build);
        }

        this.builds = restored;
        this._recalculateMetrics();

        this.initialized = true;

        if (this.metrics.recovered > 0) {
            await this.persist();
        }

        this._emitSafe('builder:initialized', {
            total: this.builds.size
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

    async _persistSafely() {
        try {
            await this.persist();
            return true;
        } catch (error) {
            this.metrics.persistenceErrors++;

            this._emitSafe('builder:persistence-error', {
                message: error.message
            });

            return false;
        }
    }

    // =================================================
    // BUILD
    // =================================================

    async build(project = {}) {
        this._assertAvailable();
        this._validateDependencies();

        if (this.builds.size >= this.maxBuilds) {
            throw new Error('Maximum build registry capacity reached');
        }

        if (this.activeBuilds.size >= this.maxConcurrentBuilds) {
            throw new Error('Maximum concurrent build limit reached');
        }

        const source = this._normalizeProject(project);

        const build = {
            id: crypto.randomUUID(),

            name: this._safeString(
                source.name,
                'unknown',
                'name'
            ),

            version: this._safeString(
                source.version,
                '1.0.0',
                'version'
            ),

            status: 'BUILDING',

            startedAt: Date.now(),

            finishedAt: null,

            project: source,

            artifact: null,

            package: null,

            error: null
        };

        if (this.builds.size >= this.maxBuilds) {
            throw new Error('Maximum build registry capacity reached');
        }

        this.builds.set(build.id, build);
        this.activeBuilds.add(build.id);

        this.metrics.builds++;

        this._emitSafe('build:start', this._publicBuild(build));

        let artifactCreated = false;

        try {
            // Artifact creation is the required build output.
            const artifact = await this.artifacts.create(
                this._publicBuild(build)
            );

            if (!artifact || typeof artifact !== 'object') {
                throw new Error(
                    'Artifacts provider returned an invalid result'
                );
            }

            artifactCreated = true;
            build.artifact = this._clone(artifact);

            // Package generation is optional, but if configured,
            // its failure must fail the overall build.
            if (this.packages) {
                const packageResult = await this.packages.create(
                    this._publicBuild(build)
                );

                if (
                    !packageResult ||
                    typeof packageResult !== 'object'
                ) {
                    throw new Error(
                        'Packages provider returned an invalid result'
                    );
                }

                build.package = this._clone(packageResult);
            }

            build.status = 'SUCCESS';
            build.finishedAt = Date.now();

            this.metrics.succeeded++;

            this._emitSafe(
                'build:success',
                this._publicBuild(build)
            );
        } catch (error) {
            build.status = 'FAILED';
            build.error = error?.message || 'Unknown build error';
            build.finishedAt = Date.now();

            this.metrics.failed++;

            // Compensate for an artifact created before a later failure.
            if (
                artifactCreated &&
                build.artifact?.id &&
                typeof this.artifacts.delete === 'function'
            ) {
                try {
                    await this.artifacts.delete(build.artifact.id);
                    build.artifactCompensated = true;
                } catch (cleanupError) {
                    build.artifactCompensationError =
                        cleanupError.message;
                }
            }

            this._emitSafe(
                'build:failed',
                this._publicBuild(build)
            );
        } finally {
            this.activeBuilds.delete(build.id);
        }

        const persisted = await this._persistSafely();

        if (!persisted) {
            build.persistenceWarning =
                'Build result could not be persisted';
        }

        return this._publicBuild(build);
    }

    // =================================================
    // CLEAN
    // =================================================

    async clean(id) {
        this._assertAvailable();

        return this._withLock(`build:${id}`, async () => {
            const build = this.builds.get(id);

            if (!build) {
                return false;
            }

            if (this.activeBuilds.has(id)) {
                throw new Error('Cannot clean an active build');
            }

            if (build.cleanedAt) {
                return true;
            }

            build.cleanedAt = Date.now();

            this.metrics.cleaned++;

            await this._persistSafely();

            this._emitSafe('build:cleaned', {
                id,
                cleanedAt: build.cleanedAt
            });

            return true;
        });
    }

    // =================================================
    // REBUILD
    // =================================================

    async rebuild(id) {
        this._assertAvailable();

        const previous = this.builds.get(id);

        if (!previous) {
            return null;
        }

        if (this.activeBuilds.has(id)) {
            throw new Error('Cannot rebuild an active build');
        }

        // Rebuild from original project metadata, not generated output.
        return this.build(this._clone(previous.project));
    }

    // =================================================
    // GET
    // =================================================

    get(id) {
        return this._publicBuild(this.builds.get(id));
    }

    exists(id) {
        return this.builds.has(id);
    }

    // =================================================
    // LIST
    // =================================================

    list(options = {}) {
        let result = Array.from(this.builds.values());

        if (options.status) {
            result = result.filter(
                build => build.status === options.status
            );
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

        if (options.newestFirst !== false) {
            result.sort((a, b) => b.startedAt - a.startedAt);
        }

        return result.map(build => this._publicBuild(build));
    }

    // =================================================
    // STATUS FILTERS
    // =================================================

    successful() {
        return this.list({
            status: 'SUCCESS'
        });
    }

    failed() {
        return this.list({
            status: 'FAILED'
        });
    }

    // =================================================
    // SEARCH
    // =================================================

    search(keyword) {
        const query = String(keyword || '').trim().toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(build =>
            build.name.toLowerCase().includes(query) ||
            build.id.toLowerCase().includes(query) ||
            build.version.toLowerCase().includes(query)
        );
    }

    // =================================================
    // STATISTICS
    // =================================================

    statistics() {
        return {
            total: this.builds.size,
            active: this.activeBuilds.size,
            ...this.metrics
        };
    }

    // =================================================
    // HEALTH
    // =================================================

    health() {
        return {
            online: !this.destroyed,
            healthy: !this.destroyed,
            service: 'deploy-builder',
            version: this.version,
            initialized: this.initialized,
            builds: this.builds.size,
            activeBuilds: this.activeBuilds.size,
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

        if (
            this.activeBuilds.size > 0 ||
            this.initializing ||
            this.locks.size > 0
        ) {
            throw new Error(
                'Cannot destroy builder while operations are active'
            );
        }

        this.destroyed = true;

        this.removeAllListeners();

        return true;
    }
}

module.exports = Builder;
