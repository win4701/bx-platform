
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY BACKUP MANAGER
Version: 4.2.0
====================================================

Features:
- Provider-backed backup creation
- Verified restore operations
- Real provider export
- Persistent backup registry
- Registry recovery
- Safe metadata handling
- Operation locking
- Failure tracking
- Statistics and health

Node.js 18+
*/

const crypto = require('crypto');
const EventEmitter = require('events');

class Backup extends EventEmitter {
    constructor(options = {}) {
        super();

        this.version = '4.2.0';

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.registry = options.registry || null;
        this.config = options.config || {};

        this.storageKey = options.storageKey || 'deploy.backups';

        this.backups = new Map();
        this.locks = new Map();
        this.activeOperations = new Set();

        this.maxBackups = Number.isSafeInteger(options.maxBackups) &&
            options.maxBackups > 0
            ? options.maxBackups
            : 10000;

        this.metrics = {
            created: 0,
            restored: 0,
            deleted: 0,
            exported: 0,
            failed: 0,
            persistenceErrors: 0
        };

        this.initialized = false;
        this.initializing = null;
        this.destroyed = false;
    }

    // =================================================
    // UTILITIES
    // =================================================

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error('Backup manager has been destroyed');
        }
    }

    _clone(value) {
        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _safeString(value, fallback, field, maxLength = 128) {
        const result = String(value || fallback).trim();

        if (
            !result ||
            result.length > maxLength ||
            /[\u0000-\u001f\u007f]/.test(result)
        ) {
            throw new TypeError(`Invalid backup ${field}`);
        }

        return result;
    }

    _normalizeMetadata(metadata) {
        if (
            !metadata ||
            typeof metadata !== 'object' ||
            Array.isArray(metadata)
        ) {
            throw new TypeError('Backup metadata must be an object');
        }

        let result;

        try {
            result = JSON.parse(JSON.stringify(metadata));
        } catch {
            throw new Error('Backup metadata must be JSON serializable');
        }

        if (!result || typeof result !== 'object') {
            throw new Error('Invalid backup metadata');
        }

        return result;
    }

    _publicBackup(backup) {
        return backup ? this._clone(backup) : null;
    }

    _emitSafe(event, payload) {
        for (const listener of this.rawListeners(event)) {
            try {
                const result = listener.call(this, payload);

                if (result && typeof result.catch === 'function') {
                    result.catch(error => {
                        this._reportListenerError(event, error);
                    });
                }
            } catch (error) {
                this._reportListenerError(event, error);
            }
        }
    }

    _reportListenerError(event, error) {
        for (const listener of this.rawListeners('backup:listener-error')) {
            try {
                const result = listener.call(this, {
                    event,
                    message: error?.message || 'Listener error'
                });

                if (result && typeof result.catch === 'function') {
                    result.catch(() => {});
                }
            } catch {
                // Isolate listener failures.
            }
        }
    }

    _resolveProvider(name) {
        let provider = null;

        if (typeof this.providers?.get === 'function') {
            provider = this.providers.get(name);
        } else if (this.providers && typeof this.providers === 'object') {
            provider = this.providers[name];
        }

        if (!provider) {
            throw new Error(`Backup provider not found: ${name}`);
        }

        return provider;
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

    _assertProviderResult(result, operation) {
        if (
            result === false ||
            result === null ||
            result === undefined
        ) {
            throw new Error(
                `Provider did not confirm ${operation} success`
            );
        }

        if (
            typeof result === 'object' &&
            result.success === false
        ) {
            throw new Error(
                result.error || `Provider ${operation} failed`
            );
        }

        return result;
    }

    _normalizeProviderResult(result) {
        if (!result || typeof result !== 'object') {
            return {};
        }

        // Do not allow provider output to overwrite manager-owned fields.
        const normalized = {};

        for (const key of [
            'size',
            'path',
            'filename',
            'checksum',
            'format',
            'location',
            'providerBackupId',
            'metadata'
        ]) {
            if (result[key] !== undefined) {
                normalized[key] = this._clone(result[key]);
            }
        }

        if (
            normalized.size !== undefined &&
            (
                !Number.isSafeInteger(normalized.size) ||
                normalized.size < 0
            )
        ) {
            throw new Error('Provider returned an invalid backup size');
        }

        if (
            normalized.checksum !== undefined &&
            (
                typeof normalized.checksum !== 'string' ||
                normalized.checksum.length > 256
            )
        ) {
            throw new Error('Provider returned an invalid checksum');
        }

        return normalized;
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
                throw new Error('Invalid stored backup registry');
            }
        }

        if (stored.length > this.maxBackups) {
            throw new Error('Backup registry exceeds maximum capacity');
        }

        const restored = new Map();

        for (const item of stored) {
            if (
                !item ||
                typeof item !== 'object' ||
                typeof item.id !== 'string' ||
                typeof item.name !== 'string' ||
                typeof item.target !== 'string' ||
                typeof item.provider !== 'string' ||
                !['READY', 'FAILED'].includes(item.status)
            ) {
                throw new Error('Invalid backup registry entry');
            }

            if (restored.has(item.id)) {
                throw new Error(`Duplicate backup ID: ${item.id}`);
            }

            restored.set(item.id, this._clone(item));
        }

        this.backups = restored;
        this.initialized = true;

        this._emitSafe('backup:initialized', {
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

    async _persistSafely() {
        try {
            await this.persist();

            if (this.cache) {
                await this.warmCache();
            }

            return true;
        } catch (error) {
            this.metrics.persistenceErrors++;

            this._emitSafe('backup:persistence-error', {
                message: error.message
            });

            return false;
        }
    }

    // =================================================
    // CREATE
    // =================================================

    async create(data = {}) {
        this._assertAvailable();

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new TypeError('Backup data must be an object');
        }

        return this._withLock('backups:create', async () => {
            if (this.backups.size >= this.maxBackups) {
                throw new Error('Maximum backup capacity reached');
            }

            const backup = {
                id: crypto.randomUUID(),

                name: this._safeString(
                    data.name,
                    'Backup',
                    'name'
                ),

                target: this._safeString(
                    data.target,
                    'default',
                    'target'
                ),

                provider: this._safeString(
                    data.provider,
                    'local',
                    'provider'
                ),

                status: 'CREATING',

                size: 0,

                metadata: this._normalizeMetadata(
                    data.metadata || {}
                ),

                createdAt: Date.now(),

                restoredAt: null,

                exportedAt: null,

                error: null
            };

            this.activeOperations.add(backup.id);
            this.backups.set(backup.id, backup);

            this._emitSafe(
                'backup:creating',
                this._publicBackup(backup)
            );

            try {
                const provider = this._resolveProvider(
                    backup.provider
                );

                if (typeof provider.backup !== 'function') {
                    throw new Error(
                        `Provider ${backup.provider} does not implement backup()`
                    );
                }

                const result = await provider.backup(
                    this._publicBackup(backup)
                );

                this._assertProviderResult(result, 'backup');

                Object.assign(
                    backup,
                    this._normalizeProviderResult(result)
                );

                backup.status = 'READY';
                backup.finishedAt = Date.now();

                this.metrics.created++;

                const persisted = await this._persistSafely();

                if (!persisted) {
                    backup.persistenceWarning =
                        'Backup created, but registry persistence failed';
                }

                this._emitSafe(
                    'backup:created',
                    this._publicBackup(backup)
                );

                return this._publicBackup(backup);
            } catch (error) {
                backup.status = 'FAILED';
                backup.error = error?.message || 'Backup failed';
                backup.finishedAt = Date.now();

                this.metrics.failed++;

                await this._persistSafely();

                this._emitSafe(
                    'backup:failed',
                    this._publicBackup(backup)
                );

                return this._publicBackup(backup);
            } finally {
                this.activeOperations.delete(backup.id);
            }
        });
    }

    // =================================================
    // RESTORE
    // =================================================

    async restore(id) {
        this._assertAvailable();

        return this._withLock(`backup:${id}`, async () => {
            const backup = this.backups.get(id);

            if (!backup) {
                return false;
            }

            if (backup.status !== 'READY') {
                throw new Error('Only READY backups can be restored');
            }

            const provider = this._resolveProvider(backup.provider);

            if (typeof provider.restore !== 'function') {
                throw new Error(
                    `Provider ${backup.provider} does not implement restore()`
                );
            }

            this.activeOperations.add(id);

            this._emitSafe('backup:restoring', {
                id,
                target: backup.target
            });

            try {
                const result = await provider.restore(
                    this._publicBackup(backup)
                );

                this._assertProviderResult(result, 'restore');

                backup.restoredAt = Date.now();
                backup.lastRestoreError = null;

                this.metrics.restored++;

                await this._persistSafely();

                this._emitSafe('backup:restored', {
                    id,
                    restoredAt: backup.restoredAt
                });

                return true;
            } catch (error) {
                backup.lastRestoreError =
                    error?.message || 'Restore failed';

                await this._persistSafely();

                this.metrics.failed++;

                this._emitSafe('backup:restore-failed', {
                    id,
                    message: backup.lastRestoreError
                });

                throw error;
            } finally {
                this.activeOperations.delete(id);
            }
        });
    }

    // =================================================
    // EXPORT
    // =================================================

    async export(id, destination) {
        this._assertAvailable();

        if (
            typeof destination !== 'string' ||
            !destination.trim()
        ) {
            throw new TypeError('Export destination is required');
        }

        return this._withLock(`backup:${id}`, async () => {
            const backup = this.backups.get(id);

            if (!backup) {
                return null;
            }

            if (backup.status !== 'READY') {
                throw new Error('Only READY backups can be exported');
            }

            const provider = this._resolveProvider(backup.provider);

            if (typeof provider.export !== 'function') {
                throw new Error(
                    `Provider ${backup.provider} does not implement export()`
                );
            }

            this.activeOperations.add(id);

            try {
                const result = await provider.export(
                    this._publicBackup(backup),
                    destination
                );

                this._assertProviderResult(result, 'export');

                const exportedPath =
                    typeof result === 'string'
                        ? result
                        : result?.destination || result?.path || destination;

                backup.exportedTo = exportedPath;
                backup.exportedAt = Date.now();

                this.metrics.exported++;

                await this._persistSafely();

                this._emitSafe('backup:exported', {
                    id,
                    destination: exportedPath
                });

                return exportedPath;
            } catch (error) {
                this.metrics.failed++;

                this._emitSafe('backup:export-failed', {
                    id,
                    message: error.message
                });

                throw error;
            } finally {
                this.activeOperations.delete(id);
            }
        });
    }

    // =================================================
    // DELETE
    // =================================================

    async delete(id) {
        this._assertAvailable();

        return this._withLock(`backup:${id}`, async () => {
            const backup = this.backups.get(id);

            if (!backup) {
                return false;
            }

            if (this.activeOperations.has(id)) {
                throw new Error('Cannot delete an active backup');
            }

            this.backups.delete(id);

            const persisted = await this._persistSafely();

            if (!persisted && this.storage) {
                this.backups.set(id, backup);

                throw new Error(
                    'Backup registry persistence failed; deletion was rolled back'
                );
            }

            this.metrics.deleted++;

            this._emitSafe('backup:deleted', {
                id
            });

            return true;
        });
    }

    // =================================================
    // GET / EXISTS
    // =================================================

    get(id) {
        return this._publicBackup(this.backups.get(id));
    }

    exists(id) {
        return this.backups.has(id);
    }

    // =================================================
    // LIST
    // =================================================

    list(options = {}) {
        let result = Array.from(this.backups.values());

        if (options.status) {
            result = result.filter(
                backup => backup.status === options.status
            );
        }

        if (options.target) {
            result = result.filter(
                backup => backup.target === options.target
            );
        }

        if (options.provider) {
            result = result.filter(
                backup => backup.provider === options.provider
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

        return result.map(backup => this._publicBackup(backup));
    }

    // =================================================
    // SEARCH
    // =================================================

    search(keyword) {
        const query = String(keyword || '').trim().toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(backup =>
            backup.name.toLowerCase().includes(query) ||
            backup.target.toLowerCase().includes(query) ||
            backup.provider.toLowerCase().includes(query) ||
            backup.id.toLowerCase().includes(query)
        );
    }

    // =================================================
    // STATISTICS
    // =================================================

    statistics() {
        return {
            total: this.backups.size,
            active: this.activeOperations.size,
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
            service: 'deploy-backup',
            version: this.version,
            initialized: this.initialized,
            backups: this.backups.size,
            activeOperations: this.activeOperations.size,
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
            this.activeOperations.size > 0 ||
            this.initializing ||
            this.locks.size > 0
        ) {
            throw new Error(
                'Cannot destroy backup manager while operations are active'
            );
        }

        this.destroyed = true;
        this.removeAllListeners();

        return true;
    }
}

module.exports = Backup;
