
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ADAPTER REGISTRY
Version: 4.2.0
====================================================

Responsibilities:
- Register and manage bridge adapters.
- Initialize and shutdown adapters safely.
- Track enabled and connected states.
- Persist adapter metadata, never live client objects.
- Report initialization and shutdown failures.
- Support health checks and statistics.
*/

class AdapterRegistry {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.adapters = new Map();

        // Registry-managed state.
        this.enabledAdapters = new Set();
        this.connectedAdapters = new Set();

        // Prevent concurrent lifecycle operations on one adapter.
        this.operations = new Map();

        this.initialized = false;
        this.shuttingDown = false;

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

    // -----------------------------------------------
    // INTERNAL HELPERS
    // -----------------------------------------------

    _validateId(id) {
        if (
            typeof id !== "string" ||
            id.trim().length === 0
        ) {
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
            throw new Error(
                `INVALID_ADAPTER_CONNECT_METHOD: ${id}`
            );
        }

        if (typeof adapter.disconnect !== "function") {
            throw new Error(
                `INVALID_ADAPTER_DISCONNECT_METHOD: ${id}`
            );
        }

        return id;
    }

    _getAdapter(id) {
        return this.adapters.get(this._validateId(id)) || null;
    }

    _isConnected(id) {
        const adapter = this.adapters.get(id);

        return Boolean(
            adapter &&
            (
                adapter.connected === true ||
                this.connectedAdapters.has(id)
            )
        );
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

    async _persist() {
        if (!this.storage) {
            return false;
        }

        try {
            await this.storage.set(
                "bridge.adapters",
                this._snapshot()
            );

            return true;
        } catch (error) {
            this.metrics.persistenceFailures++;
            throw error;
        }
    }

    // -----------------------------------------------
    // INITIALIZE
    // -----------------------------------------------

    async initialize(options = {}) {
        if (this.initialized) {
            return {
                initialized: true,
                alreadyInitialized: true,
                connected: this.connected().length
            };
        }

        if (this.shuttingDown) {
            throw new Error(
                "REGISTRY_IS_SHUTTING_DOWN"
            );
        }

        const strict = options.strict === true;

        const results = [];

        for (const [id, adapter] of this.adapters) {
            try {
                await this._withLock(id, async () => {
                    if (!this.enabledAdapters.has(id)) {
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
                        throw new Error(
                            "Adapter did not enter connected state"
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
                this.connectedAdapters.delete(id);
                this.metrics.connectionFailures++;

                results.push({
                    id,
                    success: false,
                    error: error.message
                });
            }
        }

        this.initialized = results.every(
            result => result.success
        );

        try {
            await this._persist();
        } catch (error) {
            results.push({
                id: "registry",
                success: false,
                error: `Persistence failed: ${error.message}`
            });

            this.initialized = false;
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

            error.details = report;

            throw error;
        }

        return report;
    }

    // -----------------------------------------------
    // SHUTDOWN
    // -----------------------------------------------

    async shutdown(options = {}) {
        if (this.shuttingDown) {
            throw new Error(
                "REGISTRY_SHUTDOWN_ALREADY_IN_PROGRESS"
            );
        }

        this.shuttingDown = true;

        const results = [];

        try {
            for (const [id, adapter] of this.adapters) {
                try {
                    await this._withLock(id, async () => {
                        if (!this._isConnected(id)) {
                            return;
                        }

                        await adapter.disconnect();

                        this.connectedAdapters.delete(id);
                        this.metrics.disconnected++;

                        results.push({
                            id,
                            success: true
                        });
                    });
                } catch (error) {
                    this.metrics.disconnectionFailures++;

                    results.push({
                        id,
                        success: false,
                        error: error.message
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
                    error: `Persistence failed: ${error.message}`
                });
            }

            const report = {
                shutdown: results.every(
                    result => result.success
                ),
                disconnected: this.connected().length === 0,
                results
            };

            if (
                options.strict === true &&
                !report.shutdown
            ) {
                const error = new Error(
                    "REGISTRY_SHUTDOWN_FAILED"
                );

                error.details = report;

                throw error;
            }

            return report;
        } finally {
            this.shuttingDown = false;
        }
    }

    // -----------------------------------------------
    // REGISTER
    // -----------------------------------------------

    async register(adapter, options = {}) {
        const id = this._validateAdapter(adapter);

        if (this.shuttingDown) {
            throw new Error(
                "CANNOT_REGISTER_DURING_SHUTDOWN"
            );
        }

        if (this.adapters.has(id)) {
            if (options.replace !== true) {
                throw new Error(
                    `ADAPTER_ALREADY_REGISTERED: ${id}`
                );
            }

            await this.unregister(id);
        }

        this.adapters.set(id, adapter);
        this.enabledAdapters.add(id);

        this.metrics.registered++;

        try {
            await this._persist();
        } catch (error) {
            this.adapters.delete(id);
            this.enabledAdapters.delete(id);
            this.connectedAdapters.delete(id);

            throw error;
        }

        return adapter;
    }

    // -----------------------------------------------
    // UNREGISTER
    // -----------------------------------------------

    async unregister(id) {
        id = this._validateId(id);

        const adapter = this.adapters.get(id);

        if (!adapter) {
            return false;
        }

        if (this.shuttingDown) {
            throw new Error(
                "CANNOT_UNREGISTER_DURING_SHUTDOWN"
            );
        }

        return this._withLock(id, async () => {
            if (this._isConnected(id)) {
                await adapter.disconnect();

                this.connectedAdapters.delete(id);
                this.metrics.disconnected++;
            }

            this.adapters.delete(id);
            this.enabledAdapters.delete(id);
            this.connectedAdapters.delete(id);

            this.metrics.unregistered++;
            this.metrics.disabled++;

            await this._persist();

            return true;
        });
    }

    // -----------------------------------------------
    // ENABLE
    // -----------------------------------------------

    async enable(id) {
        id = this._validateId(id);

        const adapter = this.adapters.get(id);

        if (!adapter) {
            return false;
        }

        if (this.shuttingDown) {
            throw new Error(
                "CANNOT_ENABLE_DURING_SHUTDOWN"
            );
        }

        return this._withLock(id, async () => {
            if (this.enabledAdapters.has(id)) {
                return true;
            }

            this.enabledAdapters.add(id);
            this.metrics.enabled++;

            try {
                await this._persist();
            } catch (error) {
                this.enabledAdapters.delete(id);
                throw error;
            }

            return true;
        });
    }

    // -----------------------------------------------
    // DISABLE
    // -----------------------------------------------

    async disable(id) {
        id = this._validateId(id);

        const adapter = this.adapters.get(id);

        if (!adapter) {
            return false;
        }

        if (this.shuttingDown) {
            throw new Error(
                "CANNOT_DISABLE_DURING_SHUTDOWN"
            );
        }

        return this._withLock(id, async () => {
            if (!this.enabledAdapters.has(id)) {
                return true;
            }

            if (this._isConnected(id)) {
                await adapter.disconnect();

                this.connectedAdapters.delete(id);
                this.metrics.disconnected++;
            }

            this.enabledAdapters.delete(id);
            this.metrics.disabled++;

            await this._persist();

            return true;
        });
    }

    // -----------------------------------------------
    // CONNECT
    // -----------------------------------------------

    async connect(id) {
        id = this._validateId(id);

        const adapter = this.adapters.get(id);

        if (!adapter) {
            throw new Error(
                `ADAPTER_NOT_FOUND: ${id}`
            );
        }

        if (!this.enabledAdapters.has(id)) {
            throw new Error(
                `ADAPTER_DISABLED: ${id}`
            );
        }

        if (this.shuttingDown) {
            throw new Error(
                "REGISTRY_IS_SHUTTING_DOWN"
            );
        }

        return this._withLock(id, async () => {
            if (this._isConnected(id)) {
                return true;
            }

            try {
                await adapter.connect();

                if (adapter.connected === false) {
                    throw new Error(
                        "Adapter did not enter connected state"
                    );
                }

                this.connectedAdapters.add(id);
                this.metrics.connected++;

                await this._persist();

                return true;
            } catch (error) {
                this.connectedAdapters.delete(id);
                this.metrics.connectionFailures++;
                this.lastError = error.message;

                throw error;
            }
        });
    }

    // -----------------------------------------------
    // DISCONNECT
    // -----------------------------------------------

    async disconnect(id) {
        id = this._validateId(id);

        const adapter = this.adapters.get(id);

        if (!adapter) {
            return false;
        }

        return this._withLock(id, async () => {
            if (!this._isConnected(id)) {
                return true;
            }

            try {
                await adapter.disconnect();

                this.connectedAdapters.delete(id);
                this.metrics.disconnected++;

                await this._persist();

                return true;
            } catch (error) {
                this.metrics.disconnectionFailures++;
                this.lastError = error.message;

                throw error;
            }
        });
    }

    // -----------------------------------------------
    // GET
    // -----------------------------------------------

    get(id) {
        return this.adapters.get(id) || null;
    }

    // -----------------------------------------------
    // EXISTS
    // -----------------------------------------------

    exists(id) {
        return this.adapters.has(id);
    }

    // -----------------------------------------------
    // LIST
    // -----------------------------------------------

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

    // -----------------------------------------------
    // CONNECTED
    // -----------------------------------------------

    connected() {
        return this.list().filter(adapter => {
            return this._isConnected(adapter.id);
        });
    }

    // -----------------------------------------------
    // ENABLED
    // -----------------------------------------------

    enabled() {
        return this.list().filter(adapter => {
            return this.enabledAdapters.has(adapter.id);
        });
    }

    // -----------------------------------------------
    // SEARCH
    // -----------------------------------------------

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
                    .includes(query)
            );
        });
    }

    // -----------------------------------------------
    // STORAGE
    // -----------------------------------------------

    async persist() {
        return this._persist();
    }

    // -----------------------------------------------
    // CACHE
    // -----------------------------------------------

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            "bridge.adapters",
            this._snapshot()
        );

        return true;
    }

    // -----------------------------------------------
    // STATISTICS
    // -----------------------------------------------

    statistics() {
        return {
            total: this.adapters.size,

            connected: this.connected().length,

            enabled: this.enabledAdapters.size,

            disabled:
                this.adapters.size -
                this.enabledAdapters.size,

            registered: this.metrics.registered,

            unregistered: this.metrics.unregistered,

            successfulConnections: this.metrics.connected,

            successfulDisconnections: this.metrics.disconnected,

            connectionFailures:
                this.metrics.connectionFailures,

            disconnectionFailures:
                this.metrics.disconnectionFailures,

            persistenceFailures:
                this.metrics.persistenceFailures
        };
    }

    // -----------------------------------------------
    // HEALTH
    // -----------------------------------------------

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

            timestamp: Date.now()
        };
    }
}

module.exports = AdapterRegistry;
