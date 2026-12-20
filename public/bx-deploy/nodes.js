
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY NODES MANAGER
Version: 4.2.0
====================================================

Responsibilities:
- Validate and manage node deployments.
- Delegate real lifecycle operations to providers.
- Persist node registry safely.
- Prevent concurrent conflicting mutations.
- Return defensive copies instead of mutable internals.

Provider contract:
- deploy(request, target) -> { success: true, ... }
- remove(resource) -> { success: true } or true
- startNode(resource) / start(resource)
- stopNode(resource) / stop(resource)
- restartNode(resource) / restart(resource)

A provider must implement the lifecycle operation being requested.
This manager does not simulate successful provider operations.
*/

const crypto = require('crypto');

const STORAGE_KEY = 'deploy.nodes';
const VALID_STATUSES = new Set([
    'RUNNING',
    'STOPPED',
    'FAILED'
]);

class NodesError extends Error {
    constructor(message, code = 'NODES_ERROR', options = {}) {
        super(message);
        this.name = 'NodesError';
        this.code = code;

        if (options.cause) {
            this.cause = options.cause;
        }
    }
}

class Nodes {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.config = options.config || {};

        this.nodes = new Map();

        this.maxNodes = this._positiveInteger(
            options.maxNodes ?? 10000,
            'maxNodes'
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
        this.initialized = false;
        this.destroyed = false;
        this.activeOperations = new Set();
    }

    // =================================================
    // VALIDATION
    // =================================================

    _positiveInteger(value, name) {
        if (
            !Number.isSafeInteger(value) ||
            value <= 0
        ) {
            throw new NodesError(
                `${name} must be a positive safe integer`,
                'INVALID_CONFIGURATION'
            );
        }

        return value;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new NodesError(
                'Nodes manager has been destroyed',
                'MANAGER_DESTROYED'
            );
        }
    }

    _validateName(value, field = 'name') {
        if (
            typeof value !== 'string' ||
            value.trim().length === 0 ||
            value.trim().length > this.maxNameLength
        ) {
            throw new NodesError(
                `Invalid ${field}`,
                'INVALID_INPUT'
            );
        }

        const result = value.trim();

        if (/[\u0000-\u001F\u007F]/.test(result)) {
            throw new NodesError(
                `Invalid characters in ${field}`,
                'INVALID_INPUT'
            );
        }

        return result;
    }

    _validatePort(value) {
        if (
            !Number.isSafeInteger(value) ||
            value < 1 ||
            value > 65535
        ) {
            throw new NodesError(
                'Node port must be an integer between 1 and 65535',
                'INVALID_PORT'
            );
        }

        return value;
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

    _validateJsonObject(value, field = 'metadata') {
        if (
            value === null ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.getPrototypeOf(value) !== Object.prototype
        ) {
            throw new NodesError(
                `${field} must be a plain object`,
                'INVALID_INPUT'
            );
        }

        let serialized;

        try {
            serialized = JSON.stringify(value);
        } catch (error) {
            throw new NodesError(
                `${field} must contain JSON-serializable values`,
                'INVALID_INPUT',
                { cause: error }
            );
        }

        if (
            typeof serialized !== 'string' ||
            Buffer.byteLength(serialized, 'utf8') >
                this.maxMetadataBytes
        ) {
            throw new NodesError(
                `${field} exceeds the maximum allowed size`,
                'INPUT_TOO_LARGE'
            );
        }

        return JSON.parse(serialized);
    }

    _normalizeDeployInput(data = {}) {
        if (
            data === null ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new NodesError(
                'Deployment data must be an object',
                'INVALID_INPUT'
            );
        }

        const name = this._validateName(
            data.name ?? 'node',
            'node name'
        );

        const type = this._validateName(
            data.type ?? 'full',
            'node type'
        );

        const provider = this._validateName(
            data.provider ?? 'local',
            'provider name'
        );

        const host = this._validateName(
            data.host ?? '127.0.0.1',
            'host'
        );

        const port = this._validatePort(
            data.port ?? 8545
        );

        const metadata = this._validateJsonObject(
            data.metadata ?? {},
            'metadata'
        );

        const providerConfig = this._validateJsonObject(
            data.providerConfig ?? {},
            'providerConfig'
        );

        const deployment = this._validateJsonObject(
            data.deployment ?? {},
            'deployment'
        );

        return {
            name,
            type,
            provider,
            host,
            port,
            metadata,
            providerConfig,
            deployment
        };
    }

    // =================================================
    // PROVIDER RESOLUTION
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
            throw new NodesError(
                `Provider "${name}" is not registered`,
                'PROVIDER_NOT_FOUND'
            );
        }

        return provider;
    }

    _assertProviderMethod(provider, methods, operation) {
        const method = methods.find(
            name => typeof provider[name] === 'function'
        );

        if (!method) {
            throw new NodesError(
                `Provider does not support node ${operation}`,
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
            throw new NodesError(
                `Provider did not confirm ${operation}`,
                'PROVIDER_OPERATION_FAILED'
            );
        }

        return result;
    }

    _providerResource(node) {
        return this._clone(
            node.providerResource ?? {
                id: node.providerResourceId ?? node.id,
                nodeId: node.id,
                name: node.name,
                type: node.type,
                provider: node.provider,
                host: node.host,
                port: node.port,
                providerConfig: node.providerConfig
            }
        );
    }

    // =================================================
    // MUTATION QUEUE
    // =================================================

    _withMutationLock(callback) {
        const operation = this.mutationQueue.then(
            () => {
                this._assertAvailable();
                return callback();
            }
        );

        this.mutationQueue = operation.catch(() => {});

        return operation;
    }

    // =================================================
    // EVENTS
    // =================================================

    on(listener) {
        if (typeof listener !== 'function') {
            throw new NodesError(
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
                // Listener errors must not break node operations.
            }
        }
    }

    // =================================================
    // PERSISTENCE
    // =================================================

    _snapshot() {
        return Array.from(
            this.nodes.values(),
            node => this._clone(node)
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

        // Cache is best-effort. A cache failure must not
        // roll back data already committed to durable storage.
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

            const previousNodes = this.nodes;
            const previousInitialized = this.initialized;

            try {
                let stored = null;

                if (this.storage) {
                    stored = await this.storage.get(STORAGE_KEY);
                }

                const restored = new Map();

                if (stored !== null && stored !== undefined) {
                    if (!Array.isArray(stored)) {
                        throw new NodesError(
                            'Stored node registry is invalid',
                            'INVALID_STORED_DATA'
                        );
                    }

                    if (stored.length > this.maxNodes) {
                        throw new NodesError(
                            'Stored node registry exceeds maxNodes',
                            'NODE_LIMIT_EXCEEDED'
                        );
                    }

                    for (const item of stored) {
                        const node = this._normalizeStoredNode(item);

                        if (restored.has(node.id)) {
                            throw new NodesError(
                                `Duplicate node ID: ${node.id}`,
                                'DUPLICATE_NODE'
                            );
                        }

                        restored.set(node.id, node);
                    }
                }

                this.nodes = restored;
                this.initialized = true;
                this._recalculateMetrics();

                await this._persistAndCache();

                this._emit('initialized', {
                    total: this.nodes.size
                });

                return this.statistics();
            } catch (error) {
                this.nodes = previousNodes;
                this.initialized = previousInitialized;
                this._recalculateMetrics();
                throw error;
            }
        });
    }

    _normalizeStoredNode(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            Array.isArray(item)
        ) {
            throw new NodesError(
                'Invalid stored node record',
                'INVALID_STORED_DATA'
            );
        }

        const id = this._validateName(item.id, 'node ID');
        const normalized = this._normalizeDeployInput({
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
            throw new NodesError(
                `Invalid status for node "${id}"`,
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
        if (
            !Number.isSafeInteger(value) ||
            value <= 0
        ) {
            throw new NodesError(
                'Invalid node timestamp',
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

        for (const node of this.nodes.values()) {
            if (node.status === 'RUNNING') running++;
            if (node.status === 'STOPPED') stopped++;
            if (node.status === 'FAILED') failed++;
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
            if (this.nodes.size >= this.maxNodes) {
                throw new NodesError(
                    'Maximum node count reached',
                    'NODE_LIMIT_EXCEEDED'
                );
            }

            const normalized = this._normalizeDeployInput(data);
            const provider = this._getProvider(normalized.provider);

            const deployMethod = this._assertProviderMethod(
                provider,
                ['deployNode', 'deploy'],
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
                const result = await provider[deployMethod](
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

                const node = {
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

                this.nodes.set(id, node);
                this.metrics.deployed++;
                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.nodes.delete(id);
                    this._recalculateMetrics();

                    // Best-effort compensation for an external deployment.
                    if (typeof provider.remove === 'function') {
                        try {
                            await provider.remove(
                                this._providerResource(node)
                            );
                        } catch (_) {}
                    }

                    throw new NodesError(
                        'Node was deployed but registry persistence failed',
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit('node:deployed', node);

                return this._clone(node);
            } catch (error) {
                this.metrics.failed++;

                this._emit('node:deploy-failed', {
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
    // LIFECYCLE OPERATIONS
    // =================================================

    async _lifecycle(id, operation) {
        return this._withMutationLock(async () => {
            const node = this.nodes.get(id);

            if (!node) {
                return false;
            }

            if (
                operation === 'start' &&
                node.status === 'RUNNING'
            ) {
                return this._clone(node);
            }

            if (
                operation === 'stop' &&
                node.status === 'STOPPED'
            ) {
                return this._clone(node);
            }

            const provider = this._getProvider(node.provider);
            const methodNames = {
                start: ['startNode', 'start'],
                stop: ['stopNode', 'stop'],
                restart: ['restartNode', 'restart']
            };

            const method = this._assertProviderMethod(
                provider,
                methodNames[operation],
                operation
            );

            this.activeOperations.add(id);

            const previous = this._clone(node);

            try {
                const result = await provider[method](
                    this._providerResource(node)
                );

                this._assertProviderSuccess(result, operation);

                const now = Date.now();

                if (operation === 'start') {
                    node.status = 'RUNNING';
                    node.startedAt = now;
                    node.stoppedAt = null;
                } else if (operation === 'stop') {
                    node.status = 'STOPPED';
                    node.stoppedAt = now;
                } else if (operation === 'restart') {
                    node.status = 'RUNNING';
                    node.startedAt = now;
                    node.stoppedAt = null;
                    this.metrics.restarted++;
                }

                node.updatedAt = now;
                node.error = null;

                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.nodes.set(id, previous);
                    this._recalculateMetrics();

                    throw new NodesError(
                        `Node ${operation} succeeded but persistence failed`,
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit(`node:${operation}`, node);

                return this._clone(node);
            } catch (error) {
                this._emit('node:operation-failed', {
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
            const node = this.nodes.get(id);

            if (!node) {
                return false;
            }

            const provider = this._getProvider(node.provider);

            const method = this._assertProviderMethod(
                provider,
                ['removeNode', 'remove'],
                'removal'
            );

            this.activeOperations.add(id);

            try {
                const result = await provider[method](
                    this._providerResource(node)
                );

                this._assertProviderSuccess(result, 'removal');

                this.nodes.delete(id);
                this.metrics.removed++;
                this._recalculateMetrics();

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.nodes.set(id, node);
                    this._recalculateMetrics();

                    throw new NodesError(
                        'Provider removed the node but registry persistence failed',
                        'PERSISTENCE_FAILED',
                        { cause: error }
                    );
                }

                this._emit('node:removed', {
                    id,
                    name: node.name,
                    provider: node.provider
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
        const node = this.nodes.get(id);
        return node ? this._clone(node) : null;
    }

    exists(id) {
        return this.nodes.has(id);
    }

    list(options = {}) {
        let result = Array.from(
            this.nodes.values(),
            node => this._clone(node)
        );

        if (options.status) {
            result = result.filter(
                node => node.status === options.status
            );
        }

        if (options.provider) {
            result = result.filter(
                node => node.provider === options.provider
            );
        }

        if (options.type) {
            result = result.filter(
                node => node.type === options.type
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

        return this.list().filter(node =>
            [
                node.name,
                node.type,
                node.provider,
                node.host,
                node.id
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
            total: this.nodes.size,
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
            service: 'deploy-nodes',
            initialized: this.initialized,
            nodes: stats.total,
            statistics: stats,
            timestamp: Date.now()
        };
    }

    getInfo() {
        return {
            version: '4.2.0',
            initialized: this.initialized,
            destroyed: this.destroyed,
            maxNodes: this.maxNodes,
            statistics: this.statistics()
        };
    }

    // =================================================
    // RESET / DESTROY
    // =================================================

    async reset(options = {}) {
        if (options.confirm !== true) {
            throw new NodesError(
                'reset requires { confirm: true }',
                'CONFIRMATION_REQUIRED'
            );
        }

        return this._withMutationLock(async () => {
            if (this.activeOperations.size > 0) {
                throw new NodesError(
                    'Cannot reset while node operations are active',
                    'OPERATIONS_ACTIVE'
                );
            }

            const previous = this.nodes;
            this.nodes = new Map();
            this._recalculateMetrics();

            try {
                await this._persistAndCache();
            } catch (error) {
                this.nodes = previous;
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
            throw new NodesError(
                'Cannot destroy while node operations are active',
                'OPERATIONS_ACTIVE'
            );
        }

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

Nodes.NodesError = NodesError;
Nodes.VERSION = '4.2.0';

module.exports = Nodes;
