
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY ROLLBACK MANAGER
Version: 4.2.0
====================================================

Features:
- Strict rollback validation
- Fail-closed provider execution
- Controlled lifecycle transitions
- Per-operation cancellation
- Serialized state mutations
- Persistence and recovery
- Registry synchronization tracking
- Retry support
- Bounded rollback history

IMPORTANT:
A rollback may change external infrastructure.
Local persistence cannot make external operations atomic.
====================================================
*/

const crypto = require('crypto');

const STATUSES = Object.freeze({
    CREATED: 'CREATED',
    RUNNING: 'RUNNING',
    CANCEL_REQUESTED: 'CANCEL_REQUESTED',
    SUCCESS: 'SUCCESS',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED'
});

const TERMINAL_STATUSES = new Set([
    STATUSES.SUCCESS,
    STATUSES.FAILED,
    STATUSES.CANCELLED
]);

const STORAGE_KEY = 'deploy.rollbacks';

class Rollback {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.registry = options.registry || null;
        this.providers = options.providers || null;

        this.config = {
            maxRollbacks: 10000,
            maxDeploymentIdLength: 256,
            maxProviderLength: 64,
            maxTargetLength: 256,
            maxReasonLength: 2000,
            maxMetadataBytes: 65536,
            ...options.config
        };

        this.rollbacks = new Map();
        this.activeOperations = new Map();
        this.cancelRequests = new Set();

        this.metrics = {
            created: 0,
            executed: 0,
            succeeded: 0,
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
            throw new Error('Rollback manager has been destroyed');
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
            rollbacks: Array.from(
                this.rollbacks.values(),
                item => this._clone(item)
            ),
            metrics: { ...this.metrics }
        };
    }

    _restoreSnapshot(snapshot) {
        this.rollbacks = new Map(
            snapshot.rollbacks.map(item => [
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
            rollbacks: this.list(),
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
                component: 'Rollback',
                target,
                message: error.message,
                timestamp: Date.now()
            });
        } catch (_) {
            // Reporting errors must not interrupt operations.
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
            throw new TypeError('Rollback data must be an object');
        }

        const deploymentId = this._validateString(
            data.deploymentId,
            'deploymentId',
            this.config.maxDeploymentIdLength
        );

        const provider = this._validateString(
            data.provider === undefined ? 'local' : data.provider,
            'provider',
            this.config.maxProviderLength
        );

        const target = this._validateString(
            data.target,
            'target',
            this.config.maxTargetLength
        );

        const reason = this._validateString(
            data.reason === undefined ? '' : data.reason,
            'reason',
            this.config.maxReasonLength,
            false
        );

        return {
            deploymentId,
            provider,
            target,
            reason,
            metadata: this._validateMetadata(
                data.metadata === undefined ? {} : data.metadata
            )
        };
    }

    _validateRestoredRecord(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('Invalid rollback record');
        }

        const id = this._validateString(
            item.id,
            'rollback.id',
            256
        );

        if (!Object.values(STATUSES).includes(item.status)) {
            throw new Error(`Invalid rollback status: ${id}`);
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
            'startedAt',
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

        for (const field of [
            'error',
            'cancelReason'
        ]) {
            if (item[field] !== undefined) {
                record[field] = String(item[field]).slice(0, 2000);
            }
        }

        if (item.result !== undefined) {
            record.result = this._clone(item.result);
        }

        if (item.registrySync !== undefined) {
            record.registrySync = this._clone(item.registrySync);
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

        if (typeof provider.rollback !== 'function') {
            throw new Error(
                `Provider ${name} does not implement rollback()`
            );
        }

        return provider;
    }

    _validateProviderResult(result) {
        if (
            !result ||
            typeof result !== 'object' ||
            result.success !== true
        ) {
            throw new Error(
                result && typeof result.error === 'string'
                    ? result.error
                    : 'Provider did not confirm rollback success'
            );
        }

        return this._clone(result);
    }

    _recalculateMetrics() {
        this.metrics = {
            created: this.rollbacks.size,
            executed: 0,
            succeeded: 0,
            failed: 0,
            cancelled: 0
        };

        for (const item of this.rollbacks.values()) {
            if (item.startedAt) {
                this.metrics.executed++;
            }

            if (item.status === STATUSES.SUCCESS) {
                this.metrics.succeeded++;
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
                    : stored?.rollbacks;

                const restored = new Map();

                for (const item of items || []) {
                    const record = this._validateRestoredRecord(item);

                    if (restored.has(record.id)) {
                        throw new Error(
                            `Duplicate rollback ID: ${record.id}`
                        );
                    }

                    /*
                     * A process restart cannot prove whether an external
                     * rollback completed. Mark interrupted operations as
                     * FAILED and require manual reconciliation.
                     */
                    if (
                        record.status === STATUSES.RUNNING ||
                        record.status === STATUSES.CANCEL_REQUESTED
                    ) {
                        record.status = STATUSES.FAILED;
                        record.finishedAt = Date.now();
                        record.error =
                            'Interrupted by process restart; external state requires reconciliation';
                    }

                    restored.set(record.id, record);
                }

                if (restored.size > this.config.maxRollbacks) {
                    throw new Error('Stored rollback limit exceeded');
                }

                this.rollbacks = restored;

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
    // CREATE
    // ================================================

    async create(data = {}) {
        const input = this._validateInput(data);

        return this._withMutation(async () => {
            if (this.rollbacks.size >= this.config.maxRollbacks) {
                throw new Error('Maximum rollback history reached');
            }

            return this._commit(async () => {
                const rollback = {
                    id: crypto.randomUUID(),
                    ...input,
                    status: STATUSES.CREATED,
                    createdAt: Date.now()
                };

                this.rollbacks.set(rollback.id, rollback);
                this.metrics.created++;

                return this._clone(rollback);
            });
        });
    }

    // ================================================
    // EXECUTE
    // ================================================

    async execute(id) {
        id = this._validateString(id, 'id', 256);

        const prepared = await this._withMutation(async () => {
            const current = this.rollbacks.get(id);

            if (!current) {
                return null;
            }

            if (current.status !== STATUSES.CREATED) {
                throw new Error(
                    `Cannot execute rollback in status ${current.status}`
                );
            }

            const controller = new AbortController();

            await this._commit(async () => {
                const updated = {
                    ...current,
                    status: STATUSES.RUNNING,
                    startedAt: Date.now()
                };

                this.rollbacks.set(id, updated);
                this.metrics.executed++;
            });

            this.activeOperations.set(id, controller);

            return {
                record: this._clone(this.rollbacks.get(id)),
                controller
            };
        });

        if (!prepared) {
            return {
                success: false,
                error: 'ROLLBACK_NOT_FOUND'
            };
        }

        const { record, controller } = prepared;

        try {
            const provider = this._getProvider(record.provider);

            const providerResult = await provider.rollback({
                ...this._clone(record),
                signal: controller.signal
            });

            const result = this._validateProviderResult(providerResult);

            if (this.cancelRequests.has(id)) {
                await this._finishCancelled(
                    id,
                    'Cancellation requested during provider operation',
                    result
                );

                return {
                    success: false,
                    cancelled: true,
                    rollback: this.get(id)
                };
            }

            await this._finishSuccess(id, result);

            return {
                success: true,
                rollback: this.get(id),
                ...result
            };

        } catch (error) {
            if (this.cancelRequests.has(id)) {
                await this._finishCancelled(id, error.message);

                return {
                    success: false,
                    cancelled: true,
                    rollback: this.get(id)
                };
            }

            await this._finishFailed(id, error);

            return {
                success: false,
                error: error.message,
                rollback: this.get(id)
            };

        } finally {
            this.activeOperations.delete(id);
            this.cancelRequests.delete(id);
        }
    }

    // ================================================
    // SUCCESS FINALIZATION
    // ================================================

    async _finishSuccess(id, result) {
        return this._withMutation(async () => {
            const current = this.rollbacks.get(id);

            if (!current) {
                throw new Error('Rollback record disappeared');
            }

            if (
                current.status !== STATUSES.RUNNING &&
                current.status !== STATUSES.CANCEL_REQUESTED
            ) {
                throw new Error('Rollback is no longer active');
            }

            const previous = this._snapshot();

            try {
                const updated = {
                    ...current,
                    status: STATUSES.SUCCESS,
                    result: this._clone(result),
                    finishedAt: Date.now()
                };

                this.rollbacks.set(id, updated);
                this.metrics.succeeded++;

                await this._persistSnapshot();

                try {
                    await this._persistCache();
                } catch (error) {
                    this._reportError(error, 'cache');
                }

                await this._syncRegistry(updated);

                return this.get(id);

            } catch (error) {
                /*
                 * The provider may already have completed the external
                 * rollback. Preserve the successful result in memory.
                 * Reconciliation is required if durable persistence failed.
                 */
                if (this.rollbacks.get(id)?.status === STATUSES.SUCCESS) {
                    const currentRecord = this.rollbacks.get(id);

                    currentRecord.registrySync = {
                        success: false,
                        error: error.message,
                        timestamp: Date.now()
                    };

                    this._reportError(error, 'success-persistence');

                    return this.get(id);
                }

                this._restoreSnapshot(previous);
                throw error;
            }
        });
    }

    // ================================================
    // REGISTRY SYNCHRONIZATION
    // ================================================

    async _syncRegistry(rollback) {
        if (!this.registry || typeof this.registry.update !== 'function') {
            rollback.registrySync = {
                success: false,
                error: 'Registry update() is unavailable',
                timestamp: Date.now()
            };

            return false;
        }

        try {
            const result = await this.registry.update(
                rollback.deploymentId,
                {
                    status: 'ROLLED_BACK',
                    rollbackId: rollback.id,
                    rolledBackAt: rollback.finishedAt
                }
            );

            if (result === false || result === null) {
                throw new Error('Registry rejected rollback update');
            }

            rollback.registrySync = {
                success: true,
                timestamp: Date.now()
            };

            /*
             * Persist the synchronization result separately.
             * If this fails, the provider rollback remains successful.
             */
            try {
                await this._persistSnapshot();
            } catch (error) {
                this._reportError(error, 'registry-sync-persistence');
            }

            return true;

        } catch (error) {
            rollback.registrySync = {
                success: false,
                error: error.message,
                timestamp: Date.now()
            };

            this._reportError(error, 'registry');

            try {
                await this._persistSnapshot();
            } catch (persistError) {
                this._reportError(persistError, 'registry-sync-persistence');
            }

            return false;
        }
    }

    // ================================================
    // FAILURE FINALIZATION
    // ================================================

    async _finishFailed(id, error) {
        return this._withMutation(async () => {
            const current = this.rollbacks.get(id);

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

                this.rollbacks.set(id, updated);
                this.metrics.failed++;

                return this._clone(updated);
            });
        });
    }

    // ================================================
    // CANCEL FINALIZATION
    // ================================================

    async _finishCancelled(id, reason, result) {
        return this._withMutation(async () => {
            const current = this.rollbacks.get(id);

            if (!current || TERMINAL_STATUSES.has(current.status)) {
                return null;
            }

            return this._commit(async () => {
                const updated = {
                    ...current,
                    status: STATUSES.CANCELLED,
                    cancelReason: String(
                        reason || 'Cancellation requested'
                    ).slice(0, 2000),
                    cancelledAt: Date.now(),
                    finishedAt: Date.now()
                };

                if (result !== undefined) {
                    updated.result = this._clone(result);
                }

                this.rollbacks.set(id, updated);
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
            const current = this.rollbacks.get(id);

            if (!current || current.status !== STATUSES.RUNNING) {
                return false;
            }

            const controller = this.activeOperations.get(id);

            if (!controller) {
                return false;
            }

            const previous = this._snapshot();

            try {
                this.cancelRequests.add(id);

                const updated = {
                    ...current,
                    status: STATUSES.CANCEL_REQUESTED,
                    cancelRequestedAt: Date.now()
                };

                this.rollbacks.set(id, updated);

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
                'Only failed or cancelled rollbacks can be retried'
            );
        }

        return this.create({
            deploymentId: previous.deploymentId,
            provider: previous.provider,
            target: previous.target,
            reason: previous.reason,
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

        const record = this.rollbacks.get(id);

        return record ? this._clone(record) : null;
    }

    // ================================================
    // EXISTS
    // ================================================

    exists(id) {
        return typeof id === 'string' && this.rollbacks.has(id);
    }

    // ================================================
    // LIST
    // ================================================

    list(options = {}) {
        let records = Array.from(
            this.rollbacks.values(),
            item => this._clone(item)
        );

        if (options.status) {
            if (!Object.values(STATUSES).includes(options.status)) {
                throw new Error('Invalid rollback status filter');
            }

            records = records.filter(
                item => item.status === options.status
            );
        }

        if (options.provider) {
            records = records.filter(
                item => item.provider === options.provider
            );
        }

        if (options.target) {
            records = records.filter(
                item => item.target === options.target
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
    // SUCCESSFUL
    // ================================================

    successful() {
        return this.list({ status: STATUSES.SUCCESS });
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
            item.deploymentId.toLowerCase().includes(normalized) ||
            item.target.toLowerCase().includes(normalized) ||
            item.provider.toLowerCase().includes(normalized) ||
            item.reason.toLowerCase().includes(normalized)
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
            RUNNING: 0,
            CANCEL_REQUESTED: 0,
            SUCCESS: 0,
            FAILED: 0,
            CANCELLED: 0
        };

        for (const item of this.rollbacks.values()) {
            statusCounts[item.status]++;
        }

        return {
            total: this.rollbacks.size,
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
            service: 'deploy-rollback',
            version: '4.2.0',
            rollbacks: this.rollbacks.size,
            activeOperations: this.activeOperations.size,
            storage: Boolean(this.storage),
            cache: Boolean(this.cache),
            registry: Boolean(this.registry),
            providers: Boolean(this.providers),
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

Rollback.STATUSES = STATUSES;

module.exports = Rollback;
