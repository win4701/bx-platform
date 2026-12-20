
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY ENVIRONMENTS MANAGER
Version: 4.2.0
====================================================

Features:
- Default environment seeding
- Persistent registry recovery
- Serialized mutations
- Single active environment
- Safe cloned getters
- Environment variable validation
- Protected active environment
- Rollback on persistence failure
- Secret-safe diagnostics
- Statistics and health monitoring

====================================================
*/

const crypto = require('crypto');

class Environments {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.environments = new Map();

        this.initialized = false;
        this.initializing = null;
        this.destroyed = false;

        this.mutationQueue = Promise.resolve();

        this.maxEnvironments = this._positiveInteger(
            options.maxEnvironments ?? 100,
            'maxEnvironments'
        );

        this.maxVariables = this._positiveInteger(
            options.maxVariables ?? 500,
            'maxVariables'
        );

        this.maxVariableLength = this._positiveInteger(
            options.maxVariableLength ?? 8192,
            'maxVariableLength'
        );

        this.metrics = {
            created: 0,
            updated: 0,
            deleted: 0,
            activated: 0,
            failed: 0
        };

        this.lastError = null;
        this.lastUpdated = null;

        this.seed();
    }

    // ==========================================
    // VALIDATION
    // ==========================================

    _positiveInteger(value, name) {
        if (
            !Number.isSafeInteger(value) ||
            value <= 0
        ) {
            throw new TypeError(
                `${name} must be a positive safe integer`
            );
        }

        return value;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error(
                'Environments manager has been destroyed'
            );
        }
    }

    _validateName(name) {
        if (
            typeof name !== 'string' ||
            name.length === 0 ||
            name.length > 64
        ) {
            throw new TypeError(
                'Environment name must be a string between 1 and 64 characters'
            );
        }

        const normalized = name.trim().toLowerCase();

        if (
            !/^[a-z0-9][a-z0-9_-]*$/.test(normalized)
        ) {
            throw new Error(
                'Invalid environment name'
            );
        }

        return normalized;
    }

    _isPlainObject(value) {
        if (
            value === null ||
            typeof value !== 'object' ||
            Array.isArray(value)
        ) {
            return false;
        }

        const prototype = Object.getPrototypeOf(value);

        return (
            prototype === Object.prototype ||
            prototype === null
        );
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

    _validateVariables(variables = {}) {
        if (!this._isPlainObject(variables)) {
            throw new TypeError(
                'Environment variables must be a plain object'
            );
        }

        const entries = Object.entries(variables);

        if (entries.length > this.maxVariables) {
            throw new RangeError(
                'Too many environment variables'
            );
        }

        const result = Object.create(null);

        for (const [key, value] of entries) {
            if (
                !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)
            ) {
                throw new Error(
                    `Invalid environment variable name: ${key}`
                );
            }

            if (
                key === '__proto__' ||
                key === 'prototype' ||
                key === 'constructor'
            ) {
                throw new Error(
                    `Forbidden environment variable name: ${key}`
                );
            }

            if (
                typeof value !== 'string' &&
                typeof value !== 'number' &&
                typeof value !== 'boolean'
            ) {
                throw new TypeError(
                    `Invalid value type for environment variable "${key}"`
                );
            }

            const normalized = String(value);

            if (
                normalized.length > this.maxVariableLength
            ) {
                throw new RangeError(
                    `Environment variable "${key}" exceeds maximum length`
                );
            }

            if (
                normalized.includes('\0')
            ) {
                throw new Error(
                    `Environment variable "${key}" contains a null byte`
                );
            }

            result[key] = normalized;
        }

        return result;
    }

    _validateMetadata(metadata = {}) {
        if (!this._isPlainObject(metadata)) {
            throw new TypeError(
                'Environment metadata must be a plain object'
            );
        }

        const serialized = JSON.stringify(metadata);

        if (
            serialized === undefined ||
            serialized.length > 128 * 1024
        ) {
            throw new RangeError(
                'Invalid or oversized environment metadata'
            );
        }

        return JSON.parse(serialized);
    }

    _normalizeEnvironment(item) {
        if (
            !this._isPlainObject(item)
        ) {
            throw new TypeError(
                'Invalid stored environment'
            );
        }

        const name = this._validateName(item.name);

        if (
            typeof item.id !== 'string' ||
            item.id.length === 0 ||
            item.id.length > 128
        ) {
            throw new Error(
                `Invalid ID for environment "${name}"`
            );
        }

        if (typeof item.active !== 'boolean') {
            throw new Error(
                `Invalid active state for environment "${name}"`
            );
        }

        return {
            id: item.id,
            name,
            active: item.active,
            variables: this._validateVariables(
                item.variables || {}
            ),
            metadata: this._validateMetadata(
                item.metadata || {}
            ),
            createdAt: item.createdAt ?? Date.now(),
            updatedAt: item.updatedAt ?? null,
            activatedAt: item.activatedAt ?? null
        };
    }

    // ==========================================
    // DEFAULT ENVIRONMENTS
    // ==========================================

    seed() {
        this._assertAvailable();

        const defaults = [
            'local',
            'development',
            'testing',
            'staging',
            'production',
            'mainnet'
        ];

        for (const name of defaults) {
            if (!this.environments.has(name)) {
                this.environments.set(name, {
                    id: crypto.randomUUID(),
                    name,
                    active: false,
                    variables: Object.create(null),
                    metadata: {},
                    createdAt: Date.now(),
                    updatedAt: null,
                    activatedAt: null
                });
            }
        }

        return this.list();
    }

    // ==========================================
    // MUTATION LOCK
    // ==========================================

    async _withMutationLock(callback) {
        const previous = this.mutationQueue;

        let release;

        this.mutationQueue = new Promise(resolve => {
            release = resolve;
        });

        await previous;

        try {
            this._assertAvailable();
            return await callback();
        } finally {
            release();
        }
    }

    // ==========================================
    // SNAPSHOT AND PERSISTENCE
    // ==========================================

    _snapshot() {
        return Array.from(
            this.environments.values()
        ).map(environment => this._clone(environment));
    }

    async _persist() {
        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== 'function') {
            throw new Error(
                'Storage does not implement set()'
            );
        }

        const result = await this.storage.set(
            'deploy.environments',
            this._snapshot()
        );

        if (result === false) {
            throw new Error(
                'Failed to persist environments'
            );
        }

        return true;
    }

    async persist() {
        this._assertAvailable();
        return this._persist();
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== 'function') {
            throw new Error(
                'Cache does not implement set()'
            );
        }

        const result = await this.cache.set(
            'deploy.environments',
            this._snapshot()
        );

        if (result === false) {
            throw new Error(
                'Failed to update environments cache'
            );
        }

        return true;
    }

    async _persistAndCache() {
        await this._persist();
        await this.warmCache();
    }

    // ==========================================
    // INITIALIZE / RESTORE
    // ==========================================

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && !options.force) {
            return this.getInfo();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = (async () => {
            if (!this.storage) {
                this.initialized = true;
                return this.getInfo();
            }

            if (typeof this.storage.get !== 'function') {
                throw new Error(
                    'Storage does not implement get()'
                );
            }

            const stored = await this.storage.get(
                'deploy.environments',
                null
            );

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new Error(
                    'Stored environments registry must be an array'
                );
            }

            const restored = new Map();

            if (Array.isArray(stored)) {
                for (const item of stored) {
                    const environment =
                        this._normalizeEnvironment(item);

                    if (restored.has(environment.name)) {
                        throw new Error(
                            `Duplicate environment: ${environment.name}`
                        );
                    }

                    restored.set(
                        environment.name,
                        environment
                    );
                }
            }

            // Add defaults that do not exist in storage.
            for (const name of [
                'local',
                'development',
                'testing',
                'staging',
                'production',
                'mainnet'
            ]) {
                if (!restored.has(name)) {
                    restored.set(name, {
                        id: crypto.randomUUID(),
                        name,
                        active: false,
                        variables: Object.create(null),
                        metadata: {},
                        createdAt: Date.now(),
                        updatedAt: null,
                        activatedAt: null
                    });
                }
            }

            if (restored.size > this.maxEnvironments) {
                throw new RangeError(
                    'Environment registry exceeds maximum capacity'
                );
            }

            const activeEnvironments = Array.from(
                restored.values()
            ).filter(environment => environment.active);

            if (activeEnvironments.length > 1) {
                throw new Error(
                    'Stored registry contains multiple active environments'
                );
            }

            this.environments = restored;
            this.initialized = true;
            this.lastUpdated = Date.now();

            await this._persistAndCache();

            return this.getInfo();
        })();

        try {
            return await this.initializing;
        } catch (error) {
            this.lastError = error.message;
            throw error;
        } finally {
            this.initializing = null;
        }
    }

    // ==========================================
    // CREATE
    // ==========================================

    async create(data = {}) {
        this._assertAvailable();

        if (!this._isPlainObject(data)) {
            throw new TypeError(
                'Environment data must be an object'
            );
        }

        const name = this._validateName(data.name);

        const variables = this._validateVariables(
            data.variables || {}
        );

        const metadata = this._validateMetadata(
            data.metadata || {}
        );

        return this._withMutationLock(async () => {
            const existing = this.environments.get(name);

            if (existing) {
                return this._clone(existing);
            }

            if (this.environments.size >= this.maxEnvironments) {
                throw new RangeError(
                    'Maximum environment capacity reached'
                );
            }

            const environment = {
                id: crypto.randomUUID(),
                name,
                active: false,
                variables,
                metadata,
                createdAt: Date.now(),
                updatedAt: null,
                activatedAt: null
            };

            this.environments.set(name, environment);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.environments.delete(name);
                this.metrics.failed++;
                this.lastError = error.message;
                throw error;
            }

            this.metrics.created++;
            this.lastUpdated = Date.now();
            this.lastError = null;

            return this._clone(environment);
        });
    }

    // ==========================================
    // UPDATE
    // ==========================================

    async update(name, changes = {}) {
        this._assertAvailable();

        const normalizedName = this._validateName(name);

        if (!this._isPlainObject(changes)) {
            throw new TypeError(
                'Environment changes must be a plain object'
            );
        }

        const allowed = new Set([
            'variables',
            'metadata'
        ]);

        for (const key of Object.keys(changes)) {
            if (!allowed.has(key)) {
                throw new Error(
                    `Environment field "${key}" cannot be updated`
                );
            }
        }

        return this._withMutationLock(async () => {
            const environment =
                this.environments.get(normalizedName);

            if (!environment) {
                return null;
            }

            const previous = this._clone(environment);

            if (changes.variables !== undefined) {
                environment.variables =
                    this._validateVariables(changes.variables);
            }

            if (changes.metadata !== undefined) {
                environment.metadata =
                    this._validateMetadata(changes.metadata);
            }

            environment.updatedAt = Date.now();

            try {
                await this._persistAndCache();
            } catch (error) {
                this.environments.set(
                    normalizedName,
                    previous
                );

                this.metrics.failed++;
                this.lastError = error.message;
                throw error;
            }

            this.metrics.updated++;
            this.lastUpdated = Date.now();
            this.lastError = null;

            return this._clone(environment);
        });
    }

    // ==========================================
    // DELETE
    // ==========================================

    async delete(name, options = {}) {
        this._assertAvailable();

        const normalizedName = this._validateName(name);

        return this._withMutationLock(async () => {
            const environment =
                this.environments.get(normalizedName);

            if (!environment) {
                return false;
            }

            if (environment.active) {
                throw new Error(
                    'Cannot delete the active environment'
                );
            }

            const protectedNames = new Set([
                'production',
                'mainnet'
            ]);

            if (
                protectedNames.has(normalizedName) &&
                options.allowProtected !== true
            ) {
                throw new Error(
                    `Deleting "${normalizedName}" requires allowProtected: true`
                );
            }

            this.environments.delete(normalizedName);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.environments.set(
                    normalizedName,
                    environment
                );

                this.metrics.failed++;
                this.lastError = error.message;
                throw error;
            }

            this.metrics.deleted++;
            this.lastUpdated = Date.now();
            this.lastError = null;

            return true;
        });
    }

    // ==========================================
    // ACTIVATE
    // ==========================================

    async activate(name) {
        this._assertAvailable();

        const normalizedName = this._validateName(name);

        return this._withMutationLock(async () => {
            const target =
                this.environments.get(normalizedName);

            if (!target) {
                return false;
            }

            const previous = this._snapshot();
            const now = Date.now();

            for (const environment of this.environments.values()) {
                environment.active = false;
            }

            target.active = true;
            target.activatedAt = now;
            target.updatedAt = now;

            try {
                await this._persistAndCache();
            } catch (error) {
                this.environments = new Map(
                    previous.map(environment => [
                        environment.name,
                        environment
                    ])
                );

                this.metrics.failed++;
                this.lastError = error.message;
                throw error;
            }

            this.metrics.activated++;
            this.lastUpdated = now;
            this.lastError = null;

            return true;
        });
    }

    // ==========================================
    // ACTIVE
    // ==========================================

    active() {
        for (const environment of this.environments.values()) {
            if (environment.active) {
                return this._clone(environment);
            }
        }

        return null;
    }

    // ==========================================
    // VARIABLES
    // ==========================================

    variables(name) {
        const environment = this.get(name);

        return environment
            ? this._clone(environment.variables)
            : {};
    }

    // ==========================================
    // GET
    // ==========================================

    get(name) {
        if (typeof name !== 'string') {
            return null;
        }

        const normalizedName = name.trim().toLowerCase();
        const environment =
            this.environments.get(normalizedName);

        return environment
            ? this._clone(environment)
            : null;
    }

    // ==========================================
    // EXISTS
    // ==========================================

    exists(name) {
        if (typeof name !== 'string') {
            return false;
        }

        return this.environments.has(
            name.trim().toLowerCase()
        );
    }

    // ==========================================
    // LIST
    // ==========================================

    list(options = {}) {
        let environments = Array.from(
            this.environments.values()
        ).map(environment => this._clone(environment));

        if (options.active !== undefined) {
            environments = environments.filter(
                environment =>
                    environment.active === (options.active === true)
            );
        }

        if (options.limit !== undefined) {
            const limit = this._positiveInteger(
                options.limit,
                'limit'
            );

            environments = environments.slice(0, limit);
        }

        return environments;
    }

    // ==========================================
    // SEARCH
    // ==========================================

    search(keyword) {
        const query = String(keyword ?? '')
            .trim()
            .toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(environment =>
            environment.name.includes(query)
        );
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    statistics() {
        return {
            total: this.environments.size,
            active: this.active()?.name || null,
            created: this.metrics.created,
            updated: this.metrics.updated,
            deleted: this.metrics.deleted,
            activated: this.metrics.activated,
            failed: this.metrics.failed
        };
    }

    // ==========================================
    // HEALTH
    // ==========================================

    health() {
        return {
            online: !this.destroyed,
            initialized: this.initialized,
            service: 'deploy-environments',
            environments: this.environments.size,
            active: this.active()?.name || null,
            statistics: this.statistics(),
            lastUpdated: this.lastUpdated,
            lastError: this.lastError,
            timestamp: Date.now()
        };
    }

    // ==========================================
    // INFORMATION
    // ==========================================

    getInfo() {
        return {
            version: '4.2.0',
            initialized: this.initialized,
            destroyed: this.destroyed,
            total: this.environments.size,
            maxEnvironments: this.maxEnvironments,
            active: this.active()?.name || null,
            statistics: this.statistics(),
            lastUpdated: this.lastUpdated
        };
    }

    // ==========================================
    // RESET
    // ==========================================

    async reset(options = {}) {
        this._assertAvailable();

        if (options.confirm !== true) {
            throw new Error(
                'Reset requires { confirm: true }'
            );
        }

        return this._withMutationLock(async () => {
            const previous = this.environments;

            this.environments = new Map();
            this.seed();

            try {
                await this._persistAndCache();
            } catch (error) {
                this.environments = previous;
                throw error;
            }

            this.metrics = {
                created: 0,
                updated: 0,
                deleted: 0,
                activated: 0,
                failed: 0
            };

            this.lastUpdated = Date.now();
            this.lastError = null;

            return true;
        });
    }

    // ==========================================
    // DESTROY
    // ==========================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        await this.mutationQueue;

        this.destroyed = true;
        this.initialized = false;

        return true;
    }
}

module.exports = Environments;
