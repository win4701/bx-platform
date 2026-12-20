
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STATE
Version: 4.2.0
====================================================

Features:
- Backward-compatible state API
- Safe key validation
- Prototype pollution protection
- Browser and Node.js support
- State change subscriptions
- Atomic update validation
- Batch updates
- Snapshot support
- Lifecycle management
- Health monitoring

====================================================
*/

(function initializeGovernanceState(root) {

    const VERSION = "4.2.0";

    const FORBIDDEN_KEYS = new Set([
        "__proto__",
        "prototype",
        "constructor"
    ]);

    class GovernanceState {

        constructor(options = {}) {
            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "State options must be an object"
                );
            }

            this.state = Object.create(null);

            this.listeners = new Set();

            this.version = VERSION;

            this.revision = 0;

            this.destroyed = false;

            this.createdAt = Date.now();

            this.lastUpdatedAt = null;

            this.listenerErrors = 0;

            this.lastListenerError = null;

            this.maxListeners =
                options.maxListeners === undefined
                    ? 100
                    : options.maxListeners;

            if (
                !Number.isSafeInteger(this.maxListeners) ||
                this.maxListeners < 1
            ) {
                throw new TypeError(
                    "maxListeners must be a positive safe integer"
                );
            }
        }

        // ============================================
        // INTERNAL VALIDATION
        // ============================================

        _assertActive() {
            if (this.destroyed) {
                throw new Error(
                    "Governance State has been destroyed"
                );
            }
        }

        _validateKey(key) {
            if (
                typeof key !== "string" ||
                key.length === 0 ||
                key.trim() !== key
            ) {
                throw new TypeError(
                    "State key must be a non-empty trimmed string"
                );
            }

            if (
                key.length > 256 ||
                /[\u0000-\u001f\u007f]/.test(key)
            ) {
                throw new TypeError(
                    "Invalid state key"
                );
            }

            if (FORBIDDEN_KEYS.has(key)) {
                throw new TypeError(
                    `Forbidden state key: ${key}`
                );
            }

            return key;
        }

        _validateValues(values) {
            if (
                values === null ||
                typeof values !== "object" ||
                Array.isArray(values)
            ) {
                throw new TypeError(
                    "State values must be an object"
                );
            }

            const entries = Object.entries(values);

            for (const [key] of entries) {
                this._validateKey(key);
            }

            return entries;
        }

        _emit(event) {
            const payload = Object.freeze({
                ...event,
                revision: this.revision,
                timestamp: Date.now()
            });

            for (const listener of this.listeners) {
                try {
                    listener(payload);
                } catch (error) {
                    this.listenerErrors++;

                    this.lastListenerError = {
                        message:
                            error?.message ||
                            "State listener failed",
                        timestamp: Date.now()
                    };
                }
            }
        }

        _changed(type, changes) {
            this.revision++;

            this.lastUpdatedAt = Date.now();

            this._emit({
                type,
                changes
            });
        }

        // ============================================
        // SET
        // ============================================

        set(key, value) {
            this._assertActive();

            this._validateKey(key);

            const existed =
                Object.prototype.hasOwnProperty.call(
                    this.state,
                    key
                );

            const previous = existed
                ? this.state[key]
                : undefined;

            this.state[key] = value;

            this._changed("set", [{
                key,
                previous,
                value,
                existed
            }]);

            return value;
        }

        // ============================================
        // GET
        // ============================================

        get(key, fallback = null) {
            this._assertActive();

            this._validateKey(key);

            return Object.prototype.hasOwnProperty.call(
                this.state,
                key
            )
                ? this.state[key]
                : fallback;
        }

        // ============================================
        // HAS
        // ============================================

        has(key) {
            this._assertActive();

            this._validateKey(key);

            return Object.prototype.hasOwnProperty.call(
                this.state,
                key
            );
        }

        // ============================================
        // REMOVE
        // ============================================

        remove(key) {
            this._assertActive();

            this._validateKey(key);

            if (
                !Object.prototype.hasOwnProperty.call(
                    this.state,
                    key
                )
            ) {
                return true;
            }

            const previous = this.state[key];

            delete this.state[key];

            this._changed("remove", [{
                key,
                previous
            }]);

            return true;
        }

        // ============================================
        // UPDATE
        // ============================================

        update(values = {}) {
            this._assertActive();

            const entries = this._validateValues(values);

            if (entries.length === 0) {
                return this.all();
            }

            const changes = entries.map(([key, value]) => ({
                key,
                previous: Object.prototype.hasOwnProperty.call(
                    this.state,
                    key
                )
                    ? this.state[key]
                    : undefined,
                value,
                existed: Object.prototype.hasOwnProperty.call(
                    this.state,
                    key
                )
            }));

            // All keys are validated before mutation.
            for (const [key, value] of entries) {
                this.state[key] = value;
            }

            this._changed("update", changes);

            return this.all();
        }

        // ============================================
        // BATCH
        // ============================================

        batch(operations = []) {
            this._assertActive();

            if (!Array.isArray(operations)) {
                throw new TypeError(
                    "Batch operations must be an array"
                );
            }

            const prepared = operations.map(operation => {
                if (
                    !operation ||
                    typeof operation !== "object" ||
                    Array.isArray(operation)
                ) {
                    throw new TypeError(
                        "Invalid batch operation"
                    );
                }

                const type = operation.type;

                if (type === "set") {
                    this._validateKey(operation.key);

                    return {
                        type,
                        key: operation.key,
                        value: operation.value
                    };
                }

                if (type === "remove") {
                    this._validateKey(operation.key);

                    return {
                        type,
                        key: operation.key
                    };
                }

                throw new TypeError(
                    `Unsupported batch operation: ${type}`
                );
            });

            if (prepared.length === 0) {
                return this.all();
            }

            const changes = [];

            for (const operation of prepared) {
                const existed =
                    Object.prototype.hasOwnProperty.call(
                        this.state,
                        operation.key
                    );

                const previous = existed
                    ? this.state[operation.key]
                    : undefined;

                if (operation.type === "set") {
                    this.state[operation.key] = operation.value;

                    changes.push({
                        type: "set",
                        key: operation.key,
                        previous,
                        value: operation.value,
                        existed
                    });
                } else {
                    delete this.state[operation.key];

                    if (existed) {
                        changes.push({
                            type: "remove",
                            key: operation.key,
                            previous
                        });
                    }
                }
            }

            if (changes.length > 0) {
                this._changed("batch", changes);
            }

            return this.all();
        }

        // ============================================
        // RESET
        // ============================================

        reset() {
            this._assertActive();

            const previous = this.state;

            const keys = Object.keys(previous);

            if (keys.length === 0) {
                return true;
            }

            this.state = Object.create(null);

            this._changed("reset", [{
                keys
            }]);

            return true;
        }

        // ============================================
        // ALL
        // ============================================

        all() {
            this._assertActive();

            return Object.assign(
                Object.create(null),
                this.state
            );
        }

        // ============================================
        // SNAPSHOT
        // ============================================

        snapshot() {
            this._assertActive();

            return Object.freeze({
                version: this.revision,
                timestamp: Date.now(),
                state: Object.freeze(this.all())
            });
        }

        // ============================================
        // KEYS
        // ============================================

        keys() {
            this._assertActive();

            return Object.keys(this.state);
        }

        // ============================================
        // COUNT
        // ============================================

        count() {
            this._assertActive();

            return Object.keys(this.state).length;
        }

        // ============================================
        // SUBSCRIBE
        // ============================================

        subscribe(listener) {
            this._assertActive();

            if (typeof listener !== "function") {
                throw new TypeError(
                    "State listener must be a function"
                );
            }

            if (this.listeners.size >= this.maxListeners) {
                throw new Error(
                    "Maximum state listeners reached"
                );
            }

            this.listeners.add(listener);

            let active = true;

            return () => {
                if (!active) {
                    return false;
                }

                active = false;

                return this.listeners.delete(listener);
            };
        }

        // ============================================
        // CLEAR LISTENERS
        // ============================================

        clearListeners() {
            this._assertActive();

            const count = this.listeners.size;

            this.listeners.clear();

            return count;
        }

        // ============================================
        // HEALTH
        // ============================================

        health() {
            return {
                module: "state",
                version: VERSION,
                status: this.destroyed
                    ? "destroyed"
                    : "ready",
                entries: this.destroyed
                    ? 0
                    : Object.keys(this.state).length,
                listeners: this.listeners.size,
                revision: this.revision,
                listenerErrors: this.listenerErrors,
                lastListenerError: this.lastListenerError,
                createdAt: this.createdAt,
                lastUpdatedAt: this.lastUpdatedAt,
                timestamp: Date.now()
            };
        }

        // ============================================
        // DESTROY
        // ============================================

        destroy() {
            if (this.destroyed) {
                return true;
            }

            this.state = Object.create(null);

            this.listeners.clear();

            this.destroyed = true;

            return true;
        }
    }

    // ================================================
    // DEFAULT INSTANCE
    // ================================================

    const instance = new GovernanceState();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceState = instance;
        root.GovernanceStateClass = GovernanceState;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;

        module.exports.State = instance;
        module.exports.GovernanceState = GovernanceState;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
