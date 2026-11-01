
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY MIGRATIONS MANAGER
Version: 4.2.0
====================================================

Features:
- Migration validation
- Provider fail-closed execution
- Explicit execution result validation
- Per-migration concurrency locks
- Safe status transitions
- Rollback protection
- Persistent migration registry
- Storage recovery
- Cache synchronization
- Immutable public snapshots
- Execution metrics and history

Provider contract:
migrate(migration) => true | { success: true }
rollback(migration) => true | { success: true }

A provider must explicitly confirm success.
====================================================
*/

const crypto = require("crypto");

const STATUSES = Object.freeze({
    CREATED: "CREATED",
    RUNNING: "RUNNING",
    SUCCESS: "SUCCESS",
    FAILED: "FAILED",
    ROLLING_BACK: "ROLLING_BACK",
    ROLLED_BACK: "ROLLED_BACK"
});

const ALLOWED_TRANSITIONS = Object.freeze({
    CREATED: ["RUNNING"],
    RUNNING: ["SUCCESS", "FAILED"],
    SUCCESS: ["ROLLING_BACK"],
    FAILED: ["RUNNING"],
    ROLLING_BACK: ["ROLLED_BACK", "SUCCESS"],
    ROLLED_BACK: ["RUNNING"]
});

class Migrations {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.config = options.config || {};

        this.migrations = new Map();

        this.metrics = {
            created: 0,
            executed: 0,
            succeeded: 0,
            failed: 0,
            rolledBack: 0
        };

        this.history = [];

        this.maxMigrations =
            options.maxMigrations || 10000;

        this.maxHistory =
            options.maxHistory || 1000;

        this.locks = new Map();

        this.persistenceQueue = Promise.resolve();

        this.initialized = false;
        this.destroyed = false;

        this._validateOptions();
    }

    // ==========================================
    // VALIDATION
    // ==========================================

    _validateOptions() {
        if (
            !Number.isSafeInteger(this.maxMigrations) ||
            this.maxMigrations <= 0
        ) {
            throw new TypeError(
                "maxMigrations must be a positive integer"
            );
        }

        if (
            !Number.isSafeInteger(this.maxHistory) ||
            this.maxHistory <= 0
        ) {
            throw new TypeError(
                "maxHistory must be a positive integer"
            );
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error(
                "Migrations manager has been destroyed"
            );
        }
    }

    _validateId(id) {
        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            throw new TypeError(
                "Migration ID must be a non-empty string"
            );
        }
    }

    _validateData(data = {}) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Migration data must be an object"
            );
        }

        const name = data.name === undefined
            ? "Migration"
            : data.name;

        const version = data.version === undefined
            ? "1.0.0"
            : data.version;

        const provider = data.provider === undefined
            ? "local"
            : data.provider;

        const description = data.description === undefined
            ? ""
            : data.description;

        const steps = data.steps === undefined
            ? []
            : data.steps;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.length > 200
        ) {
            throw new TypeError(
                "Invalid migration name"
            );
        }

        if (
            typeof version !== "string" ||
            !version.trim() ||
            version.length > 100
        ) {
            throw new TypeError(
                "Invalid migration version"
            );
        }

        if (
            typeof provider !== "string" ||
            !provider.trim() ||
            provider.length > 100
        ) {
            throw new TypeError(
                "Invalid migration provider"
            );
        }

        if (
            typeof description !== "string" ||
            description.length > 5000
        ) {
            throw new TypeError(
                "Invalid migration description"
            );
        }

        if (!Array.isArray(steps)) {
            throw new TypeError(
                "Migration steps must be an array"
            );
        }

        let clonedSteps;

        try {
            clonedSteps = structuredClone(steps);

            // Ensure steps can be persisted as JSON.
            JSON.stringify(clonedSteps);
        } catch {
            throw new TypeError(
                "Migration steps must contain serializable data"
            );
        }

        return {
            name: name.trim(),
            version: version.trim(),
            provider: provider.trim(),
            description,
            steps: clonedSteps
        };
    }

    _clone(value) {
        return structuredClone(value);
    }

    _errorMessage(error) {
        if (error instanceof Error) {
            return error.message;
        }

        return String(error);
    }

    _transition(migration, nextStatus) {
        const allowed =
            ALLOWED_TRANSITIONS[migration.status] || [];

        if (!allowed.includes(nextStatus)) {
            throw new Error(
                `Invalid migration transition: ${migration.status} -> ${nextStatus}`
            );
        }

        migration.status = nextStatus;
        migration.updatedAt = Date.now();
    }

    // ==========================================
    // HISTORY
    // ==========================================

    _record(type, migration, details = {}) {
        this.history.push({
            id: migration.id,
            name: migration.name,
            type,
            status: migration.status,
            timestamp: Date.now(),
            ...details
        });

        if (this.history.length > this.maxHistory) {
            this.history.splice(
                0,
                this.history.length - this.maxHistory
            );
        }
    }

    // ==========================================
    // CONCURRENCY LOCK
    // ==========================================

    async _withLock(id, callback) {
        const previous =
            this.locks.get(id) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(id, current);

        await previous;

        try {
            return await callback();
        } finally {
            release();

            if (this.locks.get(id) === current) {
                this.locks.delete(id);
            }
        }
    }

    // ==========================================
    // PROVIDER
    // ==========================================

    _getProvider(name) {
        const provider = this.providers?.get?.(name);

        if (!provider || typeof provider !== "object") {
            throw new Error(
                `Migration provider not found: ${name}`
            );
        }

        return provider;
    }

    _assertProviderSuccess(result, operation) {
        if (
            result === true ||
            (
                result &&
                typeof result === "object" &&
                result.success === true
            )
        ) {
            return true;
        }

        throw new Error(
            `Provider did not explicitly confirm ${operation} success`
        );
    }

    // ==========================================
    // CREATE
    // ==========================================

    async create(data = {}) {
        this._assertActive();

        if (
            this.migrations.size >=
            this.maxMigrations
        ) {
            throw new Error(
                "Maximum migration registry capacity reached"
            );
        }

        const validated = this._validateData(data);

        const migration = {
            id: crypto.randomUUID(),

            ...validated,

            status: STATUSES.CREATED,

            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        this.migrations.set(
            migration.id,
            migration
        );

        try {
            await this.persist();
        } catch (error) {
            this.migrations.delete(migration.id);

            throw error;
        }

        this.metrics.created++;

        this._record("created", migration);

        return this._clone(migration);
    }

    // ==========================================
    // RUN
    // ==========================================

    async run(id) {
        this._assertActive();
        this._validateId(id);

        return this._withLock(id, async () => {
            const migration = this.migrations.get(id);

            if (!migration) {
                return null;
            }

            if (
                migration.status === STATUSES.RUNNING ||
                migration.status === STATUSES.ROLLING_BACK
            ) {
                throw new Error(
                    `Migration is already active: ${id}`
                );
            }

            this._transition(
                migration,
                STATUSES.RUNNING
            );

            migration.startedAt = Date.now();

            delete migration.error;
            delete migration.finishedAt;

            this.metrics.executed++;

            this._record("started", migration);

            // Persist RUNNING before the external operation.
            try {
                await this.persist();
            } catch (error) {
                migration.status =
                    this._previousStatus(migration);

                delete migration.startedAt;

                throw error;
            }

            try {
                const provider = this._getProvider(
                    migration.provider
                );

                if (typeof provider.migrate !== "function") {
                    throw new Error(
                        "Provider does not implement migrate()"
                    );
                }

                const result = await provider.migrate(
                    this._clone(migration)
                );

                this._assertProviderSuccess(
                    result,
                    "migration"
                );

                this._transition(
                    migration,
                    STATUSES.SUCCESS
                );

                migration.finishedAt = Date.now();

                this.metrics.succeeded++;

                this._record("succeeded", migration);
            } catch (error) {
                this._transition(
                    migration,
                    STATUSES.FAILED
                );

                migration.error =
                    this._errorMessage(error);

                migration.finishedAt = Date.now();

                this.metrics.failed++;

                this._record("failed", migration, {
                    error: migration.error
                });
            }

            // A persistence error here is surfaced.
            // The external operation may already have completed.
            await this.persist();

            return this._clone(migration);
        });
    }

    _previousStatus(migration) {
        // RUNNING is entered from one of these states.
        // Preserve the original state recorded before execution.
        return migration.previousStatus || STATUSES.CREATED;
    }

    // ==========================================
    // ROLLBACK
    // ==========================================

    async rollback(id) {
        this._assertActive();
        this._validateId(id);

        return this._withLock(id, async () => {
            const migration = this.migrations.get(id);

            if (!migration) {
                return false;
            }

            if (migration.status !== STATUSES.SUCCESS) {
                throw new Error(
                    "Only successful migrations can be rolled back"
                );
            }

            this._transition(
                migration,
                STATUSES.ROLLING_BACK
            );

            migration.rollbackStartedAt = Date.now();

            this._record("rollback_started", migration);

            await this.persist();

            try {
                const provider = this._getProvider(
                    migration.provider
                );

                if (typeof provider.rollback !== "function") {
                    throw new Error(
                        "Provider does not implement rollback()"
                    );
                }

                const result = await provider.rollback(
                    this._clone(migration)
                );

                this._assertProviderSuccess(
                    result,
                    "rollback"
                );

                this._transition(
                    migration,
                    STATUSES.ROLLED_BACK
                );

                migration.rollbackAt = Date.now();

                delete migration.rollbackError;

                this.metrics.rolledBack++;

                this._record("rolled_back", migration);
            } catch (error) {
                this._transition(
                    migration,
                    STATUSES.SUCCESS
                );

                migration.rollbackError =
                    this._errorMessage(error);

                this._record(
                    "rollback_failed",
                    migration,
                    {
                        error: migration.rollbackError
                    }
                );

                await this.persist();

                throw error;
            }

            await this.persist();

            return true;
        });
    }

    // ==========================================
    // RESET
    // ==========================================

    async reset(id) {
        this._assertActive();
        this._validateId(id);

        return this._withLock(id, async () => {
            const migration = this.migrations.get(id);

            if (!migration) {
                return false;
            }

            if (
                migration.status === STATUSES.RUNNING ||
                migration.status === STATUSES.ROLLING_BACK
            ) {
                throw new Error(
                    "Cannot reset an active migration"
                );
            }

            const previous = this._clone(migration);

            migration.status = STATUSES.CREATED;
            migration.updatedAt = Date.now();

            delete migration.error;
            delete migration.rollbackError;
            delete migration.startedAt;
            delete migration.finishedAt;
            delete migration.rollbackStartedAt;
            delete migration.rollbackAt;

            try {
                await this.persist();
            } catch (error) {
                this.migrations.set(id, previous);
                throw error;
            }

            this._record("reset", migration);

            return true;
        });
    }

    // ==========================================
    // GET
    // ==========================================

    get(id) {
        this._assertActive();

        const migration = this.migrations.get(id);

        return migration
            ? this._clone(migration)
            : null;
    }

    // ==========================================
    // EXISTS
    // ==========================================

    exists(id) {
        this._assertActive();

        return this.migrations.has(id);
    }

    // ==========================================
    // LIST
    // ==========================================

    list(options = {}) {
        this._assertActive();

        let migrations = Array.from(
            this.migrations.values()
        );

        if (options.status) {
            migrations = migrations.filter(
                item => item.status === options.status
            );
        }

        if (options.provider) {
            migrations = migrations.filter(
                item => item.provider === options.provider
            );
        }

        if (options.limit !== undefined) {
            if (
                !Number.isSafeInteger(options.limit) ||
                options.limit < 0
            ) {
                throw new TypeError(
                    "limit must be a non-negative integer"
                );
            }

            migrations = migrations.slice(
                0,
                options.limit
            );
        }

        return this._clone(migrations);
    }

    // ==========================================
    // STATUS FILTERS
    // ==========================================

    successful() {
        return this.list({
            status: STATUSES.SUCCESS
        });
    }

    failed() {
        return this.list({
            status: STATUSES.FAILED
        });
    }

    rolledBack() {
        return this.list({
            status: STATUSES.ROLLED_BACK
        });
    }

    // ==========================================
    // SEARCH
    // ==========================================

    search(keyword) {
        this._assertActive();

        if (
            typeof keyword !== "string" ||
            !keyword.trim()
        ) {
            return [];
        }

        const query = keyword.toLowerCase();

        return this._clone(
            this.list().filter(migration =>
                migration.name.toLowerCase().includes(query) ||
                migration.version.toLowerCase().includes(query) ||
                migration.provider.toLowerCase().includes(query) ||
                migration.description.toLowerCase().includes(query)
            )
        );
    }

    // ==========================================
    // DELETE
    // ==========================================

    async delete(id) {
        this._assertActive();
        this._validateId(id);

        return this._withLock(id, async () => {
            const migration = this.migrations.get(id);

            if (!migration) {
                return false;
            }

            if (
                migration.status === STATUSES.RUNNING ||
                migration.status === STATUSES.ROLLING_BACK ||
                migration.status === STATUSES.SUCCESS
            ) {
                throw new Error(
                    "Cannot delete an active or successful migration"
                );
            }

            this.migrations.delete(id);

            try {
                await this.persist();
            } catch (error) {
                this.migrations.set(id, migration);
                throw error;
            }

            this._record("deleted", migration);

            return true;
        });
    }

    // ==========================================
    // PERSISTENCE
    // ==========================================

    _snapshot() {
        return {
            version: "4.2.0",
            migrations: this.list(),
            metrics: { ...this.metrics },
            updatedAt: Date.now()
        };
    }

    async persist() {
        this._assertActive();

        if (!this.storage) {
            return false;
        }

        const snapshot = this._snapshot();

        const operation = this.persistenceQueue.then(
            () => this.storage.set(
                "deploy.migrations",
                snapshot
            )
        );

        this.persistenceQueue = operation.catch(
            () => {}
        );

        await operation;

        return true;
    }

    // ==========================================
    // CACHE
    // ==========================================

    async warmCache() {
        this._assertActive();

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            "deploy.migrations",
            this._snapshot()
        );

        return true;
    }

    // ==========================================
    // INITIALIZE / RECOVERY
    // ==========================================

    async initialize(options = {}) {
        this._assertActive();

        if (this.initialized && options.force !== true) {
            return this.statistics();
        }

        if (this.locks.size > 0) {
            throw new Error(
                "Cannot initialize while migrations are active"
            );
        }

        if (!this.storage) {
            this.initialized = true;

            return this.statistics();
        }

        const data = await this.storage.get(
            "deploy.migrations"
        );

        if (data === null || data === undefined) {
            this.initialized = true;

            await this.warmCache();

            return this.statistics();
        }

        const records = Array.isArray(data)
            ? data
            : data.migrations;

        if (!Array.isArray(records)) {
            throw new Error(
                "Invalid migration storage format"
            );
        }

        if (records.length > this.maxMigrations) {
            throw new Error(
                "Stored migration count exceeds configured limit"
            );
        }

        const restored = new Map();

        for (const item of records) {
            if (
                !item ||
                typeof item !== "object" ||
                typeof item.id !== "string" ||
                !item.id ||
                !Object.values(STATUSES).includes(item.status)
            ) {
                throw new Error(
                    "Invalid stored migration record"
                );
            }

            if (restored.has(item.id)) {
                throw new Error(
                    `Duplicate migration ID: ${item.id}`
                );
            }

            const validated = this._validateData(item);

            const migration = {
                ...validated,
                id: item.id,
                status: item.status,
                createdAt: item.createdAt,
                updatedAt: item.updatedAt || item.createdAt
            };

            for (const field of [
                "startedAt",
                "finishedAt",
                "rollbackStartedAt",
                "rollbackAt",
                "error",
                "rollbackError"
            ]) {
                if (item[field] !== undefined) {
                    migration[field] = item[field];
                }
            }

            // A process restart cannot prove that an interrupted
            // operation completed or was rolled back.
            if (
                migration.status === STATUSES.RUNNING ||
                migration.status === STATUSES.ROLLING_BACK
            ) {
                migration.status = STATUSES.FAILED;
                migration.error =
                    "Interrupted operation: manual reconciliation required";
                migration.updatedAt = Date.now();
            }

            restored.set(migration.id, migration);
        }

        const previous = this.migrations;

        this.migrations = restored;

        try {
            await this.persist();
            await this.warmCache();
        } catch (error) {
            this.migrations = previous;
            throw error;
        }

        this.initialized = true;

        return this.statistics();
    }

    // ==========================================
    // HISTORY
    // ==========================================

    getHistory(options = {}) {
        this._assertActive();

        const limit = options.limit === undefined
            ? 100
            : options.limit;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new TypeError(
                "History limit must be a non-negative integer"
            );
        }

        if (limit === 0) {
            return [];
        }

        return this._clone(
            this.history.slice(-limit)
        );
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    statistics() {
        this._assertActive();

        const statuses = {};

        for (const status of Object.values(STATUSES)) {
            statuses[status] = 0;
        }

        for (const migration of this.migrations.values()) {
            statuses[migration.status]++;
        }

        return {
            total: this.migrations.size,
            created: this.metrics.created,
            executed: this.metrics.executed,
            succeeded: this.metrics.succeeded,
            failed: this.metrics.failed,
            rolledBack: this.metrics.rolledBack,
            statuses,
            historyEntries: this.history.length,
            activeLocks: this.locks.size
        };
    }

    // ==========================================
    // HEALTH
    // ==========================================

    health() {
        this._assertActive();

        return {
            online: true,
            service: "deploy-migrations",
            version: "4.2.0",
            initialized: this.initialized,
            storageAvailable: Boolean(this.storage),
            cacheAvailable: Boolean(this.cache),
            providerRegistryAvailable:
                Boolean(this.providers?.get),
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // ==========================================
    // DESTROY
    // ==========================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        // Wait for queued persistence operations.
        await this.persistenceQueue;

        // Do not destroy while external operations are running.
        if (this.locks.size > 0) {
            throw new Error(
                "Cannot destroy migrations manager while operations are active"
            );
        }

        this.migrations.clear();
        this.history = [];

        this.destroyed = true;

        return true;
    }
}

Migrations.STATUSES = STATUSES;

module.exports = Migrations;
