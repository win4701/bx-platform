
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY HOOKS MANAGER
Version: 4.2.0
====================================================

Features:
- Strict event and callback validation
- Sequential and predictable execution
- Per-hook timeout
- Optional fail-fast execution
- Safe registration and removal
- Execution history and metrics
- Persistent metadata
- Cache synchronization
- Safe snapshots
- Lifecycle management

Important:
Callbacks are runtime functions and cannot be
restored from JSON storage automatically.
====================================================
*/

const crypto = require("crypto");

const DEFAULT_EVENTS = Object.freeze([
    "beforeDeploy",
    "afterDeploy",
    "beforeBuild",
    "afterBuild",
    "beforeRollback",
    "afterRollback",
    "beforeRestore",
    "afterRestore",
    "beforeBackup",
    "afterBackup"
]);

const DEFAULT_OPTIONS = Object.freeze({
    timeout: 30000,
    maxHooksPerEvent: 100,
    maxHistory: 500,
    stopOnError: false
});

class Hooks {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.options = {
            ...DEFAULT_OPTIONS,
            ...(options.options || {})
        };

        this._validateOptions();

        this.hooks = Object.create(null);

        for (const event of DEFAULT_EVENTS) {
            this.hooks[event] = [];
        }

        this.metrics = {
            registered: 0,
            unregistered: 0,
            executed: 0,
            succeeded: 0,
            failed: 0,
            timedOut: 0,
            skipped: 0
        };

        this.history = [];

        this.destroyed = false;
        this.persistenceQueue = Promise.resolve();
    }

    // ==========================================
    // VALIDATION
    // ==========================================

    _validateOptions() {
        const positiveInteger = [
            "timeout",
            "maxHooksPerEvent",
            "maxHistory"
        ];

        for (const key of positiveInteger) {
            const value = this.options[key];

            if (
                !Number.isSafeInteger(value) ||
                value <= 0
            ) {
                throw new TypeError(
                    `Invalid hooks option: ${key}`
                );
            }
        }

        if (typeof this.options.stopOnError !== "boolean") {
            throw new TypeError(
                "stopOnError must be a boolean"
            );
        }
    }

    _assertActive() {
        if (this.destroyed) {
            throw new Error(
                "Hooks manager has been destroyed"
            );
        }
    }

    _assertEvent(event) {
        if (
            typeof event !== "string" ||
            !Object.prototype.hasOwnProperty.call(
                this.hooks,
                event
            )
        ) {
            throw new Error(
                `Unsupported hook event: ${String(event)}`
            );
        }
    }

    _clone(value) {
        if (value === undefined) {
            return undefined;
        }

        return structuredClone(value);
    }

    _errorMessage(error) {
        if (error instanceof Error) {
            return error.message;
        }

        return String(error);
    }

    // ==========================================
    // HISTORY
    // ==========================================

    _record(entry) {
        this.history.push({
            ...entry,
            timestamp: Date.now()
        });

        if (
            this.history.length >
            this.options.maxHistory
        ) {
            this.history.splice(
                0,
                this.history.length -
                    this.options.maxHistory
            );
        }
    }

    // ==========================================
    // REGISTER
    // ==========================================

    register(event, callback, options = {}) {
        this._assertActive();
        this._assertEvent(event);

        if (typeof callback !== "function") {
            throw new TypeError(
                "Hook callback must be a function"
            );
        }

        if (
            this.hooks[event].length >=
            this.options.maxHooksPerEvent
        ) {
            throw new Error(
                `Maximum hooks reached for ${event}`
            );
        }

        if (
            options.timeout !== undefined &&
            (
                !Number.isSafeInteger(options.timeout) ||
                options.timeout <= 0
            )
        ) {
            throw new TypeError(
                "Hook timeout must be a positive integer"
            );
        }

        if (
            options.once !== undefined &&
            typeof options.once !== "boolean"
        ) {
            throw new TypeError(
                "Hook once must be a boolean"
            );
        }

        if (
            options.priority !== undefined &&
            !Number.isFinite(options.priority)
        ) {
            throw new TypeError(
                "Hook priority must be a finite number"
            );
        }

        const hook = {
            id: crypto.randomUUID(),
            callback,
            createdAt: Date.now(),
            enabled: true,
            once: options.once === true,
            priority: options.priority || 0,
            timeout: options.timeout ||
                this.options.timeout,
            name: typeof options.name === "string"
                ? options.name.slice(0, 100)
                : null
        };

        this.hooks[event].push(hook);

        // Higher priority executes first.
        this.hooks[event].sort(
            (a, b) => b.priority - a.priority
        );

        this.metrics.registered++;

        this._record({
            type: "registered",
            event,
            hookId: hook.id
        });

        return hook.id;
    }

    // ==========================================
    // UNREGISTER
    // ==========================================

    unregister(event, id) {
        this._assertActive();
        this._assertEvent(event);

        if (
            typeof id !== "string" ||
            !id
        ) {
            return false;
        }

        const hooks = this.hooks[event];

        const index = hooks.findIndex(
            hook => hook.id === id
        );

        if (index === -1) {
            return false;
        }

        hooks.splice(index, 1);

        this.metrics.unregistered++;

        this._record({
            type: "unregistered",
            event,
            hookId: id
        });

        return true;
    }

    // ==========================================
    // ENABLE / DISABLE
    // ==========================================

    setEnabled(event, id, enabled) {
        this._assertActive();
        this._assertEvent(event);

        if (typeof enabled !== "boolean") {
            throw new TypeError(
                "enabled must be a boolean"
            );
        }

        const hook = this.hooks[event].find(
            item => item.id === id
        );

        if (!hook) {
            return false;
        }

        hook.enabled = enabled;

        this._record({
            type: enabled ? "enabled" : "disabled",
            event,
            hookId: id
        });

        return true;
    }

    // ==========================================
    // EXECUTION WITH TIMEOUT
    // ==========================================

    async _executeHook(hook, context) {
        let timeoutId;

        const timeoutPromise = new Promise(
            (_, reject) => {
                timeoutId = setTimeout(() => {
                    const error = new Error(
                        `Hook timed out after ${hook.timeout}ms`
                    );

                    error.code = "HOOK_TIMEOUT";

                    reject(error);
                }, hook.timeout);
            }
        );

        try {
            return await Promise.race([
                Promise.resolve().then(
                    () => hook.callback(context)
                ),
                timeoutPromise
            ]);
        } finally {
            clearTimeout(timeoutId);
        }
    }

    // ==========================================
    // EXECUTE
    // ==========================================

    async execute(event, context = {}, options = {}) {
        this._assertActive();
        this._assertEvent(event);

        if (
            context === null ||
            typeof context !== "object" ||
            Array.isArray(context)
        ) {
            throw new TypeError(
                "Hook context must be an object"
            );
        }

        const stopOnError =
            options.stopOnError === undefined
                ? this.options.stopOnError
                : options.stopOnError;

        if (typeof stopOnError !== "boolean") {
            throw new TypeError(
                "stopOnError must be a boolean"
            );
        }

        // Snapshot prevents registration/removal during
        // execution from changing this execution cycle.
        const snapshot = [
            ...this.hooks[event]
        ];

        const results = [];

        for (let index = 0; index < snapshot.length; index++) {
            const hook = snapshot[index];

            if (!hook.enabled) {
                this.metrics.skipped++;

                results.push({
                    id: hook.id,
                    success: false,
                    skipped: true,
                    reason: "Hook disabled"
                });

                continue;
            }

            // A hook may have been removed after snapshot.
            // Do not execute removed hooks.
            if (
                !this.hooks[event].some(
                    current => current.id === hook.id
                )
            ) {
                this.metrics.skipped++;

                results.push({
                    id: hook.id,
                    success: false,
                    skipped: true,
                    reason: "Hook unregistered"
                });

                continue;
            }

            this.metrics.executed++;

            try {
                const result = await this._executeHook(
                    hook,
                    context
                );

                this.metrics.succeeded++;

                results.push({
                    id: hook.id,
                    success: true,
                    result
                });

                this._record({
                    type: "execution",
                    event,
                    hookId: hook.id,
                    success: true
                });
            } catch (error) {
                const timedOut =
                    error && error.code === "HOOK_TIMEOUT";

                this.metrics.failed++;

                if (timedOut) {
                    this.metrics.timedOut++;
                }

                const errorMessage =
                    this._errorMessage(error);

                results.push({
                    id: hook.id,
                    success: false,
                    timedOut,
                    error: errorMessage
                });

                this._record({
                    type: "execution",
                    event,
                    hookId: hook.id,
                    success: false,
                    timedOut,
                    error: errorMessage
                });

                if (stopOnError) {
                    for (
                        let remaining = index + 1;
                        remaining < snapshot.length;
                        remaining++
                    ) {
                        this.metrics.skipped++;

                        results.push({
                            id: snapshot[remaining].id,
                            success: false,
                            skipped: true,
                            reason: "Execution stopped after error"
                        });
                    }

                    break;
                }
            } finally {
                if (hook.once) {
                    this.unregister(event, hook.id);
                }
            }
        }

        return results;
    }

    // ==========================================
    // SHORTCUT METHODS
    // ==========================================

    beforeDeploy(ctx, options) {
        return this.execute("beforeDeploy", ctx, options);
    }

    afterDeploy(ctx, options) {
        return this.execute("afterDeploy", ctx, options);
    }

    beforeBuild(ctx, options) {
        return this.execute("beforeBuild", ctx, options);
    }

    afterBuild(ctx, options) {
        return this.execute("afterBuild", ctx, options);
    }

    beforeRollback(ctx, options) {
        return this.execute("beforeRollback", ctx, options);
    }

    afterRollback(ctx, options) {
        return this.execute("afterRollback", ctx, options);
    }

    beforeRestore(ctx, options) {
        return this.execute("beforeRestore", ctx, options);
    }

    afterRestore(ctx, options) {
        return this.execute("afterRestore", ctx, options);
    }

    beforeBackup(ctx, options) {
        return this.execute("beforeBackup", ctx, options);
    }

    afterBackup(ctx, options) {
        return this.execute("afterBackup", ctx, options);
    }

    // ==========================================
    // CLEAR
    // ==========================================

    clear(event) {
        this._assertActive();

        if (event !== undefined && event !== null) {
            this._assertEvent(event);

            const count = this.hooks[event].length;

            this.hooks[event] = [];

            this.metrics.unregistered += count;

            this._record({
                type: "cleared",
                event,
                count
            });

            return true;
        }

        for (const key of Object.keys(this.hooks)) {
            this.metrics.unregistered +=
                this.hooks[key].length;

            this.hooks[key] = [];
        }

        this._record({
            type: "cleared",
            event: null
        });

        return true;
    }

    // ==========================================
    // LIST
    // ==========================================

    _serializeHook(hook) {
        return {
            id: hook.id,
            createdAt: hook.createdAt,
            enabled: hook.enabled,
            once: hook.once,
            priority: hook.priority,
            timeout: hook.timeout,
            name: hook.name
        };
    }

    list(event = null) {
        this._assertActive();

        if (event !== null) {
            this._assertEvent(event);

            return this.hooks[event].map(
                hook => this._serializeHook(hook)
            );
        }

        const result = {};

        for (const key of Object.keys(this.hooks)) {
            result[key] = this.hooks[key].map(
                hook => this._serializeHook(hook)
            );
        }

        return result;
    }

    // ==========================================
    // PERSISTENCE SNAPSHOT
    // ==========================================

    _snapshot() {
        const events = {};

        for (const event of Object.keys(this.hooks)) {
            events[event] = this.hooks[event].map(
                hook => this._serializeHook(hook)
            );
        }

        return {
            version: "4.2.0",
            events,
            metrics: { ...this.metrics },
            updatedAt: Date.now()
        };
    }

    // ==========================================
    // PERSIST
    // ==========================================

    async persist() {
        this._assertActive();

        if (!this.storage) {
            return false;
        }

        const snapshot = this._snapshot();

        const operation = this.persistenceQueue.then(
            () => this.storage.set(
                "deploy.hooks",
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
            "deploy.hooks",
            this._snapshot()
        );

        return true;
    }

    // ==========================================
    // RESTORE METADATA
    // ==========================================

    async restoreMetadata() {
        this._assertActive();

        if (!this.storage) {
            return {
                restored: false,
                reason: "Storage unavailable"
            };
        }

        const data = await this.storage.get(
            "deploy.hooks"
        );

        if (
            !data ||
            typeof data !== "object" ||
            data.version !== "4.2.0" ||
            !data.events ||
            typeof data.events !== "object"
        ) {
            return {
                restored: false,
                reason: "No compatible metadata"
            };
        }

        // Callback functions cannot be reconstructed from
        // persisted metadata. Only return the saved metadata.
        return {
            restored: false,
            metadataAvailable: true,
            reason: "Callbacks require explicit re-registration",
            metadata: this._clone(data)
        };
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

    clearHistory() {
        this._assertActive();

        this.history = [];

        return true;
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    statistics() {
        this._assertActive();

        const events = Object.keys(this.hooks);

        const activeHooks = events.reduce(
            (total, event) => {
                return total + this.hooks[event].length;
            },
            0
        );

        const enabledHooks = events.reduce(
            (total, event) => {
                return total + this.hooks[event].filter(
                    hook => hook.enabled
                ).length;
            },
            0
        );

        return {
            events: events.length,
            activeHooks,
            enabledHooks,
            registered: this.metrics.registered,
            unregistered: this.metrics.unregistered,
            executed: this.metrics.executed,
            succeeded: this.metrics.succeeded,
            failed: this.metrics.failed,
            timedOut: this.metrics.timedOut,
            skipped: this.metrics.skipped,
            historyEntries: this.history.length
        };
    }

    // ==========================================
    // HEALTH
    // ==========================================

    health() {
        this._assertActive();

        return {
            online: true,
            service: "deploy-hooks",
            version: "4.2.0",
            storageAvailable: Boolean(this.storage),
            cacheAvailable: Boolean(this.cache),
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

        for (const event of Object.keys(this.hooks)) {
            this.hooks[event] = [];
        }

        this.history = [];

        this.destroyed = true;

        return true;
    }
}

module.exports = Hooks;
