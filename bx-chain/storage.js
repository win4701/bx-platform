
"use strict";

/*
====================================================
BXS CHAIN
STORAGE MANAGER
Version: 4.2.0
====================================================

- Namespaced storage
- Persistent backend support
- Memory fallback
- V3 legacy read compatibility
- Per-key operation locking
- Safer batch operations with rollback
- TTL expiration on read
- BigInt-safe increment
- Event subscriptions
- Storage error reporting
- CommonJS and Browser support

Backend contract:
getItem(key)
setItem(key, value)
removeItem(key)
key(index)
length

Backend methods may be synchronous or asynchronous.
====================================================
*/

class ChainStorage {
    static prefix = "bx-chain:v4:";
    static legacyPrefix = "bx-chain:v3:";
    static version = 4;

    static memory = new Map();
    static listeners = new Set();
    static events = new Map();

    static namespace = "default";
    static backend = null;

    static initialized = false;
    static lastError = null;
    static serialize = true;

    static _locks = new Map();
    static _envelopeMarker = "__bx_chain_storage_v4__";

    // ==============================================
    // KEYS
    // ==============================================

    static get storageKey() {
        return `${this.prefix}${this.namespace}:`;
    }

    static get legacyStorageKey() {
        return `${this.legacyPrefix}${this.namespace}:`;
    }

    static key(key) {
        if (
            typeof key !== "string" ||
            !key.trim()
        ) {
            throw new TypeError(
                "Storage key must be a non-empty string"
            );
        }

        return `${this.storageKey}${key.trim()}`;
    }

    static legacyKey(key) {
        if (
            typeof key !== "string" ||
            !key.trim()
        ) {
            throw new TypeError(
                "Storage key must be a non-empty string"
            );
        }

        return `${this.legacyStorageKey}${key.trim()}`;
    }

    // ==============================================
    // BACKEND
    // ==============================================

    static getPersistentStorage() {
        try {
            if (typeof globalThis === "undefined") {
                return null;
            }

            return globalThis.localStorage || null;
        } catch {
            return null;
        }
    }

    static getBackend() {
        return this.backend || this.getPersistentStorage();
    }

    static setBackend(backend) {
        if (backend !== null) {
            const required = [
                "getItem",
                "setItem",
                "removeItem"
            ];

            for (const method of required) {
                if (typeof backend[method] !== "function") {
                    throw new TypeError(
                        `Backend must implement ${method}()`
                    );
                }
            }
        }

        this.backend = backend;
        return this;
    }

    static _assertBackendResult(result, operation) {
        if (result === false) {
            throw new Error(
                `Storage backend rejected ${operation}`
            );
        }

        return result;
    }

    // ==============================================
    // INITIALIZATION
    // ==============================================

    static initialize(options = {}) {
        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Storage options must be an object"
            );
        }

        if (options.namespace !== undefined) {
            this.setNamespace(options.namespace);
        }

        if (options.prefix !== undefined) {
            this.setPrefix(options.prefix);
        }

        if (options.backend !== undefined) {
            this.setBackend(options.backend);
        }

        if (options.serialize !== undefined) {
            this.serialize = Boolean(options.serialize);
        }

        this.initialized = true;
        this.lastError = null;

        this.emit("initialized", {
            namespace: this.namespace,
            persistent: Boolean(this.getBackend()),
            version: this.version
        });

        return this;
    }

    static setNamespace(namespace) {
        if (
            typeof namespace !== "string" ||
            !namespace.trim()
        ) {
            throw new TypeError(
                "Storage namespace must be a non-empty string"
            );
        }

        this.namespace = namespace.trim();
        return this;
    }

    static setPrefix(prefix) {
        if (
            typeof prefix !== "string" ||
            !prefix.trim()
        ) {
            throw new TypeError(
                "Storage prefix must be a non-empty string"
            );
        }

        this.prefix = prefix.trim();
        return this;
    }

    // ==============================================
    // SERIALIZATION
    // ==============================================

    static encode(value) {
        if (!this.serialize) {
            return value;
        }

        const encoded = JSON.stringify({
            version: this.version,
            value
        });

        if (encoded === undefined) {
            throw new TypeError(
                "Value cannot be serialized"
            );
        }

        return encoded;
    }

    static decode(raw) {
        if (raw === null || raw === undefined) {
            return null;
        }

        if (!this.serialize || typeof raw !== "string") {
            return raw;
        }

        let parsed;

        try {
            parsed = JSON.parse(raw);
        } catch {
            // Legacy raw string compatibility.
            return raw;
        }

        if (
            parsed &&
            typeof parsed === "object" &&
            Object.prototype.hasOwnProperty.call(
                parsed,
                "value"
            ) &&
            Object.prototype.hasOwnProperty.call(
                parsed,
                "version"
            )
        ) {
            return parsed.value;
        }

        return parsed;
    }

    // ==============================================
    // TTL
    // ==============================================

    static _encodeTTL(value, expiresAt) {
        return {
            [this._envelopeMarker]: true,
            kind: "ttl",
            expiresAt,
            value
        };
    }

    static _decodeTTL(value) {
        if (
            value &&
            typeof value === "object" &&
            value[this._envelopeMarker] === true &&
            value.kind === "ttl"
        ) {
            return {
                isTTL: true,
                expiresAt: value.expiresAt,
                value: value.value
            };
        }

        return {
            isTTL: false,
            value
        };
    }

    static _isExpiredTTL(decoded) {
        if (!decoded.isTTL) {
            return false;
        }

        return (
            !Number.isFinite(decoded.expiresAt) ||
            decoded.expiresAt <= Date.now()
        );
    }

    // ==============================================
    // RAW STORAGE
    // ==============================================

    static async _readRaw(fullKey) {
        const backend = this.getBackend();

        if (backend) {
            return await backend.getItem(fullKey);
        }

        return this.memory.has(fullKey)
            ? this.memory.get(fullKey)
            : null;
    }

    static async _writeRaw(fullKey, value) {
        const backend = this.getBackend();

        if (backend) {
            const result = await backend.setItem(
                fullKey,
                value
            );

            this._assertBackendResult(result, "setItem");
            return;
        }

        this.memory.set(fullKey, value);
    }

    static async _removeRaw(fullKey) {
        const backend = this.getBackend();

        if (backend) {
            const result = await backend.removeItem(fullKey);

            this._assertBackendResult(result, "removeItem");
            return;
        }

        this.memory.delete(fullKey);
    }

    static async _readDecoded(fullKey) {
        const raw = await this._readRaw(fullKey);

        if (raw === null || raw === undefined) {
            return {
                found: false,
                value: null
            };
        }

        const value = this.decode(raw);
        const ttl = this._decodeTTL(value);

        if (this._isExpiredTTL(ttl)) {
            await this._removeRaw(fullKey);

            return {
                found: false,
                value: null,
                expired: true
            };
        }

        return {
            found: true,
            value: ttl.isTTL ? ttl.value : value
        };
    }

    static async _readWithLegacy(key) {
        const currentKey = this.key(key);

        const current = await this._readDecoded(currentKey);

        if (current.found) {
            return current;
        }

        const legacyKey = this.legacyKey(key);

        const legacy = await this._readDecoded(legacyKey);

        if (legacy.found) {
            return legacy;
        }

        return {
            found: false,
            value: null
        };
    }

    // ==============================================
    // ERROR HANDLING
    // ==============================================

    static _recordError(operation, key, error) {
        this.lastError = error;

        this.emit("error", {
            operation,
            key: key ?? null,
            error
        });
    }

    // ==============================================
    // LOCKING
    // ==============================================

    static async _withKeyLock(key, callback) {
        const previous =
            this._locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this._locks.set(key, current);

        await previous.catch(() => {});

        try {
            return await callback();
        } finally {
            release();

            if (this._locks.get(key) === current) {
                this._locks.delete(key);
            }
        }
    }

    static async _withMultipleLocks(keys, callback) {
        const uniqueKeys = [...new Set(keys)].sort();

        const acquire = async index => {
            if (index >= uniqueKeys.length) {
                return callback();
            }

            return this._withKeyLock(
                uniqueKeys[index],
                () => acquire(index + 1)
            );
        };

        return acquire(0);
    }

    // ==============================================
    // EVENTS
    // ==============================================

    static on(eventName, callback) {
        if (typeof callback !== "function") {
            throw new TypeError(
                "Event callback must be a function"
            );
        }

        if (!this.events.has(eventName)) {
            this.events.set(eventName, new Set());
        }

        this.events.get(eventName).add(callback);

        return () => this.off(eventName, callback);
    }

    static off(eventName, callback) {
        const callbacks = this.events.get(eventName);

        if (!callbacks) {
            return false;
        }

        const removed = callbacks.delete(callback);

        if (callbacks.size === 0) {
            this.events.delete(eventName);
        }

        return removed;
    }

    static emit(eventName, payload) {
        const callbacks = this.events.get(eventName);

        if (!callbacks) {
            return;
        }

        for (const callback of [...callbacks]) {
            try {
                callback(payload);
            } catch (error) {
                this.lastError = error;
            }
        }
    }

    static subscribe(callback) {
        if (typeof callback !== "function") {
            throw new TypeError(
                "Subscriber must be a function"
            );
        }

        this.listeners.add(callback);

        return () => this.listeners.delete(callback);
    }

    static notifyChange(type, key, value) {
        const event = {
            type,
            key,
            value,
            namespace: this.namespace,
            timestamp: Date.now()
        };

        for (const listener of [...this.listeners]) {
            try {
                listener(event);
            } catch (error) {
                this.lastError = error;
            }
        }

        this.emit(type, event);
    }

    // ==============================================
    // GET
    // ==============================================

    static async get(key, fallback = null) {
        this.key(key);

        try {
            const result = await this._readWithLegacy(key);

            return result.found
                ? result.value
                : fallback;
        } catch (error) {
            this._recordError("get", key, error);
            return fallback;
        }
    }

    // ==============================================
    // GET STRICT
    // ==============================================

    static async getStrict(key, fallback = null) {
        this.key(key);

        try {
            const result = await this._readWithLegacy(key);

            return result.found
                ? result.value
                : fallback;
        } catch (error) {
            this._recordError("getStrict", key, error);
            throw error;
        }
    }

    // ==============================================
    // SET
    // ==============================================

    static async set(key, value) {
        const fullKey = this.key(key);

        return this._withKeyLock(fullKey, async () => {
            try {
                const encoded = this.encode(value);

                await this._writeRaw(fullKey, encoded);

                this.lastError = null;
                this.notifyChange("set", key, value);

                return true;
            } catch (error) {
                this._recordError("set", key, error);
                return false;
            }
        });
    }

    // ==============================================
    // SET STRICT
    // ==============================================

    static async setStrict(key, value) {
        const fullKey = this.key(key);

        return this._withKeyLock(fullKey, async () => {
            try {
                const encoded = this.encode(value);

                await this._writeRaw(fullKey, encoded);

                this.lastError = null;
                this.notifyChange("set", key, value);

                return true;
            } catch (error) {
                this._recordError("setStrict", key, error);
                throw error;
            }
        });
    }

    // ==============================================
    // REMOVE
    // ==============================================

    static async remove(key) {
        const fullKey = this.key(key);

        return this._withKeyLock(fullKey, async () => {
            try {
                await this._removeRaw(fullKey);

                // Remove the legacy copy too, if present.
                await this._removeRaw(this.legacyKey(key));

                this.lastError = null;
                this.notifyChange("remove", key, null);

                return true;
            } catch (error) {
                this._recordError("remove", key, error);
                return false;
            }
        });
    }

    // ==============================================
    // HAS
    // ==============================================

    static async has(key) {
        this.key(key);

        try {
            const result = await this._readWithLegacy(key);
            return result.found;
        } catch (error) {
            this._recordError("has", key, error);
            return false;
        }
    }

    // ==============================================
    // MULTI GET
    // ==============================================

    static async getMany(keys, fallback = null) {
        if (!Array.isArray(keys)) {
            throw new TypeError(
                "Keys must be an array"
            );
        }

        const entries = await Promise.all(
            keys.map(async key => [
                key,
                await this.get(key, fallback)
            ])
        );

        return Object.fromEntries(entries);
    }

    // ==============================================
    // MULTI SET
    // ==============================================

    static async setMany(entries) {
        if (
            !entries ||
            typeof entries !== "object" ||
            Array.isArray(entries)
        ) {
            throw new TypeError(
                "Entries must be an object"
            );
        }

        const keys = Object.keys(entries);
        const fullKeys = keys.map(key => this.key(key));

        const result = Object.fromEntries(
            keys.map(key => [key, false])
        );

        if (keys.length === 0) {
            return result;
        }

        return this._withMultipleLocks(
            fullKeys,
            async () => {
                const previous = new Map();
                const written = [];

                try {
                    // Capture the previous raw values.
                    for (let index = 0; index < keys.length; index++) {
                        const key = keys[index];
                        const fullKey = fullKeys[index];

                        previous.set(
                            key,
                            await this._readRaw(fullKey)
                        );
                    }

                    // Prepare all values before writing.
                    const encodedEntries = keys.map(key => [
                        key,
                        this.encode(entries[key])
                    ]);

                    for (const [key, encoded] of encodedEntries) {
                        await this._writeRaw(
                            this.key(key),
                            encoded
                        );

                        written.push(key);
                    }

                    this.lastError = null;

                    for (const key of keys) {
                        result[key] = true;

                        this.notifyChange(
                            "set",
                            key,
                            entries[key]
                        );
                    }

                    return result;
                } catch (error) {
                    this._recordError("setMany", null, error);

                    // Best-effort rollback in reverse order.
                    for (const key of written.reverse()) {
                        try {
                            const oldValue = previous.get(key);

                            if (
                                oldValue === null ||
                                oldValue === undefined
                            ) {
                                await this._removeRaw(this.key(key));
                            } else {
                                await this._writeRaw(
                                    this.key(key),
                                    oldValue
                                );
                            }
                        } catch (rollbackError) {
                            this._recordError(
                                "setMany.rollback",
                                key,
                                rollbackError
                            );
                        }
                    }

                    return result;
                }
            }
        );
    }

    // ==============================================
    // UPDATE
    // ==============================================

    static async update(key, updater, fallback = null) {
        if (typeof updater !== "function") {
            throw new TypeError(
                "Updater must be a function"
            );
        }

        const fullKey = this.key(key);

        return this._withKeyLock(fullKey, async () => {
            try {
                const current = await this.getStrict(
                    key,
                    fallback
                );

                const next = await updater(current);

                const encoded = this.encode(next);

                await this._writeRaw(fullKey, encoded);

                this.lastError = null;
                this.notifyChange("set", key, next);

                return next;
            } catch (error) {
                this._recordError("update", key, error);
                throw error;
            }
        });
    }

    // ==============================================
    // INCREMENT
    // ==============================================

    static async increment(
        key,
        amount = 1,
        initialValue = 0
    ) {
        if (
            !Number.isSafeInteger(amount) ||
            !Number.isSafeInteger(initialValue)
        ) {
            throw new TypeError(
                "Increment values must be safe integers"
            );
        }

        return this.update(
            key,
            current => {
                const value = Number(
                    current ?? initialValue
                );

                if (!Number.isSafeInteger(value)) {
                    throw new TypeError(
                        `Stored value for "${key}" is not a safe integer`
                    );
                }

                const next = value + amount;

                if (!Number.isSafeInteger(next)) {
                    throw new RangeError(
                        "Increment result exceeds safe integer range"
                    );
                }

                return next;
            },
            initialValue
        );
    }

    // ==============================================
    // BIGINT INCREMENT
    // ==============================================

    static async incrementBigInt(
        key,
        amount = 1n,
        initialValue = 0n
    ) {
        let increment;
        let initial;

        try {
            increment = BigInt(amount);
            initial = BigInt(initialValue);
        } catch {
            throw new TypeError(
                "BigInt increment values must be valid integers"
            );
        }

        return this.update(
            key,
            current => {
                let value;

                try {
                    value = BigInt(
                        current ?? initial.toString()
                    );
                } catch {
                    throw new TypeError(
                        `Stored value for "${key}" is not an integer`
                    );
                }

                return (value + increment).toString();
            },
            initial.toString()
        );
    }

    // ==============================================
    // KEYS
    // ==============================================

    static async keys() {
        const prefix = this.storageKey;
        const results = new Set();

        try {
            const backend = this.getBackend();

            if (backend) {
                if (
                    !Number.isSafeInteger(backend.length) ||
                    backend.length < 0 ||
                    typeof backend.key !== "function"
                ) {
                    throw new Error(
                        "Backend does not support key enumeration"
                    );
                }

                // Snapshot the key list because removals may shift indexes.
                const length = backend.length;

                for (let index = 0; index < length; index++) {
                    const fullKey = await backend.key(index);

                    if (
                        typeof fullKey === "string" &&
                        fullKey.startsWith(prefix)
                    ) {
                        results.add(
                            fullKey.slice(prefix.length)
                        );
                    }
                }
            }

            for (const fullKey of this.memory.keys()) {
                if (fullKey.startsWith(prefix)) {
                    results.add(
                        fullKey.slice(prefix.length)
                    );
                }
            }

            return [...results];
        } catch (error) {
            this._recordError("keys", null, error);
            throw error;
        }
    }

    // ==============================================
    // ENTRIES
    // ==============================================

    static async entries() {
        const keys = await this.keys();
        const result = [];

        for (const key of keys) {
            result.push([
                key,
                await this.getStrict(key)
            ]);
        }

        return result;
    }

    // ==============================================
    // CLEAR
    // ==============================================

    static async clear(options = {}) {
        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Clear options must be an object"
            );
        }

        const {
            persistent = true,
            memory = true
        } = options;

        const prefix = this.storageKey;

        try {
            if (persistent) {
                const backend = this.getBackend();

                if (backend) {
                    if (
                        !Number.isSafeInteger(backend.length) ||
                        backend.length < 0 ||
                        typeof backend.key !== "function"
                    ) {
                        throw new Error(
                            "Backend does not support key enumeration"
                        );
                    }

                    const keysToRemove = [];
                    const length = backend.length;

                    for (let index = 0; index < length; index++) {
                        const fullKey = await backend.key(index);

                        if (
                            typeof fullKey === "string" &&
                            fullKey.startsWith(prefix)
                        ) {
                            keysToRemove.push(fullKey);
                        }
                    }

                    for (const fullKey of keysToRemove) {
                        const result = await backend.removeItem(fullKey);

                        this._assertBackendResult(
                            result,
                            "removeItem"
                        );
                    }
                }
            }

            if (memory) {
                for (const fullKey of [...this.memory.keys()]) {
                    if (fullKey.startsWith(prefix)) {
                        this.memory.delete(fullKey);
                    }
                }
            }

            this.lastError = null;
            this.notifyChange("clear", "*", null);

            return true;
        } catch (error) {
            this._recordError("clear", null, error);
            return false;
        }
    }

    // ==============================================
    // JSON ALIASES
    // ==============================================

    static async getJSON(key, fallback = null) {
        return this.get(key, fallback);
    }

    static async setJSON(key, value) {
        return this.set(key, value);
    }

    // ==============================================
    // GET OR SET
    // ==============================================

    static async getOrSet(key, factory, options = {}) {
        if (typeof factory !== "function") {
            throw new TypeError(
                "Factory must be a function"
            );
        }

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "getOrSet options must be an object"
            );
        }

        const {
            fallback = null,
            ttl = 0
        } = options;

        if (
            typeof ttl !== "number" ||
            !Number.isFinite(ttl) ||
            ttl < 0
        ) {
            throw new TypeError(
                "TTL must be a non-negative number"
            );
        }

        const fullKey = this.key(key);

        return this._withKeyLock(
            `getOrSet:${fullKey}`,
            async () => {
                const current = await this._readWithLegacy(key);

                if (current.found) {
                    return current.value;
                }

                const value = await factory();

                const storedValue = ttl > 0
                    ? this._encodeTTL(
                        value,
                        Date.now() + ttl
                    )
                    : value;

                const encoded = this.encode(storedValue);

                await this._writeRaw(fullKey, encoded);

                this.lastError = null;
                this.notifyChange("set", key, storedValue);

                return value;
            }
        );
    }

    // ==============================================
    // PRUNE EXPIRED
    // ==============================================

    static async pruneExpired() {
        const keys = await this.keys();
        let removed = 0;

        for (const key of keys) {
            const fullKey = this.key(key);

            try {
                const raw = await this._readRaw(fullKey);

                if (raw === null || raw === undefined) {
                    continue;
                }

                const value = this.decode(raw);
                const decoded = this._decodeTTL(value);

                if (this._isExpiredTTL(decoded)) {
                    await this._removeRaw(fullKey);
                    removed++;
                }
            } catch (error) {
                this._recordError(
                    "pruneExpired",
                    key,
                    error
                );
            }
        }

        return removed;
    }

    // ==============================================
    // MIGRATION
    // ==============================================

    static async migrateLegacyKey(key) {
        const currentKey = this.key(key);
        const oldKey = this.legacyKey(key);

        return this._withKeyLock(currentKey, async () => {
            try {
                const current = await this._readRaw(currentKey);

                if (
                    current !== null &&
                    current !== undefined
                ) {
                    return false;
                }

                const legacy = await this._readRaw(oldKey);

                if (
                    legacy === null ||
                    legacy === undefined
                ) {
                    return false;
                }

                // Preserve the decoded logical value.
                const value = this.decode(legacy);

                await this._writeRaw(
                    currentKey,
                    this.encode(value)
                );

                this.notifyChange("migrate", key, value);

                return true;
            } catch (error) {
                this._recordError(
                    "migrateLegacyKey",
                    key,
                    error
                );

                throw error;
            }
        });
    }

    // ==============================================
    // ERROR / INFO
    // ==============================================

    static getLastError() {
        return this.lastError;
    }

    static getInfo() {
        let persistent = false;

        try {
            persistent = Boolean(this.getBackend());
        } catch {
            persistent = false;
        }

        return {
            namespace: this.namespace,
            prefix: this.prefix,
            legacyPrefix: this.legacyPrefix,
            version: this.version,
            initialized: this.initialized,
            persistent,
            memoryEntries: this.memory.size,
            activeLocks: this._locks.size,
            lastError: this.lastError
                ? String(
                    this.lastError.message ||
                    this.lastError
                )
                : null
        };
    }

    // ==============================================
    // RESET
    // ==============================================

    static reset(options = {}) {
        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Reset options must be an object"
            );
        }

        const {
            clearMemory = true,
            clearListeners = false,
            clearBackend = false
        } = options;

        if (clearMemory) {
            this.memory.clear();
        }

        if (clearBackend) {
            this.backend = null;
        }

        this.lastError = null;
        this.initialized = false;

        if (clearListeners) {
            this.listeners.clear();
            this.events.clear();
        }

        return this;
    }
}

// ==============================================
// GLOBAL EXPORT
// ==============================================

if (typeof window !== "undefined") {
    window.ChainStorage = ChainStorage;
}

// ==============================================
// COMMONJS EXPORT
// ==============================================

if (
    typeof module !== "undefined" &&
    module.exports
) {
    module.exports = ChainStorage;
}
