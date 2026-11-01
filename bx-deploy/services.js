
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY SERVICES MANAGER
Version: 4.2.0
====================================================

Provider contract:
- deploy(request, target) -> { success: true, ... }
- remove(resource) -> { success: true } or true
- startService(resource) / start(resource)
- stopService(resource) / stop(resource)
- restartService(resource) / restart(resource)

Provider operations must confirm success.
This manager does not simulate service lifecycle operations.
*/

const crypto = require('crypto');

const STORAGE_KEY = 'deploy.services';

const VALID_STATUSES = new Set([
    'RUNNING',
    'STOPPED',
    'FAILED'
]);

class ServicesError extends Error {
    constructor(message, code = 'SERVICES_ERROR', options = {}) {
        super(message);
        this.name = 'ServicesError';
        this.code = code;

        if (options.cause) {
            this.cause = options.cause;
        }
    }
}

class Services {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.config = options.config || {};

        this.services = new Map();

        this.maxServices = this._positiveInteger(
            options.maxServices ?? 10000,
            'maxServices'
        );

        this.maxNameLength = this._positiveInteger(
            options.maxNameLength ?? 128,
            'maxNameLength'
        );

        this.maxMetadataBytes = this._positiveInteger(
            options.maxMetadataBytes ?? 64 * 1024,
            'maxMetadataBytes'
        );

        this.metrics = {
            deployed: 0,
            running: 0,
            stopped: 0,
            restarted: 0,
            removed: 0,
            failed: 0
        };

        this.listeners = new Set();
        this.mutationQueue = Promise.resolve();
        this.activeOperations = new Set();

        this.initialized = false;
        this.destroyed = false;
    }

    // =================================================
    // VALIDATION
    // =================================================

    _positiveInteger(value, name) {
        if (!Number.isSafeInteger(value) || value <= 0) {
            throw new ServicesError(
                `${name} must be a positive safe integer`,
                'INVALID_CONFIGURATION'
            );
        }

        return value;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new ServicesError(
                'Services manager has been destroyed',
                'MANAGER_DESTROYED'
            );
        }
    }

    _validateString(value, field, maxLength = this.maxNameLength) {
        if (
            typeof value !== 'string' ||
            value.trim().length === 0 ||
            value.trim().length > maxLength ||
            /[\u0000-\u001F\u007F]/.test(value)
        ) {
            throw new ServicesError(
                `Invalid ${field}`,
                'INVALID_INPUT'
            );
        }

        return value.trim();
    }

    _validatePort(value) {
        if (
            !Number.isSafeInteger(value) ||
            value < 1 ||
            value > 65535
        ) {
            throw new ServicesError(
                'Service port must be between 1 and 65535',
                'INVALID_PORT'
            );
        }

        return value;
    }

    _validateJsonObject(value, field) {
        if (
            value === null ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.getPrototypeOf(value) !== Object.prototype
        ) {
            throw new ServicesError(
                `${field} must be a plain object`,
                'INVALID_INPUT'
            );
        }

        let serialized;

        try {
            serialized = JSON.stringify(value);
        } catch (error) {
            throw new ServicesError(
                `${field} must be JSON serializable`,
                'INVALID_INPUT',
                { cause: error }
            );
        }

        if (
            typeof serialized !== 'string' ||
            Buffer.byteLength(serialized, 'utf8') >
                this.maxMetadataBytes
        ) {
            throw new ServicesError(
                `${field} exceeds the maximum allowed size`,
                'INPUT_TOO_LARGE'
            );
        }

        return JSON.parse(serialized);
    }

    _clone(value) {
        if (value === undefined) {
            return undefined;
        }

        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _normalizeInput(data = {}) {
        if (
            data === null ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new ServicesError(
                'Service deployment data must be an object',
                'INVALID_INPUT'
            );
        }

        return {
            name: this._validateString(
                data.name ?? 'service',
                'service name'
            ),

            type: this._validateString(
                data.type ?? 'api',
                'service type'
            ),

            provider: this._validateString(
                data.provider ?? 'local',
                'provider name'
            ),

            host: this._validateString(
                data.host ?? '127.0.0.1',
                'host'
            ),

            port: this._validatePort(
                data.port ?? 3000
            ),

            metadata: this._validateJsonObject(
                data.metadata ?? {},
                'metadata'
            ),

            providerConfig: this._validateJsonObject(
                data.providerConfig ?? {},
                'providerConfig'
            ),

            deployment: this._validateJsonObject(
                data.deployment ?? {},
                'deployment'
            )
        };
    }

    // =================================================
    // PROVIDERS
    // =================================================

    _getProvider(name) {
        let provider = null;

        if (typeof this.providers?.get === 'function') {
            provider = this.providers.get(name);
        } else if (
            this.providers &&
            typeof this.providers === 'object'
        ) {
            provider = this.providers[name] || null;
        }

        if (!provider || typeof provider !== 'object') {
            throw new ServicesError(
                `Provider "${name}" is not registered`,
                'PROVIDER_NOT_FOUND'
            );
        }

        return provider;
    }

    _getProviderMethod(provider, candidates, operation) {
        const method = candidates.find(
            name => typeof provider[name] === 'function'
        );

        if (!method) {
            throw new ServicesError(
                `Provider does not support service ${operation}`,
                'PROVIDER_METHOD_UNAVAILABLE'
            );
        }

        return method;
    }

    _assertProviderSuccess(result, operation) {
        if (
            result === false ||
            result === null ||
            result === undefined ||
            (
                typeof result === 'object' &&
                result.success !== true
            )
        ) {
            throw new ServicesError(
                `Provider did not confirm ${operation}`,
                'PROVIDER_OPERATION_FAILED'
            );
        }

        return result;
    }

    _providerResource(service) {
        return this._clone(
            service.providerResource ?? {
                id: service.providerResourceId ?? service.id,
                serviceId: service.id,
                name: service.name,
                type: service.type,
                provider: service.provider,
                host: service.host,
                port: service.port,
                providerConfig: service.providerConfig
            }
        );
    }

    // =================================================
    // SERIALIZED MUTATIONS
    // =================================================

    _withMutationLock(callback) {
        const operation = this.mutationQueue.then(() => {
            this._assertAvailable();
            return callback();
        });

        this.mutationQueue = operation.catch(() => {});

        return operation;
    }

    // =================================================
    // EVENTS
    // =================================================

    on(listener) {
        if (typeof listener !== 'function') {
            throw new ServicesError(
                'Listener must be a function',
                'INVALID_LISTENER'
            );
        }

        this.listeners.add(listener);

        return () => this.off(listener);
    }

    off(listener) {
        return this.listeners.delete(listener);
    }

    _emit(event, payload = {}) {
        const message = Object.freeze({
            event,
            payload: this._clone(payload),
            timestamp: Date.now()
        });

        for (const listener of this.listeners) {
            try {
                const result = listener(message);

                if (result && typeof result.then === 'function') {
                    result.catch(() => {});
                }
            } catch (_) {
                // Listener errors do not interrupt service operations.
            }
        }
    }

    // =================================================
    // PERSISTENCE
    // =================================================

    _snapshot() {
        return Array.from(
            this.services.values(),
            service => this._clone(service)
        );
    }

    async persist() {
        this._assertAvailable();

        if (!this.storage) {
            return false;
        }

        await this.storage.set(
            STORAGE_KEY,
            this._snapshot()
        );

        return true;
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            STORAGE_KEY,
            this._snapshot()
        );

        return true;
    }

    async _persistAndCache() {
        if (this.storage) {
            await this.storage.set(
                STORAGE_KEY,
                this._snapshot()
            );
        }

        // Cache is best-effort; durable storage is authoritative.
        if (this.cache) {
            try {
                await this.cache.set(
                    STORAGE_KEY,
                    this._snapshot()
                );
            } catch (error) {
                this._emit('cache:error', {
                    message: error.message
                });
            }
        }
    }

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && options.force !== true) {
            return this.statistics();
        }

        return this._withMutationLock(async () => {
            if (this.initialized && options.force !== true) {
                return this.statistics();
            }

            const previousServices = this.services;
            const previousInitialized = this.initialized;

            try {
                let stored = null;

                if (this.storage) {
                    stored = await this.storage.get(STORAGE_KEY);
                }

                const restored = new Map();

                if (stored !== null && stored !== undefined) {
                    if (!Array.isArray(stored)) {
                        throw new ServicesError(
                            'Stored services registry is invalid',
                            'INVALID_STORED_DATA'
                        );
                    }

                    if (stored.length > this.maxServices) {
                        throw new ServicesError(
                            'Stored services registry exceeds maxServices',
                            'SERVICE_LIMIT_EXCEEDED'
                        );
                    }

                    for (const item of stored) {
                        const service = this._normalizeStoredService(item);

                        if (restored.has(service.id)) {
                            throw new ServicesError(
                                `Duplicate service ID: ${service.id}`,
                                'DUPLICATE_SERVICE'
                            );
                        }

                        restored.set(service.id, service);
                    }
                }

                this.services = restored;
                this.initialized = true;
                this._recalculateMetrics();

                await this._persistAndCache();

                this._emit('initialized', {
                    total: this.services.size
                });

                return this.statistics();
            } catch (error) {
                this.services = previousServices;
                this.initialized = previousInitialized;
                this._recalculateMetrics();
                throw error;
            }
        });
    }

    _normalizeStoredService(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            Array.isArray(item)
        ) {
            throw new ServicesError(
                'Invalid stored service record',
                'INVALID_STORED_DATA'
            );
        }

        const id = this._validateString(item.id, 'service ID');

        const normalized = this._normalizeInput({
            name: item.name,
            type: item.type,
            provider: item.provider,
            host: item.host,
            port: item.port,
            metadata: item.metadata ?? {},
            providerConfig: item.providerConfig ?? {},
            deployment: item.deployment ?? {}
        });

        if (!VALID_STATUSES.has(item.status)) {
            throw new ServicesError(
                `Invalid status for service "${id}"`,
                'INVALID_STORED_DATA'
            );
        }

        return {
            id,
            ...normalized,
            status: item.status,

            providerResourceId:
                typeof item.providerResourceId === 'string'
                    ? item.providerResourceId
                    : null,

            providerResource:
                item.providerResource &&
                typeof item.providerResource === 'object'
                    ? this._clone(item.providerResource)
                    : null,

            createdAt: this._validTimestamp(item.createdAt),
            startedAt: this._optionalTimestamp(item.startedAt),
            stoppedAt: this._optionalTimestamp(item.stoppedAt),
            updatedAt: this._optionalTimestamp(item.updatedAt),

            error: item.error
                ? String(item.error).slice(0, 1000)
                : null
        };
    }

    _validTimestamp(value) {
        if (!Number.isSafeInteger(value) || value <= 0) {
            throw new ServicesError(
                'Invalid service timestamp',
                'INVALID_STORED_DATA'
            );
        }

        return value;
    }

    _optionalTimestamp(value) {
        if (value === null || value === undefined) {
            return null;
        }

        return this._validTimestamp(value);
    }

    // =================================================
    // METRICS
    // =================================================

    _recalculateMetrics() {
        let running = 0;
        let stopped = 0;
        let failed = 0;

        for (const service of this.services.values()) {
            if (service.status === 'RUNNING') running++;
            if (service.status === 'STOPPED') stopped++;
            if (service.status === 'FAILED') failed++;
        }

        this.metrics.running = running;
        this.metrics.stopped = stopped;
        this.metrics.failed = failed;
    }

    // =================================================
    // DEPLOY
    // =================================================

    async deploy(data = {}) {
        return this._withMutationLock(async () => {
            if (this.services.size >= this.maxServices) {
                throw new ServicesError(
                    'Maximum service count reached',
                    'SERVICE_LIMIT_EXCEEDED'
                );
            }

            const normalized = this._normalizeInput(data);
            const provider = this._getProvider(normalized.provider);

            const method = this._getProviderMethod(
                provider,
                ['deployService', 'deploy'],
                'deployment'
            );

            const id = crypto.randomUUID();
            const now = Date.now();

            const request = {
                id,
                ...this._clone(normalized),
                createdAt: now
            };

            const target = {
                id,
                name: normalized.name,
                type: normalized.type,
                provider: normalized.provider,
                host: normalized.host,
                port: normalized.port,
                providerConfig: this._clone(normalized.providerConfig),
                deployment: this._clone(normalized.deployment)
            };

            this.activeOperations.add(id);

            try {
                const result = await provider[method](
                    request,
                    target
                );

                this._assertProviderSuccess(result, 'deployment');

                const providerResource =
                    result.resource && typeof result.resource === 'object'
                        ? result.resource
                        : result.deployment &&
                          typeof result.deployment === 'object'
                            ? result.deployment
                            : result;

                const providerResourceId =
                    providerResource.id ??
                    providerResource.containerId ??
                    providerResource.resourceId ??
                    null;

                const service = {
                    ...request,
                    status: 'RUNNING',

                    providerResourceId:
                        typeof providerResourceId === 'string'
                            ? providerResourceId
                            : null,

                    providerResource: this._clone(providerResource),

                    startedAt: now,
                    stoppedAt: null,
                    updatedAt: now,
                    error: null
                };

                this.services.set(id, service);
                this.metrics.deployed++;
                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.services.delete(id);
                    this._recalculateMetrics();

                    // Best-effort cleanup of the external resource.
                    if (typeof provider.remove === 'function') {
                        try {
                            await provider.remove(
                                this._providerResource(service)
                            );
                        } catch (_) {}
                    }

                    throw new ServicesError(
                        'Service deployed but registry persistence failed',
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit('service:deployed', service);

                return this._clone(service);
            } catch (error) {
                this.metrics.failed++;

                this._emit('service:deploy-failed', {
                    id,
                    name: normalized.name,
                    provider: normalized.provider,
                    message: error.message
                });

                throw error;
            } finally {
                this.activeOperations.delete(id);
            }
        });
    }

    // =================================================
    // LIFECYCLE
    // =================================================

    async _lifecycle(id, operation) {
        return this._withMutationLock(async () => {
            const service = this.services.get(id);

            if (!service) {
                return false;
            }

            if (
                operation === 'start' &&
                service.status === 'RUNNING'
            ) {
                return this._clone(service);
            }

            if (
                operation === 'stop' &&
                service.status === 'STOPPED'
            ) {
                return this._clone(service);
            }

            const provider = this._getProvider(service.provider);

            const candidates = {
                start: ['startService', 'start'],
                stop: ['stopService', 'stop'],
                restart: ['restartService', 'restart']
            };

            const method = this._getProviderMethod(
                provider,
                candidates[operation],
                operation
            );

            const previous = this._clone(service);

            this.activeOperations.add(id);

            try {
                const result = await provider[method](
                    this._providerResource(service)
                );

                this._assertProviderSuccess(result, operation);

                const now = Date.now();

                if (operation === 'start') {
                    service.status = 'RUNNING';
                    service.startedAt = now;
                    service.stoppedAt = null;
                } else if (operation === 'stop') {
                    service.status = 'STOPPED';
                    service.stoppedAt = now;
                } else if (operation === 'restart') {
                    service.status = 'RUNNING';
                    service.startedAt = now;
                    service.stoppedAt = null;
                    this.metrics.restarted++;
                }

                service.updatedAt = now;
                service.error = null;

                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.services.set(id, previous);
                    this._recalculateMetrics();

                    throw new ServicesError(
                        `Service ${operation} succeeded but persistence failed`,
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit(`service:${operation}`, service);

                return this._clone(service);
            } catch (error) {
                this._emit('service:operation-failed', {
                    id,
                    operation,
                    message: error.message
                });

                throw error;
            } finally {
                this.activeOperations.delete(id);
            }
        });
    }

    async start(id) {
        return this._lifecycle(id, 'start');
    }

    async stop(id) {
        return this._lifecycle(id, 'stop');
    }

    async restart(id) {
        return this._lifecycle(id, 'restart');
    }

    // =================================================
    // REMOVE
    // =================================================

    async remove(id) {
        return this._withMutationLock(async () => {
            const service = this.services.get(id);

            if (!service) {
                return false;
            }

            const provider = this._getProvider(service.provider);

            const method = this._getProviderMethod(
                provider,
                ['removeService', 'remove'],
                'removal'
            );

            this.activeOperations.add(id);

            try {
                const result = await provider[method](
                    this._providerResource(service)
                );

                this._assertProviderSuccess(result, 'removal');

                this.services.delete(id);
                this.metrics.removed++;
                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.services.set(id, service);
                    this._recalculateMetrics();

                    throw new ServicesError(
                        'Provider removed the service but registry persistence failed',
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit('service:removed', {
                    id,
                    name: service.name,
                    provider: service.provider
                });

                return true;
            } finally {
                this.activeOperations.delete(id);
            }
        });
    }

    // =================================================
    // READ OPERATIONS
    // =================================================

    get(id) {
        const service = this.services.get(id);
        return service ? this._clone(service) : null;
    }

    exists(id) {
        return this.services.has(id);
    }

    list(options = {}) {
        let result = Array.from(
            this.services.values(),
            service => this._clone(service)
        );

        if (options.status) {
            result = result.filter(
                service => service.status === options.status
            );
        }

        if (options.provider) {
            result = result.filter(
                service => service.provider === options.provider
            );
        }

        if (options.type) {
            result = result.filter(
                service => service.type === options.type
            );
        }

        if (Number.isSafeInteger(options.limit) && options.limit >= 0) {
            result = result.slice(0, options.limit);
        }

        return result;
    }

    running() {
        return this.list({ status: 'RUNNING' });
    }

    stopped() {
        return this.list({ status: 'STOPPED' });
    }

    search(keyword) {
        const query = String(keyword ?? '')
            .trim()
            .toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(service =>
            [
                service.name,
                service.type,
                service.provider,
                service.host,
                service.id
            ].some(value =>
                String(value).toLowerCase().includes(query)
            )
        );
    }

    // =================================================
    // STATISTICS / HEALTH
    // =================================================

    statistics() {
        this._recalculateMetrics();

        return {
            total: this.services.size,
            running: this.metrics.running,
            stopped: this.metrics.stopped,
            failed: this.metrics.failed,
            deployed: this.metrics.deployed,
            restarted: this.metrics.restarted,
            removed: this.metrics.removed,
            activeOperations: this.activeOperations.size
        };
    }

    health() {
        const stats = this.statistics();

        return {
            online: !this.destroyed,
            service: 'deploy-services',
            initialized: this.initialized,
            services: stats.total,
            statistics: stats,
            timestamp: Date.now()
        };
    }

    getInfo() {
        return {
            version: '4.2.0',
            initialized: this.initialized,
            destroyed: this.destroyed,
            maxServices: this.maxServices,
            statistics: this.statistics()
        };
    }

    // =================================================
    // RESET / DESTROY
    // =================================================

    async reset(options = {}) {
        if (options.confirm !== true) {
            throw new ServicesError(
                'reset requires { confirm: true }',
                'CONFIRMATION_REQUIRED'
            );
        }

        return this._withMutationLock(async () => {
            if (this.activeOperations.size > 0) {
                throw new ServicesError(
                    'Cannot reset while service operations are active',
                    'OPERATIONS_ACTIVE'
                );
            }

            const previous = this.services;

            this.services = new Map();
            this._recalculateMetrics();

            try {
                await this._persistAndCache();
            } catch (error) {
                this.services = previous;
                this._recalculateMetrics();
                throw error;
            }

            this.metrics.deployed = 0;
            this.metrics.restarted = 0;
            this.metrics.removed = 0;
            this.metrics.failed = 0;

            this._emit('reset');

            return true;
        });
    }

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        await this.mutationQueue;

        if (this.activeOperations.size > 0) {
            throw new ServicesError(
                'Cannot destroy while service operations are active',
                'OPERATIONS_ACTIVE'
            );
        }

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

Services.ServicesError = ServicesError;
Services.VERSION = '4.2.0';

module.exports = Services;
