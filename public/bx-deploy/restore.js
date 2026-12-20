
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY RESTORE MANAGER
Version: 4.2.0
====================================================

Features:
- Strict restore validation
- Fail-closed provider execution
- Per-restore operation locking
- Safe cancellation semantics
- Retry support
- Persistence and recovery
- Registry synchronization
- Bounded history
- Metrics and health reporting

IMPORTANT:
- Cancellation is cooperative.
- Provider must implement restore().
- A restore operation is not reversible automatically.
====================================================
*/

const crypto = require('crypto');

const STATUSES = Object.freeze({
    RESTORING: 'RESTORING',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
    CANCEL_REQUESTED: 'CANCEL_REQUESTED',
    CANCELLED: 'CANCELLED'
});

const TERMINAL_STATUSES = new Set([
    STATUSES.COMPLETED,
    STATUSES.FAILED,
    STATUSES.CANCELLED
]);

const STORAGE_KEY = 'deploy.restores';

class Restore {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.registry = options.registry || null;

        this.config = {
            maxRestores: 10000,
            maxTargetLength: 256,
            maxProviderLength: 64,
            maxBackupIdLength: 256,
            maxMetadataBytes: 65536,
            ...options.config
        };

        this.restores = new Map();
        this.activeOperations = new Map();
        this.cancelRequests = new Set();

        this.metrics = {
            created: 0,
            completed: 0,
            failed: 0,
            cancelled: 0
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
            throw new Error('Restore manager has been destroyed');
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
            restores: Array.from(
                this.restores.values(),
                item => this._clone(item)
            ),
            metrics: { ...this.metrics }
        };
    }

    _restoreSnapshot(snapshot) {
        this.restores = new Map(
            snapshot.restores.map(item => [
                item.id,
                this._clone(item)
            ])
        );

        this.metrics = { ...snapshot.metrics };
    }

    _withMutation(operation) {
        const execute = this.mutationQueue.then(async () => {
            this._assertActive();
            return operation();
        });

        this.mutationQueue = execute.catch(() => {});

        return execute;
    }

    _serialize() {
        return {
            version: '4.2.0',
            restores: this.list(),
            metrics: { ...this.metrics },
            updatedAt: Date.now()
        };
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

            try {
                await this._persistCache();
            } catch (error) {
                this._reportError(error, 'cache');
            }

            return result;
        } catch (error) {
            this._restoreSnapshot(previous);
            throw error;
        }
    }

    _reportError(error, target) {
        if (typeof this.config.onError !== 'function') {
            return;
        }

        try {
            this.config.onError({
                component: 'Restore',
                target,
                message: error.message,
                timestamp: Date.now()
            });
        } catch (_) {
            // Reporting errors must not interrupt restore operations.
        }
    }

    _validateString(value, field, maxLength) {
        if (typeof value !== 'string') {
            throw new TypeError(`${field} must be a string`);
        }

        const normalized = value.trim();

        if (!normalized) {
            throw new Error(`${field} is required`);
        }

        if (normalized.length > maxLength) {
            throw new Error(`${field} exceeds maximum length`);
        }

        return normalized;
    }

    _validateMetadata(metadata = {}) {
        if (
            metadata === null ||
            typeof metadata !== 'object' ||
            Array.isArray(metadata)
        ) {
            throw new TypeError('metadata must be an object');
        }

        const cloned = this._clone(metadata);

        let serialized;

        try {
            serialized = JSON.stringify(cloned);
        } catch (_) {
            throw new Error('metadata must be JSON serializable');
        }

        if (serialized === undefined) {
            throw new Error('metadata must be JSON serializable');
        }

        if (
            Buffer.byteLength(serialized, 'utf8') >
            this.config.maxMetadataBytes
        ) {
            throw new Error('metadata exceeds maximum size');
        }

        return cloned;
    }

    _validateInput(data = {}) {
        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new TypeError('Restore data must be an object');
        }

        const backupId = this._validateString(
            data.backupId,
            'backupId',
            this.config.maxBackupIdLength
        );

        const target = this._validateString(
            data.target === undefined ? 'default' : data.target,
            'target',
            this.config.maxTargetLength
        );

        const provider = this._validateString(
            data.provider === undefined ? 'local' : data.provider,
            'provider',
            this.config.maxProviderLength
        );

        return {
            backupId,
            target,
            provider,
            metadata: this._validateMetadata(
                data.metadata === undefined ? {} : data.metadata
            )
        };
    }

    _validateRestoredRecord(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('Invalid restore record');
        }

        const id = this._validateString(
            item.id,
            'restore.id',
            256
        );

        if (!Object.values(STATUSES).includes(item.status)) {
            throw new Error(`Invalid restore status for ${id}`);
        }

        const input = this._validateInput(item);

        if (
            !Number.isFinite(item.createdAt) ||
            item.createdAt <= 0
        ) {
            throw new Error(`Invalid createdAt for ${id}`);
        }

        const record = {
            id,
            ...input,
            status: item.status,
            createdAt: item.createdAt
        };

        for (const field of [
            'finishedAt',
            'cancelledAt'
        ]) {
            if (item[field] !== undefined) {
                if (
                    !Number.isFinite(item[field]) ||
                    item[field] <= 0
                ) {
                    throw new Error(`Invalid ${field} for ${id}`);
                }

                record[field] = item[field];
            }
        }

        if (item.result !== undefined) {
            record.result = this._clone(item.result);
        }

        if (item.error !== undefined) {
            record.error = String(item.error).slice(0, 2000);
        }

        if (item.registrySync !== undefined) {
            record.registrySync = this._clone(item.registrySync);
        }

        if (item.cancelReason !== undefined) {
            record.cancelReason = String(item.cancelReason).slice(0, 500);
        }

        return record;
    }

    _getProvider(name) {
        if (!this.providers || typeof this.providers.get !== 'function') {
            throw new Error('Provider registry is unavailable');
        }

        const provider = this.providers.get(name);

        if (!provider) {
            throw new Error(`Provider not found: ${name}`);
        }

        if (typeof provider.restore !== 'function') {
            throw new Error(
                `Provider ${name} does not implement restore()`
            );
        }

        return provider;
    }

    _assertProviderResult(result) {
        if (
            !result ||
            typeof result !== 'object' ||
            result.success !== true
        ) {
            throw new Error(
                result && typeof result.error === 'string'
                    ? result.error
                    : 'Provider did not confirm successful restoration'
            );
        }

        return this._clone(result);
    }

    _recalculateMetrics() {
        this.metrics = {
            created: this.restores.size,
            completed: 0,
            failed: 0,
            cancelled: 0
        };

        for (const item of this.restores.values()) {
            if (item.status === STATUSES.COMPLETED) {
                this.metrics.completed++;
            } else if (item.status === STATUSES.FAILED) {
                this.metrics.failed++;
            } else if (item.status === STATUSES.CANCELLED) {
                this.metrics.cancelled++;
            }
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
                if (!this.storage || typeof this.storage.get !== 'function') {
                    this.initialized = true;
                    return this.health();
                }

                const stored = await this.storage.get(STORAGE_KEY);

                const items = Array.isArray(stored)
                    ? stored
                    : stored?.restores;

                const restored = new Map();

                for (const item of items || []) {
                    const record = this._validateRestoredRecord(item);

                    if (restored.has(record.id)) {
                        throw new Error(
                            `Duplicate restore ID: ${record.id}`
                        );
                    }

                    /*
                     * A process restart cannot prove that an interrupted
                     * provider operation stopped. Do not automatically
                     * mark it COMPLETED or restart it.
                     */
                    if (
                        record.status === STATUSES.RESTORING ||
                        record.status === STATUSES.CANCEL_REQUESTED
                    ) {
                        record.status = STATUSES.FAILED;
                        record.finishedAt = Date.now();
                        record.error =
                            'Interrupted by process restart; manual reconciliation required';
                    }

                    restored.set(record.id, record);
                }

                if (restored.size > this.config.maxRestores) {
                    throw new Error('Stored restore limit exceeded');
                }

                this.restores = restored;

                if (stored?.metrics && typeof stored.metrics === 'object') {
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

                // Persist recovered interrupted operations.
                await this._persistSnapshot();

                try {
                    await this._persistCache();
                } catch (error) {
                    this._reportError(error, 'cache');
                }

                return this.health();
            } catch (error) {
                this._restoreSnapshot(previous);
                this.initialized = false;
                throw error;
            }
        });
    }

    // ================================================
    // RESTORE
    // ================================================

    async restore(data = {}) {
        const input = this._validateInput(data);

        const id = crypto.randomUUID();

        const record = {
            id,
            ...input,
            status: STATUSES.RESTORING,
            createdAt: Date.now()
        };

        await this._withMutation(async () => {
            if (this.restores.size >= this.config.maxRestores) {
                throw new Error('Maximum restore history reached');
            }

            await this._commit(async () => {
                this.restores.set(id, record);
                this.metrics.created++;
            });
        });

        const controller = new AbortController();

        this.activeOperations.set(id, controller);

        try {
            const provider = this._getProvider(input.provider);

            const providerResult = await provider.restore({
                ...this._clone(record),
                signal: controller.signal
            });

            const result = this._assertProviderResult(providerResult);

            if (this.cancelRequests.has(id)) {
                await this._finishCancelled(
                    id,
                    'Cancellation requested during provider operation',
                    result
                );

                return this.get(id);
            }

            await this._finishCompleted(id, result);

            return this.get(id);

        } catch (error) {
            const cancelled = this.cancelRequests.has(id);

            if (cancelled) {
                await this._finishCancelled(
                    id,
                    error.message
                );
            } else {
                await this._finishFailed(id, error);
            }

            return this.get(id);

        } finally {
            this.activeOperations.delete(id);
            this.cancelRequests.delete(id);
        }
    }

    async _finishCompleted(id, result) {
        return this._withMutation(async () => {
            const current = this.restores.get(id);

            if (!current) {
                throw new Error('Restore record disappeared');
            }

            if (current.status !== STATUSES.RESTORING &&
                current.status !== STATUSES.CANCEL_REQUESTED) {
                throw new Error('Restore is no longer active');
            }

            const previous = this._snapshot();

            try {
                const updated = {
                    ...current,
                    status: STATUSES.COMPLETED,
                    result: this._clone(result),
                    finishedAt: Date.now()
                };

                this.restores.set(id, updated);
                this.metrics.completed++;

                await this._persistSnapshot();

                try {
                    await this._persistCache();
                } catch (error) {
                    this._reportError(error, 'cache');
                }

                await this._syncRegistry(updated);

                return this._clone(updated);

            } catch (error) {
                /*
                 * Provider restoration may already have succeeded.
                 * Keep the successful in-memory result rather than
                 * falsely claiming that the external operation failed.
                 */
                if (this.restores.get(id)?.status === STATUSES.COMPLETED) {
                    const currentRecord = this.restores.get(id);

                    currentRecord.registrySync = {
                        success: false,
                        error: error.message,
                        timestamp: Date.now()
                    };

                    this._reportError(error, 'completion-persistence');
                    return this._clone(currentRecord);
                }

                this._restoreSnapshot(previous);
                throw error;
            }
        });
    }

    async _syncRegistry(record) {
        if (!this.registry || typeof this.registry.update !== 'function') {
            record.registrySync = {
                success: false,
                error: 'Registry update() is unavailable',
                timestamp: Date.now()
            };

            return false;
        }

        try {
            const result = await this.registry.update(
                record.target,
                {
                    restored: true,
                    restoredAt: record.finishedAt,
                    restoreId: record.id
                }
            );

            if (result === false || result === null) {
                throw new Error('Registry rejected restore update');
            }

            record.registrySync = {
                success: true,
                timestamp: Date.now()
            };

            return true;

        } catch (error) {
            record.registrySync = {
                success: false,
                error: error.message,
                timestamp: Date.now()
            };

            this._reportError(error, 'registry');
            return false;
        }
    }

    async _finishFailed(id, error) {
        return this._withMutation(async () => {
            const current = this.restores.get(id);

            if (!current || TERMINAL_STATUSES.has(current.status)) {
                return null;
            }

            return this._commit(async () => {
                const updated = {
                    ...current,
                    status: STATUSES.FAILED,
                    error: String(error?.message || error).slice(0, 2000),
                    finishedAt: Date.now()
                };

                this.restores.set(id, updated);
                this.metrics.failed++;

                return this._clone(updated);
            });
        });
    }

    async _finishCancelled(id, reason, result) {
        return this._withMutation(async () => {
            const current = this.restores.get(id);

            if (!current || TERMINAL_STATUSES.has(current.status)) {
                return null;
            }

            return this._commit(async () => {
                const updated = {
                    ...current,
                    status: STATUSES.CANCELLED,
                    cancelReason: String(reason || 'Cancellation requested')
                        .slice(0, 500),
                    cancelledAt: Date.now(),
                    finishedAt: Date.now()
                };

                if (result !== undefined) {
                    updated.result = this._clone(result);
                }

                this.restores.set(id, updated);
                this.metrics.cancelled++;

                return this._clone(updated);
            });
        });
    }

    // ================================================
    // CANCEL
    // ================================================

    async cancel(id) {
        id = this._validateString(id, 'id', 256);

        return this._withMutation(async () => {
            const current = this.restores.get(id);

            if (!current || TERMINAL_STATUSES.has(current.status)) {
                return false;
            }

            const controller = this.activeOperations.get(id);

            if (!controller) {
                return false;
            }

            this.cancelRequests.add(id);

            const previous = this._snapshot();

            try {
                current.status = STATUSES.CANCEL_REQUESTED;
                current.cancelRequestedAt = Date.now();

                controller.abort();

                await this._persistSnapshot();

                try {
                    await this._persistCache();
                } catch (error) {
                    this._reportError(error, 'cache');
                }

                return true;

            } catch (error) {
                this._restoreSnapshot(previous);
                this.cancelRequests.delete(id);
                throw error;
            }
        });
    }

    // ================================================
    // RETRY
    // ================================================

    async retry(id) {
        id = this._validateString(id, 'id', 256);

        const previous = this.get(id);

        if (!previous) {
            return null;
        }

        if (
            previous.status !== STATUSES.FAILED &&
            previous.status !== STATUSES.CANCELLED
        ) {
            throw new Error(
                'Only failed or cancelled restores can be retried'
            );
        }

        return this.restore({
            backupId: previous.backupId,
            provider: previous.provider,
            target: previous.target,
            metadata: previous.metadata
        });
    }

    // ================================================
    // GET
    // ================================================

    get(id) {
        if (typeof id !== 'string') {
            return null;
        }

        const record = this.restores.get(id);

        return record ? this._clone(record) : null;
    }

    // ================================================
    // EXISTS
    // ================================================

    exists(id) {
        return typeof id === 'string' && this.restores.has(id);
    }

    // ================================================
    // LIST
    // ================================================

    list(options = {}) {
        let records = Array.from(
            this.restores.values(),
            item => this._clone(item)
        );

        if (options.status) {
            if (!Object.values(STATUSES).includes(options.status)) {
                throw new Error('Invalid restore status filter');
            }

            records = records.filter(
                item => item.status === options.status
            );
        }

        if (options.target) {
            records = records.filter(
                item => item.target === options.target
            );
        }

        if (options.provider) {
            records = records.filter(
                item => item.provider === options.provider
            );
        }

        records.sort((a, b) => b.createdAt - a.createdAt);

        if (options.limit !== undefined) {
            const limit = Number(options.limit);

            if (!Number.isSafeInteger(limit) || limit < 0) {
                throw new Error('limit must be a non-negative integer');
            }

            records = records.slice(0, limit);
        }

        return records;
    }

    // ================================================
    // COMPLETED
    // ================================================

    completed() {
        return this.list({ status: STATUSES.COMPLETED });
    }

    // ================================================
    // FAILED
    // ================================================

    failed() {
        return this.list({ status: STATUSES.FAILED });
    }

    // ================================================
    // SEARCH
    // ================================================

    search(keyword = '') {
        const normalized = String(keyword).trim().toLowerCase();

        if (!normalized) {
            return this.list();
        }

        return this.list().filter(item =>
            item.id.toLowerCase().includes(normalized) ||
            item.target.toLowerCase().includes(normalized) ||
            item.provider.toLowerCase().includes(normalized) ||
            item.backupId.toLowerCase().includes(normalized)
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
            RESTORING: 0,
            COMPLETED: 0,
            FAILED: 0,
            CANCEL_REQUESTED: 0,
            CANCELLED: 0
        };

        for (const item of this.restores.values()) {
            statusCounts[item.status]++;
        }

        return {
            total: this.restores.size,
            ...this.metrics,
            active: this.activeOperations.size,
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
            service: 'deploy-restore',
            version: '4.2.0',
            restores: this.restores.size,
            activeOperations: this.activeOperations.size,
            storage: Boolean(this.storage),
            cache: Boolean(this.cache),
            providerRegistry: Boolean(this.providers),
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

        for (const controller of this.activeOperations.values()) {
            controller.abort();
        }

        await this.mutationQueue;

        this.destroyed = true;

        return true;
    }
}

Restore.STATUSES = STATUSES;

module.exports = Restore;
