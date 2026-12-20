
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ASSETS ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Assets {

    constructor(options = {}) {
        this.storage = options.storage;
        this.cache = options.cache;
        this.networks = options.networks;
        this.config = options.config || {};

        this.assets = new Map();

        this.initialized = false;
        this.initializing = null;

        this.metrics = {
            registered: 0,
            enabled: 0,
            disabled: 0,
            wrapped: 0,
            updated: 0,
            failed: 0
        };

        this.storageKey = "bridge.assets";
        this.cacheKey = "bridge.assets";
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    normalizeSymbol(symbol) {
        if (typeof symbol !== "string" || !symbol.trim()) {
            throw new Error("INVALID_ASSET_SYMBOL");
        }

        return symbol.trim().toUpperCase();
    }

    validateAsset(data) {
        if (!data || typeof data !== "object" || Array.isArray(data)) {
            throw new Error("INVALID_ASSET_DATA");
        }

        const symbol = this.normalizeSymbol(data.symbol);

        if (typeof data.name !== "string" || !data.name.trim()) {
            throw new Error("INVALID_ASSET_NAME");
        }

        if (typeof data.network !== "string" || !data.network.trim()) {
            throw new Error("INVALID_ASSET_NETWORK");
        }

        const decimals = data.decimals ?? this.config.DEFAULT_DECIMALS ?? 18;

        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
            throw new Error("INVALID_ASSET_DECIMALS");
        }

        if (
            data.address !== undefined &&
            data.address !== null &&
            (typeof data.address !== "string" || !data.address.trim())
        ) {
            throw new Error("INVALID_ASSET_ADDRESS");
        }

        if (
            data.metadata !== undefined &&
            (!data.metadata || typeof data.metadata !== "object" || Array.isArray(data.metadata))
        ) {
            throw new Error("INVALID_ASSET_METADATA");
        }

        return {
            ...data,
            symbol,
            name: data.name.trim(),
            network: data.network.trim(),
            decimals
        };
    }

    clone(asset) {
        return asset ? structuredClone(asset) : null;
    }

    recalculateMetrics() {
        const list = this.list();

        this.metrics.registered = list.length;
        this.metrics.enabled = list.filter(a => a.enabled).length;
        this.metrics.disabled = list.filter(a => !a.enabled).length;
        this.metrics.wrapped = list.filter(a => a.wrapped).length;
    }

    async persist() {
        const data = this.list().map(asset => this.clone(asset));

        if (this.storage) {
            if (typeof this.storage.set !== "function") {
                throw new Error("INVALID_ASSET_STORAGE");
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
                    throw new Error("INVALID_ASSET_STORAGE");
                }

                stored = await this.storage.get(this.storageKey);
            }

            if (stored !== null && stored !== undefined && !Array.isArray(stored)) {
                throw new Error("INVALID_STORED_ASSET_DATA");
            }

            const restored = new Map();

            for (const item of stored || []) {
                const data = this.validateAsset(item);

                if (restored.has(data.symbol)) {
                    throw new Error(`DUPLICATE_STORED_ASSET:${data.symbol}`);
                }

                restored.set(data.symbol, {
                    ...data,
                    id: item.id || crypto.randomUUID(),
                    enabled: item.enabled !== false,
                    wrapped: Boolean(item.wrapped),
                    native: Boolean(item.native),
                    metadata: { ...(item.metadata || {}) },
                    createdAt: item.createdAt || Date.now()
                });
            }

            this.assets = restored;
            this.recalculateMetrics();

            this.initialized = true;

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
        const validated = this.validateAsset(data);

        if (this.assets.has(validated.symbol)) {
            throw new Error("ASSET_ALREADY_EXISTS");
        }

        const asset = {
            id: crypto.randomUUID(),

            symbol: validated.symbol,
            name: validated.name,
            network: validated.network,

            address: validated.address || null,
            decimals: validated.decimals,

            wrapped: Boolean(validated.wrapped),
            native: Boolean(validated.native),

            enabled: true,

            metadata: { ...(validated.metadata || {}) },

            createdAt: Date.now(),
            updatedAt: null
        };

        this.assets.set(asset.symbol, asset);

        try {
            await this.persist();
            this.recalculateMetrics();

            return this.clone(asset);

        } catch (error) {
            this.assets.delete(asset.symbol);
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(symbol, changes = {}) {
        const key = this.normalizeSymbol(symbol);
        const asset = this.assets.get(key);

        if (!asset) {
            return null;
        }

        if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
            throw new Error("INVALID_ASSET_UPDATE");
        }

        const protectedFields = [
            "id",
            "symbol",
            "createdAt",
            "enabled",
            "wrapped"
        ];

        for (const field of protectedFields) {
            if (Object.prototype.hasOwnProperty.call(changes, field)) {
                throw new Error(`ASSET_FIELD_NOT_UPDATABLE:${field}`);
            }
        }

        const updated = this.validateAsset({
            ...asset,
            ...changes,
            symbol: key
        });

        const previous = this.clone(asset);

        Object.assign(asset, {
            ...updated,
            symbol: key,
            updatedAt: Date.now()
        });

        try {
            await this.persist();
            this.recalculateMetrics();
            this.metrics.updated++;

            return this.clone(asset);

        } catch (error) {
            this.assets.set(key, previous);
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(symbol) {
        const key = this.normalizeSymbol(symbol);
        const asset = this.assets.get(key);

        if (!asset) {
            return false;
        }

        if (asset.enabled) {
            return true;
        }

        asset.enabled = true;
        asset.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();
            return true;

        } catch (error) {
            asset.enabled = false;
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

    async disable(symbol) {
        const key = this.normalizeSymbol(symbol);
        const asset = this.assets.get(key);

        if (!asset) {
            return false;
        }

        if (!asset.enabled) {
            return true;
        }

        asset.enabled = false;
        asset.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();
            return true;

        } catch (error) {
            asset.enabled = true;
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    WRAP
    ==========================================
    */

    async wrap(symbol) {
        const key = this.normalizeSymbol(symbol);
        const asset = this.assets.get(key);

        if (!asset) {
            return null;
        }

        if (asset.wrapped) {
            return this.clone(asset);
        }

        asset.wrapped = true;
        asset.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();
            return this.clone(asset);

        } catch (error) {
            asset.wrapped = false;
            this.recalculateMetrics();
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    UNWRAP
    ==========================================
    */

    async unwrap(symbol) {
        const key = this.normalizeSymbol(symbol);
        const asset = this.assets.get(key);

        if (!asset) {
            return null;
        }

        if (!asset.wrapped) {
            return this.clone(asset);
        }

        asset.wrapped = false;
        asset.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();
            return this.clone(asset);

        } catch (error) {
            asset.wrapped = true;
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

    get(symbol) {
        const key = this.normalizeSymbol(symbol);
        return this.clone(this.assets.get(key) || null);
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(symbol) {
        const key = this.normalizeSymbol(symbol);
        return this.assets.has(key);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(this.assets.values())
            .map(asset => this.clone(asset));
    }

    /*
    ==========================================
    BY NETWORK
    ==========================================
    */

    byNetwork(network) {
        return this.list().filter(
            asset => asset.network === network
        );
    }

    /*
    ==========================================
    ENABLED
    ==========================================
    */

    enabled() {
        return this.list().filter(asset => asset.enabled);
    }

    /*
    ==========================================
    DISABLED
    ==========================================
    */

    disabled() {
        return this.list().filter(asset => !asset.enabled);
    }

    /*
    ==========================================
    WRAPPED
    ==========================================
    */

    wrapped() {
        return this.list().filter(asset => asset.wrapped);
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

        return this.list().filter(asset =>
            asset.symbol.toLowerCase().includes(query) ||
            asset.name.toLowerCase().includes(query)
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
            throw new Error("INVALID_ASSET_CACHE");
        }

        await this.cache.set(
            this.cacheKey,
            this.list().map(asset => this.clone(asset))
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

            registered: this.metrics.registered,
            enabled: list.filter(a => a.enabled).length,
            disabled: list.filter(a => !a.enabled).length,
            wrapped: list.filter(a => a.wrapped).length,

            networks: new Set(
                list.map(asset => asset.network)
            ).size,

            initialized: this.initialized
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: this.initialized,
            service: "bridge-assets",
            version: "4.2.0",

            assets: this.assets.size,

            storage: Boolean(this.storage),
            cache: Boolean(this.cache),

            statistics: this.statistics(),

            timestamp: Date.now()
        };
    }

}

module.exports = Assets;
