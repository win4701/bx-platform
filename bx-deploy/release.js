
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY RELEASE MANAGER
Version: 4.2.0
====================================================

Features:
- Strict release validation
- Controlled release lifecycle
- Package and artifact reference validation
- Serialized mutations
- Persistence recovery
- Registry integration
- Immutable public snapshots
- Bounded release history
- Metrics and health reporting

Important:
- Registry operations are external side effects.
- Cross-manager transactions require reconciliation.
====================================================
*/

const crypto = require('crypto');

const STATUSES = Object.freeze({
    CREATED: 'CREATED',
    PUBLISHED: 'PUBLISHED',
    ARCHIVED: 'ARCHIVED',
    ROLLED_BACK: 'ROLLED_BACK'
});

const ALLOWED_TRANSITIONS = Object.freeze({
    CREATED: ['PUBLISHED', 'ARCHIVED'],
    PUBLISHED: ['ARCHIVED', 'ROLLED_BACK'],
    ARCHIVED: [],
    ROLLED_BACK: []
});

const STORAGE_KEY = 'deploy.releases';

class ReleaseManager {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.packages = options.packages || null;
        this.artifacts = options.artifacts || null;
        this.registry = options.registry || null;

        this.config = {
            maxReleases: 10000,
            maxNameLength: 120,
            maxVersionLength: 64,
            maxNotesLength: 10000,
            ...options.config
        };

        this.releases = new Map();

        this.metrics = {
            created: 0,
            published: 0,
            archived: 0,
            rolledBack: 0
        };

        this.mutationQueue = Promise.resolve();
        this.initialized = false;
        this.destroyed = false;
    }

    // ================================================
    // INTERNAL HELPERS
    // ================================================

    _assertActive() {
        if (this.destroyed) {
            throw new Error('ReleaseManager has been destroyed');
        }
    }

    _clone(value) {
        if (value === undefined || value === null) {
            return value;
        }

        return structuredClone(value);
    }

    _snapshot() {
        return {
            releases: Array.from(
                this.releases.values(),
                release => this._clone(release)
            ),
            metrics: { ...this.metrics }
        };
    }

    _restore(snapshot) {
        this.releases = new Map(
            snapshot.releases.map(release => [
                release.id,
                this._clone(release)
            ])
        );

        this.metrics = { ...snapshot.metrics };
    }

    _serialize() {
        return {
            version: '4.2.0',
            releases: this.list(),
            metrics: { ...this.metrics },
            updatedAt: Date.now()
        };
    }

    _withMutation(operation) {
        const execute = this.mutationQueue.then(async () => {
            this._assertActive();
            return operation();
        });

        this.mutationQueue = execute.catch(() => {});

        return execute;
    }

    async _persistSnapshot() {
        if (!this.storage) {
            return false;
        }

        await this.storage.set(
            STORAGE_KEY,
            this._serialize()
        );

        return true;
    }

    async _persistCache() {
        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            STORAGE_KEY,
            this._serialize()
        );

        return true;
    }

    async _commit(operation) {
        const previous = this._snapshot();

        try {
            const result = await operation();

            await this._persistSnapshot();

            // Cache is best-effort; durable storage is authoritative.
            try {
                await this._persistCache();
            } catch (error) {
                this._emitPersistenceError(error, 'cache');
            }

            return result;
        } catch (error) {
            this._restore(previous);
            throw error;
        }
    }

    _emitPersistenceError(error, target) {
        if (typeof this.config.onError === 'function') {
            try {
                this.config.onError({
                    component: 'ReleaseManager',
                    target,
                    message: error.message,
                    timestamp: Date.now()
                });
            } catch (_) {
                // Error reporting must not break manager operations.
            }
        }
    }

    _validateString(value, field, maxLength, required = true) {
        if (typeof value !== 'string') {
            if (!required && value == null) {
                return '';
            }

            throw new TypeError(`${field} must be a string`);
        }

        const normalized = value.trim();

        if (required && !normalized) {
            throw new Error(`${field} is required`);
        }

        if (normalized.length > maxLength) {
            throw new Error(`${field} exceeds maximum length`);
        }

        return normalized;
    }

    _validateId(id) {
        if (typeof id !== 'string' || !id.trim()) {
            throw new TypeError('Release ID must be a non-empty string');
        }

        return id.trim();
    }

    _validateReleaseData(data = {}) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new TypeError('Release data must be an object');
        }

        const version = this._validateString(
            data.version === undefined ? '1.0.0' : data.version,
            'version',
            this.config.maxVersionLength
        );

        const name = this._validateString(
            data.name === undefined ? 'Release' : data.name,
            'name',
            this.config.maxNameLength
        );

        const notes = this._validateString(
            data.notes === undefined ? '' : data.notes,
            'notes',
            this.config.maxNotesLength,
            false
        );

        const packageId = data.packageId ?? null;
        const artifactId = data.artifactId ?? null;

        if (packageId !== null &&
            (typeof packageId !== 'string' || !packageId.trim())) {
            throw new TypeError('packageId must be a non-empty string or null');
        }

        if (artifactId !== null &&
            (typeof artifactId !== 'string' || !artifactId.trim())) {
            throw new TypeError('artifactId must be a non-empty string or null');
        }

        return {
            version,
            name,
            notes,
            packageId: packageId ? packageId.trim() : null,
            artifactId: artifactId ? artifactId.trim() : null
        };
    }

    _validateRestoredRelease(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('Invalid stored release record');
        }

        const id = this._validateId(item.id);
        const data = this._validateReleaseData(item);

        if (!Object.values(STATUSES).includes(item.status)) {
            throw new Error(`Invalid release status: ${item.status}`);
        }

        if (!Number.isFinite(item.createdAt) || item.createdAt <= 0) {
            throw new Error(`Invalid createdAt for release ${id}`);
        }

        const release = {
            id,
            ...data,
            status: item.status,
            createdAt: item.createdAt
        };

        for (const field of [
            'publishedAt',
            'archivedAt',
            'rollbackAt'
        ]) {
            if (item[field] !== undefined) {
                if (!Number.isFinite(item[field]) || item[field] <= 0) {
                    throw new Error(`Invalid ${field} for release ${id}`);
                }

                release[field] = item[field];
            }
        }

        return release;
    }

    _assertTransition(release, nextStatus) {
        const allowed = ALLOWED_TRANSITIONS[release.status] || [];

        if (!allowed.includes(nextStatus)) {
            throw new Error(
                `Invalid release transition: ${release.status} -> ${nextStatus}`
            );
        }
    }

    async _assertReferenceExists(manager, id, label) {
        if (!id || !manager) {
            return;
        }

        if (typeof manager.exists === 'function') {
            const exists = await manager.exists(id);

            if (!exists) {
                throw new Error(`${label} not found: ${id}`);
            }

            return;
        }

        if (typeof manager.get === 'function') {
            const record = await manager.get(id);

            if (!record) {
                throw new Error(`${label} not found: ${id}`);
            }

            return;
        }

        throw new Error(
            `${label} manager does not expose exists() or get()`
        );
    }

    _requireRegistry() {
        if (!this.registry ||
            typeof this.registry.register !== 'function') {
            throw new Error(
                'Registry integration is required to publish a release'
            );
        }
    }

    // ================================================
    // INITIALIZATION / RECOVERY
    // ================================================

    async initialize(options = {}) {
        return this._withMutation(async () => {
            if (this.initialized && !options.force) {
                return this.health();
            }

            const previous = this._snapshot();

            try {
                if (!this.storage ||
                    typeof this.storage.get !== 'function') {
                    this.initialized = true;
                    return this.health();
                }

                const stored = await this.storage.get(STORAGE_KEY);

                const items = Array.isArray(stored)
                    ? stored
                    : stored?.releases;

                const restored = new Map();

                for (const item of (items || [])) {
                    const release = this._validateRestoredRelease(item);

                    if (restored.has(release.id)) {
                        throw new Error(
                            `Duplicate release ID: ${release.id}`
                        );
                    }

                    restored.set(release.id, release);
                }

                if (restored.size > this.config.maxReleases) {
                    throw new Error('Stored release limit exceeded');
                }

                this.releases = restored;

                if (stored?.metrics &&
                    typeof stored.metrics === 'object') {
                    for (const key of Object.keys(this.metrics)) {
                        const value = stored.metrics[key];

                        this.metrics[key] =
                            Number.isSafeInteger(value) && value >= 0
                                ? value
                                : 0;
                    }
                } else {
                    this._recalculateMetrics();
                }

                this.initialized = true;

                try {
                    await this._persistCache();
                } catch (error) {
                    this._emitPersistenceError(error, 'cache');
                }

                return this.health();
            } catch (error) {
                this._restore(previous);
                this.initialized = false;
                throw error;
            }
        });
    }

    _recalculateMetrics() {
        this.metrics = {
            created: this.releases.size,
            published: 0,
            archived: 0,
            rolledBack: 0
        };

        for (const release of this.releases.values()) {
            if (release.publishedAt) {
                this.metrics.published++;
            }

            if (release.archivedAt) {
                this.metrics.archived++;
            }

            if (release.rollbackAt) {
                this.metrics.rolledBack++;
            }
        }
    }

    // ================================================
    // CREATE
    // ================================================

    async create(data = {}) {
        return this._withMutation(async () => {
            const validated = this._validateReleaseData(data);

            await this._assertReferenceExists(
                this.packages,
                validated.packageId,
                'Package'
            );

            await this._assertReferenceExists(
                this.artifacts,
                validated.artifactId,
                'Artifact'
            );

            if (this.releases.size >= this.config.maxReleases) {
                throw new Error('Maximum release limit reached');
            }

            return this._commit(async () => {
                const release = {
                    id: crypto.randomUUID(),
                    ...validated,
                    status: STATUSES.CREATED,
                    createdAt: Date.now()
                };

                this.releases.set(release.id, release);
                this.metrics.created++;

                return this._clone(release);
            });
        });
    }

    // ================================================
    // PUBLISH
    // ================================================

    async publish(id) {
        return this._withMutation(async () => {
            id = this._validateId(id);

            const current = this.releases.get(id);

            if (!current) {
                return null;
            }

            this._assertTransition(current, STATUSES.PUBLISHED);
            this._requireRegistry();

            await this._assertReferenceExists(
                this.packages,
                current.packageId,
                'Package'
            );

            await this._assertReferenceExists(
                this.artifacts,
                current.artifactId,
                'Artifact'
            );

            const previous = this._snapshot();

            try {
                const release = {
                    ...current,
                    status: STATUSES.PUBLISHED,
                    publishedAt: Date.now()
                };

                /*
                 * Registry.register() is an external side effect.
                 * Its exact behavior and persistence contract must
                 * be checked against the actual Registry implementation.
                 */
                const registryResult = await this.registry.register({
                    ...this._clone(release),
                    type: 'release'
                });

                if (registryResult === null ||
                    registryResult === false) {
                    throw new Error('Registry rejected release registration');
                }

                this.releases.set(id, release);
                this.metrics.published++;

                await this._persistSnapshot();

                try {
                    await this._persistCache();
                } catch (error) {
                    this._emitPersistenceError(error, 'cache');
                }

                return this._clone(release);
            } catch (error) {
                this._restore(previous);

                /*
                 * We intentionally do not blindly remove the registry
                 * record here. A failed registry call may have partially
                 * succeeded, and remove() could delete an existing record.
                 * Reconciliation must inspect the registry by release ID.
                 */
                throw error;
            }
        });
    }

    // ================================================
    // ARCHIVE
    // ================================================

    async archive(id) {
        return this._withMutation(async () => {
            id = this._validateId(id);

            const current = this.releases.get(id);

            if (!current) {
                return null;
            }

            this._assertTransition(current, STATUSES.ARCHIVED);

            return this._commit(async () => {
                const release = {
                    ...current,
                    status: STATUSES.ARCHIVED,
                    archivedAt: Date.now()
                };

                this.releases.set(id, release);
                this.metrics.archived++;

                return this._clone(release);
            });
        });
    }

    // ================================================
    // ROLLBACK
    // ================================================

    async rollback(id) {
        return this._withMutation(async () => {
            id = this._validateId(id);

            const current = this.releases.get(id);

            if (!current) {
                return null;
            }

            this._assertTransition(current, STATUSES.ROLLED_BACK);

            return this._commit(async () => {
                const release = {
                    ...current,
                    status: STATUSES.ROLLED_BACK,
                    rollbackAt: Date.now()
                };

                this.releases.set(id, release);
                this.metrics.rolledBack++;

                return this._clone(release);
            });
        });
    }

    // ================================================
    // GET
    // ================================================

    get(id) {
        if (typeof id !== 'string') {
            return null;
        }

        const release = this.releases.get(id);

        return release ? this._clone(release) : null;
    }

    // ================================================
    // EXISTS
    // ================================================

    exists(id) {
        return typeof id === 'string' && this.releases.has(id);
    }

    // ================================================
    // LIST
    // ================================================

    list(options = {}) {
        let releases = Array.from(
            this.releases.values(),
            release => this._clone(release)
        );

        if (options.status) {
            if (!Object.values(STATUSES).includes(options.status)) {
                throw new Error('Invalid release status filter');
            }

            releases = releases.filter(
                release => release.status === options.status
            );
        }

        releases.sort((a, b) => b.createdAt - a.createdAt);

        if (options.limit !== undefined) {
            const limit = Number(options.limit);

            if (!Number.isSafeInteger(limit) || limit < 0) {
                throw new Error('limit must be a non-negative integer');
            }

            releases = releases.slice(0, limit);
        }

        return releases;
    }

    // ================================================
    // LATEST
    // ================================================

    latest() {
        const releases = this.list({ limit: 1 });
        return releases[0] || null;
    }

    // ================================================
    // SEARCH
    // ================================================

    search(keyword = '') {
        const normalized = String(keyword).trim().toLowerCase();

        if (!normalized) {
            return this.list();
        }

        return this.list().filter(release =>
            release.version.toLowerCase().includes(normalized) ||
            release.name.toLowerCase().includes(normalized) ||
            release.notes.toLowerCase().includes(normalized) ||
            release.id.toLowerCase().includes(normalized)
        );
    }

    // ================================================
    // STORAGE
    // ================================================

    async persist() {
        return this._withMutation(async () => {
            return this._persistSnapshot();
        });
    }

    // ================================================
    // CACHE
    // ================================================

    async warmCache() {
        return this._withMutation(async () => {
            return this._persistCache();
        });
    }

    // ================================================
    // STATISTICS
    // ================================================

    statistics() {
        const statusCounts = {
            CREATED: 0,
            PUBLISHED: 0,
            ARCHIVED: 0,
            ROLLED_BACK: 0
        };

        for (const release of this.releases.values()) {
            statusCounts[release.status]++;
        }

        return {
            total: this.releases.size,
            created: this.metrics.created,
            published: this.metrics.published,
            archived: this.metrics.archived,
            rolledBack: this.metrics.rolledBack,
            statusCounts
        };
    }

    // ================================================
    // HEALTH
    // ================================================

    health() {
        return {
            online: !this.destroyed,
            initialized: this.initialized,
            service: 'deploy-release',
            version: '4.2.0',
            releases: this.releases.size,
            storage: Boolean(this.storage),
            cache: Boolean(this.cache),
            registry: Boolean(this.registry),
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // ================================================
    // DESTROY
    // ================================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        await this.mutationQueue;

        this.destroyed = true;

        return true;
    }
}

ReleaseManager.STATUSES = STATUSES;

module.exports = ReleaseManager;
