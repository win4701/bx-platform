
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STORAGE
Version: 4.2.0
====================================================

Features:
- Browser localStorage support
- Node.js compatibility
- Memory fallback
- Injectable storage adapter
- Namespace isolation
- Safe JSON serialization
- Corrupted data handling
- Storage health monitoring
- Backward-compatible API
- CommonJS and browser exports

====================================================
*/

(function initializeGovernanceStorage(root) {

    const VERSION = "4.2.0";

    const DEFAULT_NAMESPACE = "bx-governance";

    // ================================================
    // MEMORY STORAGE
    // ================================================

    class MemoryStorage {

        constructor() {
            this.data = new Map();
        }

        get length() {
            return this.data.size;
        }

        key(index) {
            return Array.from(this.data.keys())[index] ?? null;
        }

        getItem(key) {
            return this.data.has(String(key))
                ? this.data.get(String(key))
                : null;
        }

        setItem(key, value) {
            this.data.set(String(key), String(value));
        }

        removeItem(key) {
            this.data.delete(String(key));
        }

        clear() {
            this.data.clear();
        }
    }

    // ================================================
    // STORAGE DETECTION
    // ================================================

    function getBrowserStorage() {
        try {
            if (!root) {
                return null;
            }

            const storage = root.localStorage;

            if (
                !storage ||
                typeof storage.getItem !== "function" ||
                typeof storage.setItem !== "function" ||
                typeof storage.removeItem !== "function" ||
                typeof storage.key !== "function"
            ) {
                return null;
            }

            // Verify that storage is accessible.
            const testKey =
                `__bx_governance_test_${Date.now()}_${Math.random()}`;

            storage.setItem(testKey, "1");
            storage.removeItem(testKey);

            return storage;
        } catch (_) {
            return null;
        }
    }

    // ================================================
    // GOVERNANCE STORAGE
    // ================================================

    class GovernanceStorage {

        constructor(
            namespace = DEFAULT_NAMESPACE,
            options = {}
        ) {
            if (
                typeof namespace !== "string" ||
                !namespace.trim()
            ) {
                throw new TypeError(
                    "Storage namespace must be a non-empty string"
                );
            }

            if (
                namespace.length > 128 ||
                /[\u0000-\u001f\u007f]/.test(namespace)
            ) {
                throw new TypeError(
                    "Invalid storage namespace"
                );
            }

            if (
                options === null ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "Storage options must be an object"
                );
            }

            this.namespace = namespace.trim();

            this.version = VERSION;

            this.memoryStorage = new MemoryStorage();

            this.storageErrors = 0;

            this.lastError = null;

            this.lastOperationAt = null;

            this.destroyed = false;

            if (options.storage !== undefined) {
                this._validateAdapter(options.storage);

                this.storage = options.storage;
                this.backend = "custom";
            } else {
                const browserStorage = getBrowserStorage();

                if (browserStorage) {
                    this.storage = browserStorage;
                    this.backend = "localStorage";
                } else {
                    this.storage = this.memoryStorage;
                    this.backend = "memory";
                }
            }
        }

        // ============================================
        // ADAPTER VALIDATION
        // ============================================

        _validateAdapter(storage) {
            const methods = [
                "getItem",
                "setItem",
                "removeItem",
                "key"
            ];

            if (
                !storage ||
                typeof storage !== "object"
            ) {
                throw new TypeError(
                    "Invalid storage adapter"
                );
            }

            for (const method of methods) {
                if (typeof storage[method] !== "function") {
                    throw new TypeError(
                        `Storage adapter must implement ${method}()`
                    );
                }
            }
        }

        // ============================================
        // STATE
        // ============================================

        _assertActive() {
            if (this.destroyed) {
                throw new Error(
                    "Governance Storage has been destroyed"
                );
            }
        }

        _recordSuccess() {
            this.lastOperationAt = Date.now();
            this.lastError = null;
        }

        _recordError(error) {
            this.storageErrors++;

            this.lastError = {
                message: error?.message || "Storage operation failed",
                timestamp: Date.now()
            };

            this.lastOperationAt = Date.now();
        }

        _execute(operation) {
            this._assertActive();

            try {
                const result = operation();

                this._recordSuccess();

                return result;
            } catch (error) {
                this._recordError(error);

                throw error;
            }
        }

        // ============================================
        // KEY VALIDATION
        // ============================================

        _validateName(name) {
            if (
                typeof name !== "string" ||
                !name.trim()
            ) {
                throw new TypeError(
                    "Storage key name must be a non-empty string"
                );
            }

            if (
                name.length > 512 ||
                /[\u0000-\u001f\u007f]/.test(name)
            ) {
                throw new TypeError(
                    "Invalid storage key name"
                );
            }

            return name;
        }

        // ============================================
        // KEY
        // ============================================

        key(name) {
            this._assertActive();

            const validName = this._validateName(name);

            return `${this.namespace}:${validName}`;
        }

        // ============================================
        // SERIALIZATION
        // ============================================

        _serialize(value) {
            if (value === undefined) {
                throw new TypeError(
                    "Cannot store undefined values"
                );
            }

            let serialized;

            try {
                serialized = JSON.stringify(value);
            } catch (error) {
                throw new TypeError(
                    `Unable to serialize storage value: ${error.message}`
                );
            }

            if (serialized === undefined) {
                throw new TypeError(
                    "Storage value is not JSON serializable"
                );
            }

            return serialized;
        }

        _deserialize(value, fallback) {
            if (value === null) {
                return fallback;
            }

            try {
                return JSON.parse(value);
            } catch (_) {
                return fallback;
            }
        }

        // ============================================
        // SET
        // ============================================

        set(name, value) {
            const storageKey = this.key(name);
            const serialized = this._serialize(value);

            return this._execute(() => {
                this.storage.setItem(
                    storageKey,
                    serialized
                );

                return value;
            });
        }

        // ============================================
        // GET
        // ============================================

        get(name, fallback = null) {
            const storageKey = this.key(name);

            return this._execute(() => {
                const value = this.storage.getItem(storageKey);

                return this._deserialize(
                    value,
                    fallback
                );
            });
        }

        // ============================================
        // HAS
        // ============================================

        has(name) {
            const storageKey = this.key(name);

            return this._execute(() => {
                return (
                    this.storage.getItem(storageKey) !== null
                );
            });
        }

        // ============================================
        // REMOVE
        // ============================================

        remove(name) {
            const storageKey = this.key(name);

            return this._execute(() => {
                this.storage.removeItem(storageKey);

                return true;
            });
        }

        // ============================================
        // INTERNAL KEY COLLECTION
        // ============================================

        _collectKeys() {
            const prefix = `${this.namespace}:`;
            const result = [];

            const length = Number(this.storage.length) || 0;

            for (let index = 0; index < length; index++) {
                const currentKey = this.storage.key(index);

                if (
                    typeof currentKey === "string" &&
                    currentKey.startsWith(prefix)
                ) {
                    result.push(currentKey);
                }
            }

            return result;
        }

        // ============================================
        // CLEAR
        // ============================================

        clear() {
            return this._execute(() => {
                const keys = this._collectKeys();

                for (const storageKey of keys) {
                    this.storage.removeItem(storageKey);
                }

                return true;
            });
        }

        // ============================================
        // KEYS
        // ============================================

        keys() {
            return this._execute(() => {
                return this._collectKeys();
            });
        }

        // ============================================
        // COUNT
        // ============================================

        count() {
            return this._execute(() => {
                return this._collectKeys().length;
            });
        }

        // ============================================
        // EXPORT NAMESPACE DATA
        // ============================================

        export() {
            return this._execute(() => {
                const keys = this._collectKeys();
                const result = {};

                for (const storageKey of keys) {
                    const value = this.storage.getItem(storageKey);

                    const name = storageKey.slice(
                        this.namespace.length + 1
                    );

                    result[name] = this._deserialize(
                        value,
                        null
                    );
                }

                return result;
            });
        }

        // ============================================
        // IMPORT NAMESPACE DATA
        // ============================================

        import(data, options = {}) {
            this._assertActive();

            if (
                !data ||
                typeof data !== "object" ||
                Array.isArray(data)
            ) {
                throw new TypeError(
                    "Import data must be a plain object"
                );
            }

            const replace = options.replace === true;

            const entries = Object.entries(data);

            // Validate all entries before writing.
            const prepared = entries.map(([name, value]) => ({
                key: this.key(name),
                value: this._serialize(value)
            }));

            return this._execute(() => {
                if (replace) {
                    const existing = this._collectKeys();

                    for (const key of existing) {
                        this.storage.removeItem(key);
                    }
                }

                for (const entry of prepared) {
                    this.storage.setItem(
                        entry.key,
                        entry.value
                    );
                }

                return {
                    imported: prepared.length,
                    replaced: replace
                };
            });
        }

        // ============================================
        // HEALTH
        // ============================================

        health() {
            this._assertActive();

            let entries = null;
            let accessible = true;
            let error = null;

            try {
                entries = this._collectKeys();
            } catch (caught) {
                accessible = false;

                error =
                    caught?.message ||
                    "Storage health check failed";
            }

            return {
                module: "storage",
                version: VERSION,
                namespace: this.namespace,
                backend: this.backend,
                accessible,
                entries: entries === null ? null : entries.length,
                storageErrors: this.storageErrors,
                lastError: this.lastError,
                lastOperationAt: this.lastOperationAt,
                error,
                status: accessible ? "ready" : "degraded",
                timestamp: Date.now()
            };
        }

        // ============================================
        // DESTROY
        // ============================================

        destroy(options = {}) {
            if (this.destroyed) {
                return true;
            }

            if (options.clear === true) {
                this.clear();
            }

            /*
             * Do not clear shared localStorage or
             * injected adapters automatically.
             */
            this.destroyed = true;

            return true;
        }
    }

    // ================================================
    // DEFAULT INSTANCE
    // ================================================

    const instance = new GovernanceStorage();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceStorage = instance;
        root.GovernanceStorageClass = GovernanceStorage;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;

        module.exports.Storage = instance;
        module.exports.GovernanceStorage = GovernanceStorage;
        module.exports.MemoryStorage = MemoryStorage;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
