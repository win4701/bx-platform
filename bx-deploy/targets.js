
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY TARGETS MANAGER
Version: 4.2.0
====================================================

Responsibilities:
- Target registration and validation
- Persistent target metadata
- Provider resolution
- Deployment orchestration
- Enable / disable management
- Metrics and health reporting

Provider contract:
    provider.deploy(request, target)

Storage contract:
    storage.get(key)
    storage.set(key, value)
    storage.remove(key) // optional
*/

const crypto = require('crypto');

class Targets {
    constructor(options = {}) {
        this.version = '4.2.0';

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.config = this._clone(options.config || {});

        this.storageKey = options.storageKey || 'deploy.targets';

        this.targets = new Map();
        this.deployments = new Map();
        this.activeDeployments = new Set();

        this.initialized = false;
        this.destroyed = false;
        this.initializing = null;

        this.locks = new Map();
        this.listeners = new Set();

        this.maxTargets = this._positiveInteger(
            options.maxTargets,
            10000
        );

        this.maxDeployments = this._positiveInteger(
            options.maxDeployments,
            5000
        );

        this.metrics = {
            registered: 0,
            deployments: 0,
            succeeded: 0,
            failed: 0,
            enabled: 0,
            disabled: 0
        };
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
            throw new Error('Targets manager has been destroyed');
        }
    }

    _clone(value) {
        if (value === undefined) return undefined;

        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _isPlainObject(value) {
        if (!value || typeof value !== 'object') {
            return false;
        }

        const prototype = Object.getPrototypeOf(value);

        return prototype === Object.prototype || prototype === null;
    }

    _validateString(value, field, maxLength = 256) {
        if (
            typeof value !== 'string' ||
            !value.trim() ||
            value.length > maxLength ||
            value.includes('\0')
        ) {
            throw new TypeError(`Invalid target ${field}`);
        }

        return value.trim();
    }

    _validateProviderName(value) {
        const provider = this._validateString(
            value,
            'provider',
            64
        );

        if (!/^[a-zA-Z0-9_-]+$/.test(provider)) {
            throw new TypeError('Invalid provider name');
        }

        return provider;
    }

    _validateTarget(data = {}) {
        if (!this._isPlainObject(data)) {
            throw new TypeError('Target must be a plain object');
        }

        const id = data.id
            ? this._validateString(data.id, 'id', 128)
            : crypto.randomUUID();

        const name = this._validateString(
            data.name,
            'name',
            128
        );

        const provider = this._validateProviderName(
            data.provider || 'local'
        );

        const environment = this._validateString(
            data.environment || 'development',
            'environment',
            64
        );

        if (
            data.endpoint !== undefined &&
            data.endpoint !== null &&
            (
                typeof data.endpoint !== 'string' ||
                data.endpoint.length > 2048
            )
        ) {
            throw new TypeError('Invalid target endpoint');
        }

        const metadata = data.metadata === undefined
            ? {}
            : data.metadata;

        if (!this._isPlainObject(metadata)) {
            throw new TypeError('Target metadata must be a plain object');
        }

        return {
            id,
            name,
            provider,
            endpoint: data.endpoint || null,
            environment,
            enabled: data.enabled !== false,
            metadata: this._clone(metadata),
            createdAt: Number.isSafeInteger(data.createdAt)
                ? data.createdAt
                : Date.now(),
            updatedAt: Number.isSafeInteger(data.updatedAt)
                ? data.updatedAt
                : Date.now()
        };
    }

    _publicTarget(target) {
        return target ? this._clone(target) : null;
    }

    _emit(event, payload = {}) {
        const eventData = {
            event,
            timestamp: Date.now(),
            ...payload
        };

        for (const listener of this.listeners) {
            try {
                const result = listener(eventData);

                if (result && typeof result.catch === 'function') {
                    result.catch(() => {});
                }
            } catch {
                // Listener errors must not break deployment management.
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
    // PROVIDERS
    // =================================================

    _getProvider(name) {
        if (!this.providers) {
            throw new Error('Provider registry is not configured');
        }

        let provider = null;

        if (typeof this.providers.get === 'function') {
            provider = this.providers.get(name);
        } else if (this._isPlainObject(this.providers)) {
            provider = this.providers[name];
        }

        if (!provider || typeof provider.deploy !== 'function') {
            throw new Error(`Provider unavailable or invalid: ${name}`);
        }

        return provider;
    }

    // =================================================
    // INITIALIZE / RESTORE
    // =================================================

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && options.force !== true) {
            return this.health();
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

        if (this.storage && typeof this.storage.get === 'function') {
            const result = await this.storage.get(this.storageKey);

            if (Array.isArray(result)) {
                stored = result;
            } else if (result !== undefined && result !== null) {
                throw new Error('Stored targets data has an invalid format');
            }
        }

        if (stored.length > this.maxTargets) {
            throw new Error('Stored targets exceed configured capacity');
        }

        const restored = new Map();

        for (const item of stored) {
            const target = this._validateTarget(item);

            if (restored.has(target.id)) {
                throw new Error(`Duplicate target ID: ${target.id}`);
            }

            restored.set(target.id, target);
        }

        this.targets = restored;
        this._recalculateTargetMetrics();
        this.initialized = true;

        this._emit('initialized', {
            targets: this.targets.size
        });

        return this.health();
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

        const snapshot = this.list();

        await this.storage.set(
            this.storageKey,
            snapshot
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
    // REGISTER
    // =================================================

    async register(data = {}) {
        this._assertAvailable();

        const target = this._validateTarget(data);

        return this._withLock(`target:${target.id}`, async () => {
            if (
                !this.targets.has(target.id) &&
                this.targets.size >= this.maxTargets
            ) {
                throw new Error('Maximum target capacity reached');
            }

            if (this.targets.has(target.id)) {
                throw new Error(`Target already exists: ${target.id}`);
            }

            this.targets.set(target.id, target);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.targets.delete(target.id);
                this._recalculateTargetMetrics();
                throw error;
            }

            this._recalculateTargetMetrics();

            this.metrics.registered++;

            this._emit('target:registered', {
                target: this._publicTarget(target)
            });

            return this._publicTarget(target);
        });
    }

    // =================================================
    // UPDATE
    // =================================================

    async update(id, changes = {}) {
        this._assertAvailable();

        if (!this._isPlainObject(changes)) {
            throw new TypeError('Changes must be a plain object');
        }

        return this._withLock(`target:${id}`, async () => {
            const current = this.targets.get(id);

            if (!current) {
                throw new Error('TARGET_NOT_FOUND');
            }

            const next = this._validateTarget({
                ...current,
                ...changes,
                id: current.id,
                createdAt: current.createdAt,
                updatedAt: Date.now()
            });

            this.targets.set(id, next);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.targets.set(id, current);
                throw error;
            }

            this._recalculateTargetMetrics();

            this._emit('target:updated', {
                target: this._publicTarget(next)
            });

            return this._publicTarget(next);
        });
    }

    // =================================================
    // UNREGISTER
    // =================================================

    async unregister(id) {
        this._assertAvailable();

        return this._withLock(`target:${id}`, async () => {
            const target = this.targets.get(id);

            if (!target) {
                return false;
            }

            const hasActiveDeployment = Array.from(
                this.activeDeployments
            ).some(deploymentId => {
                const deployment = this.deployments.get(deploymentId);

                return deployment?.targetId === id;
            });

            if (hasActiveDeployment) {
                throw new Error('Cannot unregister a target with active deployments');
            }

            this.targets.delete(id);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.targets.set(id, target);
                throw error;
            }

            this._recalculateTargetMetrics();

            this._emit('target:unregistered', {
                targetId: id
            });

            return true;
        });
    }

    // =================================================
    // DEPLOY
    // =================================================

    async deploy(request = {}) {
        this._assertAvailable();

        if (!this._isPlainObject(request)) {
            throw new TypeError('Deployment request must be a plain object');
        }

        const targetId = this._validateString(
            request.target,
            'target ID',
            128
        );

        return this._withLock(`deploy:${targetId}`, async () => {
            const target = this.targets.get(targetId);

            if (!target || !target.enabled) {
                this.metrics.failed++;

                return {
                    success: false,
                    error: 'TARGET_NOT_AVAILABLE'
                };
            }

            let provider;

            try {
                provider = this._getProvider(target.provider);
            } catch (error) {
                this.metrics.failed++;

                return {
                    success: false,
                    error: 'PROVIDER_UNAVAILABLE',
                    message: error.message
                };
            }

            const deploymentId = crypto.randomUUID();

            const deploymentRecord = {
                id: deploymentId,
                targetId: target.id,
                target: target.name,
                provider: target.provider,
                status: 'DEPLOYING',
                startedAt: Date.now(),
                completedAt: null,
                result: null,
                error: null
            };

            this.deployments.set(deploymentId, deploymentRecord);
            this.activeDeployments.add(deploymentId);

            this.metrics.deployments++;

            this._emit('deployment:started', {
                deploymentId,
                targetId: target.id,
                provider: target.provider
            });

            try {
                // Maintain compatibility with DockerProvider V4.2:
                // deploy(request, target)
                const result = await provider.deploy(
                    this._clone(request),
                    this._publicTarget(target)
                );

                if (!result || result.success !== true) {
                    throw new Error(
                        result?.error || result?.reason || 'PROVIDER_DEPLOYMENT_FAILED'
                    );
                }

                deploymentRecord.status = 'SUCCEEDED';
                deploymentRecord.completedAt = Date.now();
                deploymentRecord.result = this._clone(result);

                this.metrics.succeeded++;

                this._emit('deployment:succeeded', {
                    deploymentId,
                    targetId: target.id,
                    result: this._clone(result)
                });

                this._trimDeployments();

                return {
                    id: deploymentId,
                    target: target.name,
                    provider: target.provider,
                    deployedAt: deploymentRecord.completedAt,
                    ...result
                };
            } catch (error) {
                deploymentRecord.status = 'FAILED';
                deploymentRecord.completedAt = Date.now();
                deploymentRecord.error = error.message;

                this.metrics.failed++;

                this._emit('deployment:failed', {
                    deploymentId,
                    targetId: target.id,
                    error: error.message
                });

                return {
                    id: deploymentId,
                    success: false,
                    target: target.name,
                    provider: target.provider,
                    error: error.message
                };
            } finally {
                this.activeDeployments.delete(deploymentId);
            }
        });
    }

    _trimDeployments() {
        while (this.deployments.size > this.maxDeployments) {
            const first = this.deployments.keys().next().value;

            if (this.activeDeployments.has(first)) {
                break;
            }

            this.deployments.delete(first);
        }
    }

    // =================================================
    // ENABLE
    // =================================================

    async enable(id) {
        this._assertAvailable();

        return this._withLock(`target:${id}`, async () => {
            const target = this.targets.get(id);

            if (!target) return false;
            if (target.enabled) return true;

            const previous = target.enabled;
            target.enabled = true;
            target.updatedAt = Date.now();

            try {
                await this._persistAndCache();
            } catch (error) {
                target.enabled = previous;
                throw error;
            }

            this._recalculateTargetMetrics();

            this._emit('target:enabled', {
                targetId: id
            });

            return true;
        });
    }

    // =================================================
    // DISABLE
    // =================================================

    async disable(id) {
        this._assertAvailable();

        return this._withLock(`target:${id}`, async () => {
            const target = this.targets.get(id);

            if (!target) return false;
            if (!target.enabled) return true;

            const previous = target.enabled;
            target.enabled = false;
            target.updatedAt = Date.now();

            try {
                await this._persistAndCache();
            } catch (error) {
                target.enabled = previous;
                throw error;
            }

            this._recalculateTargetMetrics();

            this._emit('target:disabled', {
                targetId: id
            });

            return true;
        });
    }

    // =================================================
    // LOOKUPS
    // =================================================

    get(id) {
        return this._publicTarget(this.targets.get(id));
    }

    exists(id) {
        return this.targets.has(id);
    }

    list() {
        return Array.from(this.targets.values()).map(
            target => this._publicTarget(target)
        );
    }

    enabled() {
        return this.list().filter(target => target.enabled);
    }

    disabled() {
        return this.list().filter(target => !target.enabled);
    }

    search(keyword) {
        const query = String(keyword || '').trim().toLowerCase();

        if (!query) return this.list();

        return this.list().filter(target =>
            target.name.toLowerCase().includes(query) ||
            target.provider.toLowerCase().includes(query) ||
            target.environment.toLowerCase().includes(query)
        );
    }

    // =================================================
    // DEPLOYMENT HISTORY
    // =================================================

    getDeployment(id) {
        const deployment = this.deployments.get(id);

        return deployment
            ? this._clone(deployment)
            : null;
    }

    listDeployments(options = {}) {
        let results = Array.from(this.deployments.values());

        if (options.targetId) {
            results = results.filter(
                item => item.targetId === options.targetId
            );
        }

        if (options.status) {
            results = results.filter(
                item => item.status === options.status
            );
        }

        const limit = this._positiveInteger(
            options.limit,
            100
        );

        return results
            .slice(-limit)
            .reverse()
            .map(item => this._clone(item));
    }

    // =================================================
    // METRICS
    // =================================================

    _recalculateTargetMetrics() {
        let enabled = 0;
        let disabled = 0;

        for (const target of this.targets.values()) {
            if (target.enabled) {
                enabled++;
            } else {
                disabled++;
            }
        }

        this.metrics.enabled = enabled;
        this.metrics.disabled = disabled;
    }

    statistics() {
        return {
            total: this.targets.size,
            enabled: this.metrics.enabled,
            disabled: this.metrics.disabled,
            deployments: this.metrics.deployments,
            succeeded: this.metrics.succeeded,
            failed: this.metrics.failed,
            successRate: this.metrics.deployments > 0
                ? Number(
                    (
                        this.metrics.succeeded /
                        this.metrics.deployments
                    ).toFixed(4)
                )
                : 0,
            activeDeployments: this.activeDeployments.size
        };
    }

    // =================================================
    // HEALTH
    // =================================================

    health() {
        return {
            online: !this.destroyed,
            initialized: this.initialized,
            service: 'deploy-targets',
            version: this.version,
            targets: this.targets.size,
            providersConfigured: Boolean(this.providers),
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // =================================================
    // RESET / DESTROY
    // =================================================

    async reset(options = {}) {
        this._assertAvailable();

        if (this.activeDeployments.size > 0) {
            throw new Error('Cannot reset while deployments are active');
        }

        const previous = this.targets;

        this.targets = new Map();

        try {
            if (options.persist !== false) {
                await this._persistAndCache();
            }
        } catch (error) {
            this.targets = previous;
            this._recalculateTargetMetrics();
            throw error;
        }

        this.deployments.clear();
        this._recalculateTargetMetrics();

        this._emit('reset');

        return true;
    }

    async destroy(options = {}) {
        if (this.destroyed) return true;

        if (this.activeDeployments.size > 0) {
            if (options.force !== true) {
                throw new Error('Cannot destroy while deployments are active');
            }

            // Force does not cancel provider operations.
            // It only permits local manager shutdown.
        }

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

module.exports = Targets;
