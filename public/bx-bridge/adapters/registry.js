
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ADAPTER REGISTRY
Version: 4.2.0
====================================================

Responsibilities:
- Register and manage bridge adapters.
- Serialize operations per adapter.
- Serialize all storage writes.
- Roll back metadata changes when persistence fails.
- Keep runtime connection state consistent.
- Support safe initialization and shutdown.
- Persist metadata only (never live clients).
====================================================
*/

class AdapterRegistry {
    constructor(options = {}) {
        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("INVALID_REGISTRY_OPTIONS");
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.adapters = new Map();
        this.enabledAdapters = new Set();
        this.connectedAdapters = new Set();

        // Per-adapter operation queues.
        this.operations = new Map();

        // Global serialized persistence queue.
        this.persistenceQueue = Promise.resolve();

        this.initialized = false;
        this.shuttingDown = false;
        this.initializing = null;
        this.shutdownPromise = null;

        this.lastError = null;
        this.lastPersistenceAt = null;

        this.metrics = {
            registered: 0,
            unregistered: 0,
            enabled: 0,
            disabled: 0,
            connected: 0,
            disconnected: 0,
            connectionFailures: 0,
            disconnectionFailures: 0,
            persistenceFailures: 0
        };
    }

    // ==============================================
    // VALIDATION
    // ==============================================

    _validateId(id) {
        if (typeof id !== "string" || !id.trim()) {
            throw new Error("INVALID_ADAPTER_ID");
        }

        return id.trim();
    }

    _validateAdapter(adapter) {
        if (
            !adapter ||
            typeof adapter !== "object" ||
            Array.isArray(adapter)
        ) {
            throw new Error("INVALID_ADAPTER");
        }

        const id = this._validateId(adapter.id);

        if (typeof adapter.connect !== "function") {
            throw new Error(`INVALID_ADAPTER_CONNECT_METHOD: ${id}`);
        }

        if (typeof adapter.disconnect !== "function") {
            throw new Error(`INVALID_ADAPTER_DISCONNECT_METHOD: ${id}`);
        }

        return id;
    }

    _assertStorage() {
        if (
            this.storage &&
            typeof this.storage.set !== "function"
        ) {
            throw new Error("INVALID_REGISTRY_STORAGE");
        }
    }

    _assertNotShuttingDown(action = "operation") {
        if (this.shuttingDown) {
            throw new Error(
                `REGISTRY_SHUTTING_DOWN: cannot ${action}`
            );
        }
    }

    _getAdapter(id) {
        return this.adapters.get(this._validateId(id)) || null;
    }

    // ==============================================
    // STATE
    // ==============================================

    _isConnected(id) {
        const adapter = this.adapters.get(id);

        if (!adapter) {
            return false;
        }

        // If the adapter exposes an explicit boolean,
        // its runtime state is authoritative.
        if (typeof adapter.connected === "boolean") {
            if (adapter.connected) {
                this.connectedAdapters.add(id);
            } else {
                this.connectedAdapters.delete(id);
            }

            return adapter.connected;
        }

        return this.connectedAdapters.has(id);
    }

    _metadata(adapter) {
        return {
            id: adapter.id,
            name: adapter.name || adapter.id,
            chainId: adapter.chainId ?? null,
            rpc: adapter.rpc || null,
            explorer: adapter.explorer || null,
            enabled: this.enabledAdapters.has(adapter.id),
            connected: this._isConnected(adapter.id)
        };
    }

    _snapshot() {
        return Array.from(
            this.adapters.values(),
            adapter => this._metadata(adapter)
        );
    }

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
    // LOCKS
    // ==============================================

    async _withLock(id, operation) {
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

    async _withPersistenceLock(operation) {
        const previous = this.persistenceQueue;

        let release;

        this.persistenceQueue = new Promise(resolve => {
            release = resolve;
        });

        await previous.catch(() => {});

        try {
            return await operation();
        } finally {
            release();
        }
    }

    async _waitForAdapterOperations() {
        const pending = Array.from(this.operations.values());

        await Promise.all(
            pending.map(operation => operation.catch(() => {}))
        );
    }

    // ==============================================
    // PERSISTENCE
    // ==============================================

    async _persist() {
        if (!this.storage) {
            return false;
        }

        this._assertStorage();

        return this._withPersistenceLock(async () => {
            // Build the snapshot only after acquiring the
            // global lock, so it reflects the latest state.
            const snapshot = this._snapshot();

            try {
                await this.storage.set(
                    "bridge.adapters",
                    snapshot
                );

                this.lastPersistenceAt = Date.now();

                return true;
            } catch (error) {
                this.metrics.persistenceFailures++;
                this.lastError = error.message || String(error);
                throw error;
            }
        });
    }

    async _persistOrRollback(id, previousState) {
        try {
            await this._persist();
        } catch (error) {
            this._restoreState(id, previousState);
            throw error;
        }
    }

    async persist() {
        return this._persist();
    }

    // ==============================================
    // INITIALIZE
    // ==============================================

    async initialize(options = {}) {
        if (this.initializing) {
            return this.initializing;
        }

        if (this.initialized) {
            return {
                initialized: true,
                alreadyInitialized: true,
                connected: this.connected().length
            };
        }

        this._assertNotShuttingDown("initialize");

        this.initializing = this._initialize(options);

        try {
            return await this.initializing;
        } finally {
            this.initializing = null;
        }
    }

    async _initialize(options = {}) {
        const strict = options.strict === true;
        const results = [];
        const connectedDuringInit = [];

        this._assertNotShuttingDown("initialize");

        for (const [id, adapter] of this.adapters) {
            if (!this.enabledAdapters.has(id)) {
                results.push({
                    id,
                    success: true,
                    skipped: true,
                    reason: "ADAPTER_DISABLED"
                });
                continue;
            }

            try {
                await this._withLock(id, async () => {
                    if (this.shuttingDown) {
                        throw new Error("REGISTRY_SHUTTING_DOWN");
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
                        throw new Error(
                            "ADAPTER_DID_NOT_CONNECT"
                        );
                    }

                    this.connectedAdapters.add(id);
                    this.metrics.connected++;
                    connectedDuringInit.push(id);

                    results.push({
                        id,
                        success: true
                    });
                });
            } catch (error) {
                this.connectedAdapters.delete(id);
                this.metrics.connectionFailures++;
                this.lastError = error.message || String(error);

                results.push({
                    id,
                    success: false,
                    error: this.lastError
                });
            }
        }

        const adapterFailures = results.some(
            result => !result.success
        );

        this.initialized = !adapterFailures;

        try {
            await this._persist();
        } catch (error) {
            results.push({
                id: "registry",
                success: false,
                error: `PERSISTENCE_FAILED: ${error.message}`
            });

            this.initialized = false;
        }

        // Strict mode attempts to undo connections made
        // during this initialization attempt.
        if (strict && !this.initialized) {
            for (const id of connectedDuringInit.reverse()) {
                const adapter = this.adapters.get(id);

                if (!adapter) continue;

                try {
                    await this._withLock(id, async () => {
                        await adapter.disconnect();
                        this.connectedAdapters.delete(id);
                        this.metrics.disconnected++;
                    });
                } catch (error) {
                    this.metrics.disconnectionFailures++;
                    results.push({
                        id,
                        success: false,
                        rollback: true,
                        error: error.message
                    });
                }
            }

            try {
                await this._persist();
            } catch (error) {
                results.push({
                    id: "registry",
                    success: false,
                    rollback: true,
                    error: `ROLLBACK_PERSISTENCE_FAILED: ${error.message}`
                });
            }
        }

        const report = {
            initialized: this.initialized,
            total: this.adapters.size,
            connected: this.connected().length,
            failed: results.filter(
                result => !result.success
            ).length,
            results
        };

        if (strict && !report.initialized) {
            const error = new Error(
                "REGISTRY_INITIALIZATION_FAILED"
            );

            error.code = "REGISTRY_INITIALIZATION_FAILED";
            error.details = report;

            throw error;
        }

        return report;
    }

    // ==============================================
    // SHUTDOWN
    // ==============================================

    async shutdown(options = {}) {
        if (this.shutdownPromise) {
            return this.shutdownPromise;
        }

        if (this.shuttingDown) {
            throw new Error(
                "REGISTRY_SHUTDOWN_ALREADY_IN_PROGRESS"
            );
        }

        this.shuttingDown = true;

        this.shutdownPromise = this._shutdown(options);

        try {
            return await this.shutdownPromise;
        } finally {
            this.shutdownPromise = null;

            // Keep admission closed if adapters remain connected.
            this.shuttingDown = this.connected().length > 0;
        }
    }

    async _shutdown(options = {}) {
        const results = [];

        // Wait for operations admitted before shutdown began.
        await this._waitForAdapterOperations();

        for (const [id, adapter] of this.adapters) {
            try {
                await this._withLock(id, async () => {
                    if (!this._isConnected(id)) {
                        return;
                    }

                    await adapter.disconnect();

                    if (adapter.connected === true) {
                        throw new Error(
                            "ADAPTER_REMAINS_CONNECTED"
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
                this.metrics.disconnectionFailures++;
                this.lastError = error.message || String(error);

                results.push({
                    id,
                    success: false,
                    error: this.lastError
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
                error: `PERSISTENCE_FAILED: ${error.message}`
            });
        }

        const disconnected = this.connected().length === 0;

        const report = {
            shutdown: disconnected && results.every(
                result => result.success
            ),
            disconnected,
            connected: this.connected().map(adapter => adapter.id),
            results
        };

        if (options.strict === true && !report.shutdown) {
            const error = new Error("REGISTRY_SHUTDOWN_FAILED");
            error.code = "REGISTRY_SHUTDOWN_FAILED";
            error.details = report;
            throw error;
        }

        return report;
    }

    // ==============================================
    // REGISTER
    // ==============================================

    async register(adapter, options = {}) {
        const id = this._validateAdapter(adapter);

        this._assertNotShuttingDown("register");

        return this._withLock(id, async () => {
            this._assertNotShuttingDown("register");

            const previous = this._captureState(id);

            if (previous.adapter && options.replace !== true) {
                throw new Error(
                    `ADAPTER_ALREADY_REGISTERED: ${id}`
                );
            }

            // A connected adapter must be disconnected before
            // replacement. Do not silently discard its client.
            if (previous.adapter && this._isConnected(id)) {
                throw new Error(
                    `ADAPTER_MUST_BE_DISCONNECTED_BEFORE_REPLACE: ${id}`
                );
            }

            this.adapters.set(id, adapter);
            this.enabledAdapters.add(id);
            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                this._restoreState(id, previous);
                throw error;
            }

            this.metrics.registered++;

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

            const previous = this._captureState(id);

            if (this._isConnected(id)) {
                await adapter.disconnect();

                if (adapter.connected === true) {
                    throw new Error(
                        `ADAPTER_DISCONNECT_FAILED: ${id}`
                    );
                }

                this.connectedAdapters.delete(id);
                this.metrics.disconnected++;
            }

            this.adapters.delete(id);
            this.enabledAdapters.delete(id);
            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                // Restore registry metadata. The adapter may
                // already be disconnected; reconnect best-effort.
                this._restoreState(id, {
                    ...previous,
                    connected: false
                });

                if (previous.connected || previous.adapter.connected === true) {
                    try {
                        await previous.adapter.connect();

                        if (previous.adapter.connected !== false) {
                            this.connectedAdapters.add(id);
                        }
                    } catch (rollbackError) {
                        this.lastError =
                            `UNREGISTER_ROLLBACK_CONNECT_FAILED: ${rollbackError.message}`;
                    }
                }

                throw error;
            }

            this.metrics.unregistered++;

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

            const previous = this._captureState(id);
            this.enabledAdapters.add(id);

            try {
                await this._persist();
            } catch (error) {
                this._restoreState(id, previous);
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
                    throw new Error(
                        `ADAPTER_DISCONNECT_FAILED: ${id}`
                    );
                }

                this.connectedAdapters.delete(id);
            }

            this.enabledAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                // Restore enabled metadata. Reconnect if the
                // adapter was connected before the operation.
                this.enabledAdapters.add(id);

                if (wasConnected) {
                    try {
                        await adapter.connect();

                        if (adapter.connected !== false) {
                            this.connectedAdapters.add(id);
                        }
                    } catch (rollbackError) {
                        this.lastError =
                            `DISABLE_ROLLBACK_CONNECT_FAILED: ${rollbackError.message}`;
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
                throw new Error(`ADAPTER_NOT_FOUND: ${id}`);
            }

            if (!this.enabledAdapters.has(id)) {
                throw new Error(`ADAPTER_DISABLED: ${id}`);
            }

            if (this._isConnected(id)) {
                return true;
            }

            await adapter.connect();

            if (adapter.connected === false) {
                this.metrics.connectionFailures++;
                throw new Error("ADAPTER_DID_NOT_CONNECT");
            }

            this.connectedAdapters.add(id);

            try {
                await this._persist();
            } catch (error) {
                // The network connection succeeded. Do not mark
                // it disconnected unless disconnect actually works.
                try {
                    await adapter.disconnect();

                    if (adapter.connected === false) {
                        this.connectedAdapters.delete(id);
                    }
                } catch (rollbackError) {
                    this.connectedAdapters.add(id);
                    this.lastError =
                        `CONNECT_ROLLBACK_FAILED: ${rollbackError.message}`;
                }

                this.metrics.connectionFailures++;
                throw error;
            }

            this.metrics.connected++;

            return true;
        });
    }

    // ==============================================
    // DISCONNECT
    // ==============================================

    async disconnect(id) {
        id = this._validateId(id);

        // Disconnect remains available during shutdown.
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
                this.metrics.disconnectionFailures++;
                throw new Error(
                    `ADAPTER_REMAINS_CONNECTED: ${id}`
                );
            }

            this.connectedAdapters.delete(id);

            try {
                await this._persist();
            } catch (error) {
                // Runtime is disconnected. Do not lie by restoring
                // connected state just because storage failed.
                this.lastError =
                    `DISCONNECT_PERSISTENCE_FAILED: ${error.message}`;
                throw error;
            }

            this.metrics.disconnected++;

            return true;
        });
    }

    // ==============================================
    // LOOKUPS
    // ==============================================

    get(id) {
        return this.adapters.get(this._validateId(id)) || null;
    }

    exists(id) {
        return this.adapters.has(this._validateId(id));
    }

    list(options = {}) {
        const adapters = Array.from(this.adapters.values());

        if (options && options.metadata === true) {
            return adapters.map(adapter => this._metadata(adapter));
        }

        return adapters;
    }

    connected() {
        return this.list().filter(adapter =>
            this._isConnected(adapter.id)
        );
    }

    enabled() {
        return this.list().filter(adapter =>
            this.enabledAdapters.has(adapter.id)
        );
    }

    search(keyword) {
        const query = String(keyword || "")
            .trim()
            .toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(adapter =>
            String(adapter.id).toLowerCase().includes(query) ||
            String(adapter.name || "").toLowerCase().includes(query)
        );
    }

    // ==============================================
    // CACHE
    // ==============================================

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new Error("INVALID_REGISTRY_CACHE");
        }

        await this.cache.set(
            "bridge.adapters",
            this._snapshot()
        );

        return true;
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

            registered: this.metrics.registered,
            unregistered: this.metrics.unregistered,

            successfulConnections: this.metrics.connected,
            successfulDisconnections: this.metrics.disconnected,

            connectionFailures: this.metrics.connectionFailures,
            disconnectionFailures: this.metrics.disconnectionFailures,
            persistenceFailures: this.metrics.persistenceFailures
        };
    }

    // ==============================================
    // HEALTH
    // ==============================================

    health() {
        const total = this.adapters.size;
        const connected = this.connected().length;
        const enabled = this.enabledAdapters.size;

        return {
            online: !this.shuttingDown,
            service: "bridge-adapter-registry",
            initialized: this.initialized,
            shuttingDown: this.shuttingDown,

            adapters: {
                total,
                enabled,
                disabled: total - enabled,
                connected,
                disconnected: total - connected
            },

            statistics: this.statistics(),
            lastError: this.lastError,
            lastPersistenceAt: this.lastPersistenceAt,
            timestamp: Date.now()
        };
    }
}

module.exports = AdapterRegistry;
