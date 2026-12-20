
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE NETWORKS ENGINE
Version: 4.2.0
====================================================
*/

class Networks {

    constructor(options = {}) {
        this.storage = options.storage;
        this.cache = options.cache;
        this.config = options.config || {};

        // Injected network connection handlers.
        this.connectNetwork = options.connectNetwork || null;
        this.disconnectNetwork = options.disconnectNetwork || null;

        this.networks = new Map();

        this.initialized = false;
        this.initializing = null;

        this.metrics = {
            registered: 0,
            enabled: 0,
            disabled: 0,
            connected: 0,
            failed: 0
        };

        this.storageKey = "bridge.networks";
        this.cacheKey = "bridge.networks";
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    normalizeId(id) {
        if (typeof id !== "string" || !id.trim()) {
            throw new Error("INVALID_NETWORK_ID");
        }

        return id.trim().toLowerCase();
    }

    clone(network) {
        return network ? structuredClone(network) : null;
    }

    validate(data) {
        if (!data || typeof data !== "object" || Array.isArray(data)) {
            throw new Error("INVALID_NETWORK_DATA");
        }

        const id = this.normalizeId(data.id);

        if (typeof data.name !== "string" || !data.name.trim()) {
            throw new Error("INVALID_NETWORK_NAME");
        }

        if (
            !Number.isSafeInteger(data.chainId) ||
            data.chainId <= 0
        ) {
            throw new Error("INVALID_NETWORK_CHAIN_ID");
        }

        if (
            typeof data.nativeAsset !== "string" ||
            !data.nativeAsset.trim()
        ) {
            throw new Error("INVALID_NETWORK_NATIVE_ASSET");
        }

        if (
            data.rpc !== undefined &&
            data.rpc !== null
        ) {
            let url;

            try {
                url = new URL(data.rpc);
            } catch {
                throw new Error("INVALID_NETWORK_RPC");
            }

            const localHosts = [
                "localhost",
                "127.0.0.1",
                "::1",
                "[::1]"
            ];

            const isLocal = localHosts.includes(url.hostname);

            if (
                url.protocol !== "https:" &&
                !(isLocal && url.protocol === "http:")
            ) {
                throw new Error("NETWORK_RPC_REQUIRES_HTTPS");
            }
        }

        if (
            data.metadata !== undefined &&
            (!data.metadata ||
                typeof data.metadata !== "object" ||
                Array.isArray(data.metadata))
        ) {
            throw new Error("INVALID_NETWORK_METADATA");
        }

        return {
            ...data,
            id,
            name: data.name.trim(),
            nativeAsset: data.nativeAsset.trim(),
            rpc: data.rpc || null
        };
    }

    recalculateMetrics() {
        const list = this.list();

        this.metrics.registered = list.length;
        this.metrics.enabled = list.filter(n => n.enabled).length;
        this.metrics.disabled = list.filter(n => !n.enabled).length;
        this.metrics.connected = list.filter(n => n.connected).length;
    }

    async persist() {
        const data = this.list().map(network => this.clone(network));

        if (this.storage) {
            if (typeof this.storage.set !== "function") {
                throw new Error("INVALID_NETWORK_STORAGE");
            }

            await this.storage.set(this.storageKey, data);
        }

        if (this.cache) {
            if (typeof this.cache.set === "function") {
                await this.cache.set(this.cacheKey, data);
            }
        }

        return true;
    }

    assertUnique(data, ignoredId = null) {
        for (const network of this.networks.values()) {
            if (network.id === ignoredId) {
                continue;
            }

            if (network.chainId === data.chainId) {
                throw new Error("NETWORK_CHAIN_ID_ALREADY_REGISTERED");
            }
        }
    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {
        if (this.initialized) {
            return this.statistics();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = this._initialize();

        try {
            return await this.initializing;
        } finally {
            this.initializing = null;
        }
    }

    async _initialize() {
        try {
            let stored = [];

            if (this.storage) {
                if (typeof this.storage.get !== "function") {
                    throw new Error("INVALID_NETWORK_STORAGE");
                }

                stored = await this.storage.get(this.storageKey);
            }

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new Error("INVALID_STORED_NETWORK_DATA");
            }

            const restored = new Map();
            const chainIds = new Set();

            for (const item of stored || []) {
                const data = this.validate(item);

                if (restored.has(data.id)) {
                    throw new Error(
                        `DUPLICATE_STORED_NETWORK:${data.id}`
                    );
                }

                if (chainIds.has(data.chainId)) {
                    throw new Error(
                        `DUPLICATE_STORED_CHAIN_ID:${data.chainId}`
                    );
                }

                chainIds.add(data.chainId);

                restored.set(data.id, {
                    ...data,
                    enabled: item.enabled !== false,

                    // A persisted connection is not a live connection.
                    connected: false,
                    connectedAt: null,

                    metadata: { ...(item.metadata || {}) },
                    createdAt: item.createdAt || Date.now()
                });
            }

            this.networks = restored;

            const defaults = [
                {
                    id: "bxs",
                    name: "BXS",
                    chainId: 1001,
                    nativeAsset: "BX",
                    rpc: "http://localhost:8545"
                },
                {
                    id: "ethereum",
                    name: "Ethereum",
                    chainId: 1,
                    nativeAsset: "ETH"
                },
                {
                    id: "bnb",
                    name: "BNB Chain",
                    chainId: 56,
                    nativeAsset: "BNB"
                },
                {
                    id: "polygon",
                    name: "Polygon",
                    chainId: 137,
                    nativeAsset: "MATIC"
                }
            ];

            for (const network of defaults) {
                if (!this.exists(network.id)) {
                    await this.register(network);
                }
            }

            this.initialized = true;

            this.recalculateMetrics();
            await this.warmCache();

            return this.statistics();

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data) {
        const validated = this.validate(data);

        if (this.networks.has(validated.id)) {
            throw new Error("NETWORK_ALREADY_EXISTS");
        }

        this.assertUnique(validated);

        const network = {
            id: validated.id,
            name: validated.name,
            chainId: validated.chainId,
            nativeAsset: validated.nativeAsset,

            rpc: validated.rpc,
            explorer: validated.explorer || null,

            enabled: true,
            connected: false,
            connectedAt: null,

            metadata: { ...(validated.metadata || {}) },

            createdAt: Date.now(),
            updatedAt: null
        };

        this.networks.set(network.id, network);

        try {
            await this.persist();
            this.recalculateMetrics();

            return this.clone(network);

        } catch (error) {
            this.networks.delete(network.id);
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(id) {
        const key = this.normalizeId(id);
        const network = this.networks.get(key);

        if (!network || !network.enabled) {
            return false;
        }

        if (network.connected) {
            return true;
        }

        if (typeof this.connectNetwork !== "function") {
            throw new Error("NETWORK_CONNECTOR_UNAVAILABLE");
        }

        try {
            const result = await this.connectNetwork(
                this.clone(network)
            );

            if (result !== true && result?.connected !== true) {
                throw new Error("NETWORK_CONNECTION_FAILED");
            }

            const previous = this.clone(network);

            network.connected = true;
            network.connectedAt = Date.now();
            network.updatedAt = Date.now();

            try {
                await this.persist();
            } catch (error) {
                Object.assign(network, previous);

                try {
                    await this.disconnectNetwork?.(
                        this.clone(network)
                    );
                } catch {
                    // Preserve the original persistence error.
                }

                throw error;
            }

            this.recalculateMetrics();

            return true;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect(id) {
        const key = this.normalizeId(id);
        const network = this.networks.get(key);

        if (!network) {
            return false;
        }

        if (!network.connected) {
            return true;
        }

        if (typeof this.disconnectNetwork !== "function") {
            throw new Error("NETWORK_DISCONNECTOR_UNAVAILABLE");
        }

        try {
            await this.disconnectNetwork(this.clone(network));

            const previous = this.clone(network);

            network.connected = false;
            network.connectedAt = null;
            network.updatedAt = Date.now();

            try {
                await this.persist();
            } catch (error) {
                Object.assign(network, previous);
                throw error;
            }

            this.recalculateMetrics();

            return true;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {
        const key = this.normalizeId(id);
        const network = this.networks.get(key);

        if (!network) {
            return false;
        }

        if (network.enabled) {
            return true;
        }

        network.enabled = true;
        network.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();

            return true;

        } catch (error) {
            network.enabled = false;
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {
        const key = this.normalizeId(id);
        const network = this.networks.get(key);

        if (!network) {
            return false;
        }

        if (network.connected) {
            throw new Error("DISCONNECT_NETWORK_BEFORE_DISABLING");
        }

        if (!network.enabled) {
            return true;
        }

        network.enabled = false;
        network.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();

            return true;

        } catch (error) {
            network.enabled = true;
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {
        const key = this.normalizeId(id);
        return this.clone(this.networks.get(key) || null);
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {
        const key = this.normalizeId(id);
        return this.networks.has(key);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(this.networks.values())
            .map(network => this.clone(network));
    }

    /*
    ==========================================
    ENABLED
    ==========================================
    */

    enabled() {
        return this.list().filter(network => network.enabled);
    }

    /*
    ==========================================
    DISABLED
    ==========================================
    */

    disabled() {
        return this.list().filter(network => !network.enabled);
    }

    /*
    ==========================================
    CONNECTED
    ==========================================
    */

    connected() {
        return this.list().filter(network => network.connected);
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        const query = String(keyword ?? "").trim().toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(network =>
            network.id.toLowerCase().includes(query) ||
            network.name.toLowerCase().includes(query)
        );
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async save() {
        return this.persist();
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new Error("INVALID_NETWORK_CACHE");
        }

        await this.cache.set(
            this.cacheKey,
            this.list()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        const list = this.list();

        return {
            total: list.length,
            enabled: list.filter(n => n.enabled).length,
            disabled: list.filter(n => !n.enabled).length,
            connected: list.filter(n => n.connected).length,
            initialized: this.initialized
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        const stats = this.statistics();

        return {
            online: this.initialized,
            service: "bridge-networks",
            version: "4.2.0",

            networks: stats.total,
            statistics: stats,

            storage: Boolean(this.storage),
            cache: Boolean(this.cache),

            timestamp: Date.now()
        };
    }

}

module.exports = Networks;
