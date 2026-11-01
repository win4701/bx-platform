
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY REGISTRY
Version: 4.2.0
====================================================

Features:
- Strict record validation
- Protected record identifiers
- Safe metadata cloning
- Serialized mutations
- Persistence rollback on failure
- Storage recovery
- Cache synchronization
- Search and filtering
- Archive management
- Bounded registry capacity
- Execution metrics
- Health reporting

Storage contract:
storage.get(key)
storage.set(key, value)

Cache contract:
cache.set(key, value)
====================================================
*/

const crypto = require("crypto");

const STATUSES = Object.freeze([
    "REGISTERED",
    "DEPLOYING",
    "DEPLOYED",
    "FAILED",
    "STOPPED",
    "ARCHIVED"
]);

const DEFAULTS = Object.freeze({
    maxRecords: 10000,
    maxNameLength: 200,
    maxVersionLength: 100,
    maxMetadataBytes: 65536
});

class Registry {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.options = {
            ...DEFAULTS,
            ...(options.options || {})
        };

        this.records = new Map();

        this.metrics = {
            registered: 0,
            updated: 0,
            removed: 0,
            archived: 0
        };

        this.initialized = false;
        this.destroyed = false;

        // All mutations share one queue because each persistence
        // operation writes a complete registry snapshot.
        this.mutationQueue = Promise.resolve();

        this.persistenceQueue = Promise.resolve();

        this._validateOptions();
    }

    // ==========================================
    // VALIDATION
    // ==========================================

    _validateOptions() {
        for (const key of [
            "maxRecords",
            "maxNameLength",
            "maxVersionLength",
            "maxMetadataBytes"
        ]) {
            const value = this.options[key];

            if (
                !Number.isSafeInteger(value) ||
                value <= 0
            ) {
                throw new TypeError(
                    `Invalid registry option: ${key}`
                );
            }
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error(
                "Registry has been destroyed"
            );
        }
    }

    _validateId(id) {
        if (
            typeof id !== "string" ||
            !id.trim() ||
            id.length > 200
        ) {
            throw new TypeError(
                "Invalid registry ID"
            );
        }
    }

    _validateText(value, field, maxLength) {
        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.length > maxLength
        ) {
            throw new TypeError(
                `Invalid registry field: ${field}`
            );
        }

        return value.trim();
    }

    _clone(value) {
        return structuredClone(value);
    }

    _validateMetadata(metadata = {}) {
        if (
            metadata === null ||
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new TypeError(
                "Metadata must be a plain object"
            );
        }

        const prototype = Object.getPrototypeOf(metadata);

        if (
            prototype !== Object.prototype &&
            prototype !== null
        ) {
            throw new TypeError(
                "Metadata must be a plain object"
            );
        }

        let cloned;
        let serialized;

        try {
            cloned = structuredClone(metadata);
            serialized = JSON.stringify(cloned);
        } catch {
            throw new TypeError(
                "Metadata must contain serializable data"
            );
        }

        if (
            typeof serialized !== "string" ||
            Buffer.byteLength(serialized, "utf8") >
                this.options.maxMetadataBytes
        ) {
            throw new Error(
                "Metadata exceeds maximum allowed size"
            );
        }

        return cloned;
    }

    _validateRecord(data = {}) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Registry record must be an object"
            );
        }

        const id = data.id === undefined
            ? crypto.randomUUID()
            : data.id;

        this._validateId(id);

        const type = this._validateText(
            data.type === undefined
                ? "deployment"
                : data.type,
            "type",
            100
        );

        const name = this._validateText(
            data.name === undefined
                ? "Unknown"
                : data.name,
            "name",
            this.options.maxNameLength
        );

        const version = this._validateText(
            data.version === undefined
                ? "1.0.0"
                : data.version,
            "version",
            this.options.maxVersionLength
        );

        const provider = this._validateText(
            data.provider === undefined
                ? "local"
                : data.provider,
            "provider",
            100
        );

        const target = data.target === undefined
            ? null
            : data.target;

        if (
            target !== null &&
            (
                typeof target !== "string" ||
                target.length > 500
            )
        ) {
            throw new TypeError(
                "Invalid registry target"
            );
        }

        const status = data.status === undefined
            ? "REGISTERED"
            : data.status;

        if (!STATUSES.includes(status)) {
            throw new TypeError(
                `Invalid registry status: ${status}`
            );
        }

        return {
            id,
            type,
            name,
            version,
            target,
            provider,
            status,
            metadata: this._validateMetadata(
                data.metadata === undefined
                    ? {}
                    : data.metadata
            ),
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
    }

    // ==========================================
    // SERIALIZED MUTATIONS
    // ==========================================

    async _withMutation(callback) {
        this._assertActive();

        const operation = this.mutationQueue.then(
            callback
        );

        // Keep the queue usable after a failed operation.
        this.mutationQueue = operation.catch(
            () => {}
        );

        return operation;
    }

    // ==========================================
    // SNAPSHOT
    // ==========================================

    _snapshot() {
        return {
            version: "4.2.0",
            records: this.list(),
            metrics: { ...this.metrics },
            updatedAt: Date.now()
        };
    }

    // ==========================================
    // PERSISTENCE
    // ==========================================

    async _persistSnapshot(snapshot) {
        if (!this.storage) {
            return false;
        }

        const operation = this.persistenceQueue.then(
            () => this.storage.set(
                "deploy.registry",
                snapshot
            )
        );

        this.persistenceQueue = operation.catch(
            () => {}
        );

        await operation;

        return true;
    }

    async persist() {
        this._assertActive();

        return this._withMutation(async () => {
            return this._persistSnapshot(
                this._snapshot()
            );
        });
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
            "deploy.registry",
            this._snapshot()
        );

        return true;
    }

    // ==========================================
    // COMMIT MUTATION
    // ==========================================

    async _commitMutation(callback) {
        const previousRecords = this.records;
        const previousMetrics = { ...this.metrics };

        // Work on a separate map so callers cannot observe
        // partially committed changes through get/list.
        const nextRecords = new Map();

        for (const [id, record] of this.records) {
            nextRecords.set(id, this._clone(record));
        }

        this.records = nextRecords;

        try {
            const result = await callback();

            await this._persistSnapshot(
                this._snapshot()
            );

            return result;
        } catch (error) {
            this.records = previousRecords;

            this.metrics = previousMetrics;

            throw error;
        }
    }

    // ==========================================
    // REGISTER
    // ==========================================

    async register(data = {}) {
        return this._withMutation(async () => {
            return this._commitMutation(async () => {
                const record = this._validateRecord(data);

                if (this.records.has(record.id)) {
                    throw new Error(
                        `Registry record already exists: ${record.id}`
                    );
                }

                if (
                    this.records.size >=
                    this.options.maxRecords
                ) {
                    throw new Error(
                        "Maximum registry capacity reached"
                    );
                }

                this.records.set(
                    record.id,
                    record
                );

                this.metrics.registered++;

                return this._clone(record);
            });
        });
    }

    // ==========================================
    // UPDATE
    // ==========================================

    async update(id, changes = {}) {
        this._validateId(id);

        return this._withMutation(async () => {
            return this._commitMutation(async () => {
                const record = this.records.get(id);

                if (!record) {
                    return null;
                }

                if (
                    !changes ||
                    typeof changes !== "object" ||
                    Array.isArray(changes)
                ) {
                    throw new TypeError(
                        "Changes must be an object"
                    );
                }

                const allowedFields = [
                    "type",
                    "name",
                    "version",
                    "target",
                    "provider",
                    "status",
                    "metadata"
                ];

                const keys = Object.keys(changes);

                for (const key of keys) {
                    if (!allowedFields.includes(key)) {
                        throw new Error(
                            `Field cannot be updated: ${key}`
                        );
                    }
                }

                const updated = {
                    ...record
                };

                if (changes.type !== undefined) {
                    updated.type = this._validateText(
                        changes.type,
                        "type",
                        100
                    );
                }

                if (changes.name !== undefined) {
                    updated.name = this._validateText(
                        changes.name,
                        "name",
                        this.options.maxNameLength
                    );
                }

                if (changes.version !== undefined) {
                    updated.version = this._validateText(
                        changes.version,
                        "version",
                        this.options.maxVersionLength
                    );
                }

                if (changes.provider !== undefined) {
                    updated.provider = this._validateText(
                        changes.provider,
                        "provider",
                        100
                    );
                }

                if (changes.target !== undefined) {
                    if (
                        changes.target !== null &&
                        (
                            typeof changes.target !== "string" ||
                            changes.target.length > 500
                        )
                    ) {
                        throw new TypeError(
                            "Invalid registry target"
                        );
                    }

                    updated.target = changes.target;
                }

                if (changes.status !== undefined) {
                    if (!STATUSES.includes(changes.status)) {
                        throw new TypeError(
                            "Invalid registry status"
                        );
                    }

                    updated.status = changes.status;

                    if (changes.status === "ARCHIVED") {
                        updated.archivedAt = Date.now();
                    } else {
                        delete updated.archivedAt;
                    }
                }

                if (changes.metadata !== undefined) {
                    updated.metadata =
                        this._validateMetadata(
                            changes.metadata
                        );
                }

                updated.updatedAt = Date.now();

                this.records.set(id, updated);

                this.metrics.updated++;

                return this._clone(updated);
            });
        });
    }

    // ==========================================
    // ARCHIVE
    // ==========================================

    async archive(id) {
        this._validateId(id);

        return this._withMutation(async () => {
            return this._commitMutation(async () => {
                const record = this.records.get(id);

                if (!record) {
                    return false;
                }

                if (record.status === "ARCHIVED") {
                    return true;
                }

                record.status = "ARCHIVED";
                record.archivedAt = Date.now();
                record.updatedAt = Date.now();

                this.metrics.archived++;

                return true;
            });
        });
    }

    // ==========================================
    // RESTORE ARCHIVED RECORD
    // ==========================================

    async unarchive(id, status = "REGISTERED") {
        this._validateId(id);

        if (
            !STATUSES.includes(status) ||
            status === "ARCHIVED"
        ) {
            throw new TypeError(
                "Invalid unarchive status"
            );
        }

        return this._withMutation(async () => {
            return this._commitMutation(async () => {
                const record = this.records.get(id);

                if (!record) {
                    return false;
                }

                if (record.status !== "ARCHIVED") {
                    return false;
                }

                record.status = status;
                record.updatedAt = Date.now();

                delete record.archivedAt;

                this.metrics.updated++;

                return true;
            });
        });
    }

    // ==========================================
    // REMOVE
    // ==========================================

    async remove(id) {
        this._validateId(id);

        return this._withMutation(async () => {
            return this._commitMutation(async () => {
                if (!this.records.has(id)) {
                    return false;
                }

                this.records.delete(id);

                this.metrics.removed++;

                return true;
            });
        });
    }

    // ==========================================
    // GET
    // ==========================================

    get(id) {
        this._assertActive();

        const record = this.records.get(id);

        return record
            ? this._clone(record)
            : null;
    }

    // ==========================================
    // EXISTS
    // ==========================================

    exists(id) {
        this._assertActive();

        return this.records.has(id);
    }

    // ==========================================
    // LIST
    // ==========================================

    list(options = {}) {
        this._assertActive();

        let records = Array.from(
            this.records.values()
        );

        if (options.type !== undefined) {
            records = records.filter(
                record => record.type === options.type
            );
        }

        if (options.provider !== undefined) {
            records = records.filter(
                record => record.provider === options.provider
            );
        }

        if (options.status !== undefined) {
            records = records.filter(
                record => record.status === options.status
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

            records = records.slice(
                0,
                options.limit
            );
        }

        return this._clone(records);
    }

    // ==========================================
    // FILTER
    // ==========================================

    filter(type) {
        this._assertActive();

        if (
            typeof type !== "string" ||
            !type.trim()
        ) {
            throw new TypeError(
                "Filter type must be a non-empty string"
            );
        }

        return this.list({
            type: type.trim()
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

        const query = keyword
            .trim()
            .toLowerCase();

        return this._clone(
            this.list().filter(record => {
                return [
                    record.id,
                    record.type,
                    record.name,
                    record.version,
                    record.provider,
                    record.target
                ].some(value =>
                    typeof value === "string" &&
                    value.toLowerCase().includes(query)
                );
            })
        );
    }

    // ==========================================
    // INITIALIZE / RECOVERY
    // ==========================================

    async initialize(options = {}) {
        this._assertActive();

        return this._withMutation(async () => {
            if (
                this.initialized &&
                options.force !== true
            ) {
                return this.statistics();
            }

            if (!this.storage) {
                this.initialized = true;

                await this.warmCache();

                return this.statistics();
            }

            const data = await this.storage.get(
                "deploy.registry"
            );

            if (
                data === null ||
                data === undefined
            ) {
                this.initialized = true;

                await this.warmCache();

                return this.statistics();
            }

            const storedRecords = Array.isArray(data)
                ? data
                : data.records;

            if (!Array.isArray(storedRecords)) {
                throw new Error(
                    "Invalid registry storage format"
                );
            }

            if (
                storedRecords.length >
                this.options.maxRecords
            ) {
                throw new Error(
                    "Stored registry exceeds maximum capacity"
                );
            }

            const restored = new Map();

            for (const item of storedRecords) {
                const record = this._validateRecord(item);

                if (
                    restored.has(record.id)
                ) {
                    throw new Error(
                        `Duplicate registry ID: ${record.id}`
                    );
                }

                // Preserve original timestamps.
                if (
                    Number.isSafeInteger(item.createdAt) &&
                    item.createdAt > 0
                ) {
                    record.createdAt = item.createdAt;
                }

                if (
                    Number.isSafeInteger(item.updatedAt) &&
                    item.updatedAt > 0
                ) {
                    record.updatedAt = item.updatedAt;
                }

                if (
                    item.archivedAt !== undefined
                ) {
                    if (
                        !Number.isSafeInteger(item.archivedAt) ||
                        item.archivedAt <= 0
                    ) {
                        throw new Error(
                            "Invalid archivedAt timestamp"
                        );
                    }

                    record.archivedAt = item.archivedAt;
                }

                restored.set(record.id, record);
            }

            const previousRecords = this.records;

            this.records = restored;

            try {
                await this._persistSnapshot(
                    this._snapshot()
                );

                await this.warmCache();
            } catch (error) {
                this.records = previousRecords;

                throw error;
            }

            if (
                !Array.isArray(data) &&
                data.metrics &&
                typeof data.metrics === "object"
            ) {
                for (const key of Object.keys(this.metrics)) {
                    const value = data.metrics[key];

                    if (
                        Number.isSafeInteger(value) &&
                        value >= 0
                    ) {
                        this.metrics[key] = value;
                    }
                }
            }

            this.initialized = true;

            return this.statistics();
        });
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    statistics() {
        this._assertActive();

        const statuses = {};

        for (const status of STATUSES) {
            statuses[status] = 0;
        }

        for (const record of this.records.values()) {
            statuses[record.status]++;
        }

        return {
            total: this.records.size,
            registered: this.metrics.registered,
            updated: this.metrics.updated,
            removed: this.metrics.removed,
            archived: this.metrics.archived,
            statuses
        };
    }

    // ==========================================
    // HEALTH
    // ==========================================

    health() {
        this._assertActive();

        return {
            online: true,
            service: "deploy-registry",
            version: "4.2.0",
            initialized: this.initialized,
            storageAvailable: Boolean(this.storage),
            cacheAvailable: Boolean(this.cache),
            records: this.records.size,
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

        await this.mutationQueue;
        await this.persistenceQueue;

        this.records.clear();

        this.destroyed = true;

        return true;
    }
}

Registry.STATUSES = STATUSES;

module.exports = Registry;
