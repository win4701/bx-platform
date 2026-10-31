
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ADAPTER REGISTRY
Version: 4.2.1
====================================================

Responsibilities:
- Register and manage bridge adapters.
- Initialize and shutdown adapters safely.
- Track enabled and connected states.
- Serialize operations per adapter.
- Persist metadata only, never live clients.
- Roll back in-memory changes on persistence failure.
- Protect sensitive RPC configuration.
- Report lifecycle and persistence failures.

Storage contract:
  storage.set(key, value)

Optional storage contract:
  storage.get(key)

Cache contract:
  cache.set(key, value)

IMPORTANT:
This registry does not restore live adapters automatically.
Adapters require explicit construction and client factories.
====================================================
*/

// ==================================================
// ERRORS
// ==================================================

class RegistryError extends Error {
    constructor(code, message, details = {}, cause = null) {
        super(message);

        this.name = "RegistryError";
        this.code = code || "REGISTRY_ERROR";
        this.details = details;

        if (cause) {
            this.cause = cause;
        }

        Error.captureStackTrace?.(this, RegistryError);
    }
}

// ==================================================
// HELPERS
// ==================================================

function isPlainObject(value) {
    if (!value || typeof value !== "object") {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function errorMessage(error) {
    return error?.message || String(error);
}

function safeError(error) {
    return {
        code: error?.code || "UNKNOWN_ERROR",
        message: errorMessage(error),
        timestamp: Date.now()
    };
}

function sanitizeRpc(value) {
    if (typeof value !== "string" || !value) {
        return null;
    }

    try {
        const url = new URL(value);

        url.username = "";
        url.password = "";

        for (const key of [...url.searchParams.keys()]) {
            if (
                /key|token|secret|password|auth|credential|api/i.test(key)
            ) {
                url.searchParams.set(key, "[REDACTED]");
            }
        }

        return url.toString();
    } catch {
        return "[CONFIGURED]";
    }
}

// ==================================================
// REGISTRY
// ==================================================

class AdapterRegistry {
    constructor(options = {}) {
        if (!isPlainObject(options)) {
            throw new RegistryError(
                "INVALID_OPTIONS",
                "Registry options must be a plain object."
            );
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.storageKey =
            options.storageKey || "bridge.adapters";

        this.adapters = new Map();

        this.enabledAdapters = new Set();
        this.connectedAdapters = new Set();

        // Per-adapter operation queues.
        this.operations = new Map();

        this.initialized = false;
        this.shuttingDown = false;

        this.lastError = null;
        this.lastPersistedAt = null;

        this.metrics = {
            registered: 0,
            unregistered: 0,
            enabled: 0,
            disabled: 0,
            connected: 0,
            disconnected: 0,
            connectionFailures: 0,
            disconnectionFailures: 0,
            persistenceFailures: 0,
            initializationFailures: 0,
            shutdownFailures: 0
        };
    }

    // ==============================================
    // VALIDATION
    // ==============================================

    _validateId(id) {
        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            throw new RegistryError(
                "INVALID_ADAPTER_ID",
                "Adapter ID must be a non-empty string."
            );
        }

        return id.trim();
    }

    _validateAdapter(adapter) {
        if (
            !adapter ||
            typeof adapter !== "object" ||
            Array.isArray(adapter)
        ) {
            throw new RegistryError(
                "INVALID_ADAPTER",
                "Adapter must be an object."
            );
        }

        const id = this._validateId(adapter.id);

        if (typeof adapter.connect !== "function") {
            throw new RegistryError(
                "INVALID_ADAPTER_CONNECT_METHOD",
                `Adapter '${id}' must implement connect().`
            );
        }

        if (typeof adapter.disconnect !== "function") {
            throw new RegistryError(
                "INVALID_ADAPTER_DISCONNECT_METHOD",
                `Adapter '${id}' must implement disconnect().`
            );
        }

        return id;
    }

    _assertNotShuttingDown(operation) {
        if (this.shuttingDown) {
            throw new RegistryError(
                "REGISTRY_IS_SHUTTING_DOWN",
                `Cannot ${operation} while registry is shutting down.`
            );
        }
    }

    _assertStorage() {
        if (
            this.storage &&
            typeof this.storage.set !== "function"
        ) {
            throw new RegistryError(
                "INVALID_STORAGE",
                "Storage must implement set(key, value)."
            );
        }
    }

    // ==============================================
    // ADAPTER LOOKUP
    // ==============================================

    _getAdapter(id) {
        id = this._validateId(id);

        return this.adapters.get(id) || null;
    }

    get(id) {
        return this._getAdapter(id);
    }

    exists(id) {
        return this.adapters.has(
            this._validateId(id)
        );
    }

    // ==============================================
    // CONNECTION STATE
    // ==============================================

    _isConnected(id) {
        const adapter = this.adapters.get(id);

        if (!adapter) {
            this.connectedAdapters.delete(id);
            return false;
        }

        // The adapter's actual state is authoritative.
        const connected = adapter.connected === true;

        if (connected) {
            this.connectedAdapters.add(id);
        } else {
            this.connectedAdapters.delete(id);
        }

        return connected;
    }

    _syncConnectedState(id) {
        return this._isConnected(id);
    }

    // ==============================================
    // METADATA
    // ==============================================

    _metadata(adapter) {
        const id = adapter.id;

        let rpc = null;

        // Prefer adapter's sanitized status output.
        try {
            if (typeof adapter.status === "function") {
                const status = adapter.status();

                if (
                    status &&
                    typeof status.rpc === "string"
                ) {
                    rpc = status.rpc;
                }
            }
        } catch {
            // Fall back to sanitizing adapter.rpc.
        }

        if (rpc === null) {
            rpc = sanitizeRpc(adapter.rpc);
        }

        return {
            id,
            name: adapter.name || id,
            chainId: adapter.chainId ?? null,
            rpc,
            explorer: adapter.explorer || null,
            enabled: this.enabledAdapters.has(id),
            connected: this._isConnected(id)
        };
    }

    _snapshot() {
        return Array.from(
            this.adapters.values(),
            adapter => this._metadata(adapter)
        );
    }

    // ==============================================
    // PER-ADAPTER LOCK
    // ==============================================

    async _withLock(id, operation) {
        id = this._validateId(id);

        const previous =
            this.operations.get(id) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.operations.set(id, current);

        await previous.catch(() => {});

        try {
            return await operation();
        } finally {
            release();

            if (this.operations.get(id) === current) {
                this.operations.delete(id);
            }
        }
    }

    // ==============================================
    // PERSISTENCE
    // ==============================================

    async _persist() {
        if (!this.storage) {
            return false;
        }

        this._assertStorage();

        const snapshot = this._snapshot();

        try {
            await this.storage.set(
                this.storageKey,
                snapshot
            );

            this.lastPersistedAt = Date.now();
            this.lastError = null;

            return true;
        } catch (error) {
            this.metrics.persistenceFailures++;
            this.lastError = safeError(error);

            throw new RegistryError(
                "PERSISTENCE_FAILED",
                "Failed to persist adapter registry.",
                {
                    storageKey: this.storageKey
                },
                error
            );
        }
    }

    async persist() {
        return this._persist();
    }

    // ==============================================
    // STATE TRANSACTION
    // ==============================================

    _captureState(id) {
        return {
            adapter: this.adapters.get(id),
            enabled: this.enabledAdapters.has(id),
            connected: this.connectedAdapters.has(id)
        };
    }

    _restoreState(id, state) {
        if (state.adapter) {
            this.adapters.set(id, state.adapter);
        } else {
            this.adapters.delete(id);
        }

        if (state.enabled) {
            this.enabledAdapters.add(id);
        } else {
            this.enabledAdapters.delete(id);
        }

        if (state.connected) {
            this.connectedAdapters.add(id);
        } else {
            this.connectedAdapters.delete(id);
        }
    }

    // ==============================================
    // INITIALIZE
    // ==============================================

    async initialize(options = {}) {
        if (!isPlainObject(options)) {
            throw new RegistryError(
                "INVALID_OPTIONS",
                "Initialize options must be an object."
            );
        }

        if (this.initialized) {
            return {
                initialized: true,
                alreadyInitialized: true,
                total: this.adapters.size,
                connected: this.connected().length
            };
        }

        this._assertNotShuttingDown("initialize");

        const strict = options.strict === true;
        const results = [];

        for (const [id] of this.adapters) {
            try {
                await this._withLock(id, async () => {
                    this._assertNotShuttingDown("initialize");

                    const adapter = this.adapters.get(id);

                    if (!adapter) {
                        return;
                    }

                    if (!this.enabledAdapters.has(id)) {
                        results.push({
                            id,
                            success: true,
                            skipped: true,
                            reason: "ADAPTER_DISABLED"
                        });

                        return;
                    }

                    if (this._isConnected(id)) {
                        results.push({
                            id,
                            success: true,
                            alreadyConnected: true
                        });

                        return;
                    }

                    await adapter.connect();

                    if (adapter.connected === false) {
                        throw new RegistryError(
                            "ADAPTER_CONNECTION_STATE_INVALID",
                            `Adapter '${id}' did not enter connected state.`
                        );
                    }

                    this.connectedAdapters.add(id);
                    this.metrics.connected++;

                    results.push({
                        id,
                        success: true
                    });
                });
            } catch (error) {
                this._syncConnectedState(id);

                this.metrics.connectionFailures++;
                this.metrics.initializationFailures++;

                results.push({
                    id,
                    success: false,
                    error: errorMessage(error),
                    code: error.code || "INITIALIZATION_FAILED"
                });
            }
        }

        const failed = results.some(
            result => !result.success
        );

        this.initialized = !failed;

        try {
            await this._persist();
        } catch (error) {
            this.initialized = false;

            results.push({
                id: "registry",
                success: false,
                error: errorMessage(error),
                code: "PERSISTENCE_FAILED"
            });
        }

        const report = {
            initialized: this.initialized,
            total: this.adapters.size,
            enabled: this.enabledAdapters.size,
            connected: this.connected().length,
            failed: results.filter(
                result => !result.success
            ).length,
            results
        };

        if (strict && !report.initialized) {
            throw new RegistryError(
                "REGISTRY_INITIALIZATION_FAILED",
                "One or more adapters failed to initialize.",
                report
            );
        }

        return report;
    }

    // ==============================================
    // SHUTDOWN
    // ==============================================

    async shutdown(options = {}) {
        if (!isPlainObject(options)) {
            throw new RegistryError(
                "INVALID_OPTIONS",
                "Shutdown options must be an object."
            );
        }

        if (this.shuttingDown) {
            throw new RegistryError(
                "REGISTRY_SHUTDOWN_ALREADY_IN_PROGRESS",
                "Registry shutdown is already in progress."
            );
        }

        // Close admission before waiting for adapter locks.
        this.shuttingDown = true;

        const results = [];

        try {
            for (const [id] of this.adapters) {
                try {
                    await this._withLock(id, async () => {
                        const adapter = this.adapters.get(id);

                        if (!adapter || !this._isConnected(id)) {
                            results.push({
                                id,
                                success: true,
                                alreadyDisconnected: true
                            });

                            return;
                        }

                        await adapter.disconnect();

                        if (adapter.connected === true) {
                            throw new RegistryError(
                                "ADAPTER_DISCONNECT_STATE_INVALID",
                                `Adapter '${id}' is still connected after disconnect().`
                            );
                        }

                        this.connectedAdapters.delete(id);
                        this.metrics.disconnected++;

                        results.push({
                            id,
                            success: true
                        });
                    });
                } catch (error) {
                    this._syncConnectedState(id);

                    this.metrics.disconnectionFailures++;
                    this.metrics.shutdownFailures++;

                    results.push({
                        id,
                        success: false,
                        error: errorMessage(error),
                        code: error.code || "SHUTDOWN_FAILED"
                    });
                }
            }

            this.initialized = false;

            try {
                await this._persist();
            } catch (error) {
                results.push({
                    id: "registry",
                    success: false,
                    error: errorMessage(error),
                    code: "PERSISTENCE_FAILED"
                });
            }

            const failed = results.some(
                result => !result.success
            );

            const report = {
                shutdown: !failed,
                disconnected: this.connected().length === 0,
                remainingConnected: this.connected().map(
                    adapter => adapter.id
                ),
                results
            };

            if (options.strict === true && failed) {
                throw new RegistryError(
                    "REGISTRY_SHUTDOWN_FAILED",
                    "One or more adapters failed to shut down.",
                    report
                );
            }

            return report;
        } finally {
            this.shuttingDown = false;
        }
    }

    // ==============================================
    // REGISTER
    // ==============================================

    async register(adapter, options = {}) {
        const id = this._validateAdapter(adapter);

        if (!isPlainObject(options)) {
            throw new RegistryError(
                "INVALID_OPTIONS",
                "Register options must be an object."
            );
        }

        this._assertNotShuttingDown("register");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("register");

            const oldAdapter = this.adapters.get(id);

            if (oldAdapter && options.replace !== true) {
                throw new RegistryError(
                    "ADAPTER_ALREADY_REGISTERED",
                    `Adapter '${id}' is already registered.`
                );
            }

            if (oldAdapter === adapter) {
                return adapter;
            }

            const previousState = this._captureState(id);

            let oldWasConnected = false;

            if (oldAdapter) {
                oldWasConnected = this._isConnected(id);

                if (oldWasConnected) {
                    await oldAdapter.disconnect();

                    if (oldAdapter.connected === true) {
                        throw new RegistryError(
                            "OLD_ADAPTER_DISCONNECT_FAILED",
                            `Existing adapter '${id}' did not disconnect.`
                        );
                    }
                }
            }

            this.adapters.set(id, adapter);

            // New adapters are enabled by default.
            this.enabledAdapters.add(id);
            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                this._restoreState(id, previousState);

                // Best-effort restoration of the old connection.
                if (
                    oldAdapter &&
                    oldWasConnected &&
                    oldAdapter.connected !== true
                ) {
                    try {
                        await oldAdapter.connect();
                    } catch (reconnectError) {
                        this.lastError = safeError(reconnectError);
                    }
                }

                throw error;
            }

            this.metrics.registered++;

            if (oldAdapter) {
                this.metrics.unregistered++;
            }

            return adapter;
        });
    }

    // ==============================================
    // UNREGISTER
    // ==============================================

    async unregister(id) {
        id = this._validateId(id);

        this._assertNotShuttingDown("unregister");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("unregister");

            const adapter = this.adapters.get(id);

            if (!adapter) {
                return false;
            }

            const previousState = this._captureState(id);

            if (this._isConnected(id)) {
                await adapter.disconnect();

                if (adapter.connected === true) {
                    throw new RegistryError(
                        "ADAPTER_DISCONNECT_FAILED",
                        `Adapter '${id}' did not disconnect.`
                    );
                }
            }

            this.adapters.delete(id);
            this.enabledAdapters.delete(id);
            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                this._restoreState(id, previousState);

                // The adapter may already be disconnected.
                // Restore its previous connection best-effort.
                if (
                    previousState.connected &&
                    adapter.connected !== true
                ) {
                    try {
                        await adapter.connect();
                    } catch (reconnectError) {
                        this.lastError = safeError(reconnectError);
                    }
                }

                throw error;
            }

            this.metrics.unregistered++;

            if (previousState.enabled) {
                this.metrics.disabled++;
            }

            if (previousState.connected) {
                this.metrics.disconnected++;
            }

            return true;
        });
    }

    // ==============================================
    // ENABLE
    // ==============================================

    async enable(id) {
        id = this._validateId(id);

        this._assertNotShuttingDown("enable");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("enable");

            if (!this.adapters.has(id)) {
                return false;
            }

            if (this.enabledAdapters.has(id)) {
                return true;
            }

            this.enabledAdapters.add(id);

            try {
                await this._persist();
            } catch (error) {
                this.enabledAdapters.delete(id);
                throw error;
            }

            this.metrics.enabled++;

            return true;
        });
    }

    // ==============================================
    // DISABLE
    // ==============================================

    async disable(id) {
        id = this._validateId(id);

        this._assertNotShuttingDown("disable");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("disable");

            const adapter = this.adapters.get(id);

            if (!adapter) {
                return false;
            }

            if (!this.enabledAdapters.has(id)) {
                return true;
            }

            const wasConnected = this._isConnected(id);

            if (wasConnected) {
                await adapter.disconnect();

                if (adapter.connected === true) {
                    throw new RegistryError(
                        "ADAPTER_DISCONNECT_FAILED",
                        `Adapter '${id}' did not disconnect.`
                    );
                }

                this.connectedAdapters.delete(id);
            }

            this.enabledAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                this.enabledAdapters.add(id);

                // Reconnect best-effort if persistence failed.
                if (wasConnected && adapter.connected !== true) {
                    try {
                        await adapter.connect();
                        this.connectedAdapters.add(id);
                    } catch (reconnectError) {
                        this.lastError = safeError(reconnectError);
                    }
                }

                throw error;
            }

            this.metrics.disabled++;

            if (wasConnected) {
                this.metrics.disconnected++;
            }

            return true;
        });
    }

    // ==============================================
    // CONNECT
    // ==============================================

    async connect(id) {
        id = this._validateId(id);

        this._assertNotShuttingDown("connect");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("connect");

            const adapter = this.adapters.get(id);

            if (!adapter) {
                throw new RegistryError(
                    "ADAPTER_NOT_FOUND",
                    `Adapter '${id}' was not found.`
                );
            }

            if (!this.enabledAdapters.has(id)) {
                throw new RegistryError(
                    "ADAPTER_DISABLED",
                    `Adapter '${id}' is disabled.`
                );
            }

            if (this._isConnected(id)) {
                return true;
            }

            try {
                await adapter.connect();

                if (adapter.connected === false) {
                    throw new RegistryError(
                        "ADAPTER_CONNECTION_STATE_INVALID",
                        `Adapter '${id}' did not enter connected state.`
                    );
                }

                this.connectedAdapters.add(id);

                try {
                    await this._persist();
                } catch (error) {
                    // Persistence failed after successful connection.
                    // Restore durable/in-memory registry state.
                    this.connectedAdapters.delete(id);

                    try {
                        await adapter.disconnect();
                    } catch (disconnectError) {
                        this.lastError = safeError(disconnectError);
                    }

                    throw error;
                }

                this.metrics.connected++;
                this.lastError = null;

                return true;
            } catch (error) {
                this._syncConnectedState(id);
                this.metrics.connectionFailures++;
                this.lastError = safeError(error);

                throw error;
            }
        });
    }

    // ==============================================
    // DISCONNECT
    // ==============================================

    async disconnect(id) {
        id = this._validateId(id);

        return this._withLock(id, async () => {
            const adapter = this.adapters.get(id);

            if (!adapter) {
                return false;
            }

            if (!this._isConnected(id)) {
                return true;
            }

            await adapter.disconnect();

            if (adapter.connected === true) {
                throw new RegistryError(
                    "ADAPTER_DISCONNECT_STATE_INVALID",
                    `Adapter '${id}' is still connected.`
                );
            }

            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                // Do not reconnect automatically here:
                // the actual adapter is already disconnected.
                // Keep registry state aligned with reality.
                this.connectedAdapters.delete(id);
                throw error;
            }

            this.metrics.disconnected++;
            this.lastError = null;

            return true;
        });
    }

    // ==============================================
    // LIST
    // ==============================================

    list(options = {}) {
        const adapters = Array.from(
            this.adapters.values()
        );

        if (options.metadata === true) {
            return adapters.map(
                adapter => this._metadata(adapter)
            );
        }

        return adapters;
    }

    // ==============================================
    // CONNECTED
    // ==============================================

    connected() {
        return this.list().filter(adapter => {
            return this._isConnected(adapter.id);
        });
    }

    // ==============================================
    // ENABLED
    // ==============================================

    enabled() {
        return this.list().filter(adapter => {
            return this.enabledAdapters.has(adapter.id);
        });
    }

    // ==============================================
    // SEARCH
    // ==============================================

    search(keyword) {
        const query = String(keyword || "")
            .trim()
            .toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(adapter => {
            return (
                String(adapter.id)
                    .toLowerCase()
                    .includes(query) ||
                String(adapter.name || "")
                    .toLowerCase()
                    .includes(query) ||
                String(adapter.chainId ?? "")
                    .toLowerCase()
                    .includes(query)
            );
        });
    }

    // ==============================================
    // CACHE
    // ==============================================

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new RegistryError(
                "INVALID_CACHE",
                "Cache must implement set(key, value)."
            );
        }

        try {
            await this.cache.set(
                this.storageKey,
                this._snapshot()
            );

            return true;
        } catch (error) {
            this.lastError = safeError(error);
            throw new RegistryError(
                "CACHE_WRITE_FAILED",
                "Failed to warm adapter cache.",
                {},
                error
            );
        }
    }

    // ==============================================
    // STATISTICS
    // ==============================================

    statistics() {
        const total = this.adapters.size;
        const connected = this.connected().length;
        const enabled = this.enabledAdapters.size;

        return {
            total,
            connected,
            enabled,
            disabled: total - enabled,
            disconnected: total - connected,

            registered: this.metrics.registered,
            unregistered: this.metrics.unregistered,

            successfulConnections: this.metrics.connected,
            successfulDisconnections: this.metrics.disconnected,

            connectionFailures:
                this.metrics.connectionFailures,

            disconnectionFailures:
                this.metrics.disconnectionFailures,

            initializationFailures:
                this.metrics.initializationFailures,

            shutdownFailures:
                this.metrics.shutdownFailures,

            persistenceFailures:
                this.metrics.persistenceFailures
        };
    }

    // ==============================================
    // HEALTH
    // ==============================================

    health() {
        const statistics = this.statistics();

        return {
            online: !this.shuttingDown,

            service: "bridge-adapter-registry",

            initialized: this.initialized,
            shuttingDown: this.shuttingDown,

            adapters: {
                total: statistics.total,
                enabled: statistics.enabled,
                disabled: statistics.disabled,
                connected: statistics.connected,
                disconnected: statistics.disconnected
            },

            pendingOperations: this.operations.size,

            lastPersistedAt: this.lastPersistedAt,
            lastError: this.lastError,

            statistics,
            timestamp: Date.now()
        };
    }
}

// ==================================================
// EXPORTS
// ==================================================

AdapterRegistry.RegistryError = RegistryError;

module.exports = AdapterRegistry;
