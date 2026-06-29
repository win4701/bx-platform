"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ADAPTER REGISTRY
Version: 3.0.0
====================================================
*/

class AdapterRegistry {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.adapters =
            new Map();

        this.metrics = {

            registered: 0,

            enabled: 0,

            disabled: 0,

            connected: 0,

            disconnected: 0

        };

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        for (

            const adapter

            of

            this.adapters.values()

        ) {

            if (

                adapter.connect

            ) {

                await adapter.connect();

                this.metrics.connected++;

            }

        }

        return true;

    }

    /*
    ==========================================
    SHUTDOWN
    ==========================================
    */

    async shutdown() {

        for (

            const adapter

            of

            this.adapters.values()

        ) {

            if (

                adapter.disconnect

            ) {

                await adapter.disconnect();

                this.metrics.disconnected++;

            }

        }

        return true;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(adapter) {

        if (

            !adapter ||

            !adapter.id

        ) {

            throw new Error(
                "INVALID_ADAPTER"
            );

        }

        this.adapters.set(

            adapter.id,

            adapter

        );

        this.metrics.registered++;

        this.metrics.enabled++;

        await this.persist();

        return adapter;

    }

    /*
    ==========================================
    UNREGISTER
    ==========================================
    */

    async unregister(id) {

        const adapter =
            this.get(id);

        if (!adapter) {

            return false;

        }

        if (

            adapter.disconnect

        ) {

            await adapter.disconnect();

        }

        this.adapters.delete(id);

        this.metrics.disabled++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        const adapter =
            this.get(id);

        if (!adapter) {

            return false;

        }

        if (

            adapter.connect

        ) {

            await adapter.connect();

        }

        this.metrics.enabled++;

        return true;

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {

        const adapter =
            this.get(id);

        if (!adapter) {

            return false;

        }

        if (

            adapter.disconnect

        ) {

            await adapter.disconnect();

        }

        this.metrics.disabled++;

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.adapters.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.adapters.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.adapters.values()

        );

    }

    /*
    ==========================================
    CONNECTED
    ==========================================
    */

    connected() {

        return this.list()

            .filter(

                adapter =>

                    adapter.connected

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =

            String(keyword)

                .toLowerCase();

        return this.list()

            .filter(

                adapter =>

                    adapter.id
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    adapter.name
                        ?.toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "bridge.adapters",

            this.list()

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;

        }

        await this.cache.set(

            "bridge.adapters",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.adapters.size,

            connected:
                this.connected().length,

            enabled:
                this.metrics.enabled,

            disabled:
                this.metrics.disabled,

            registered:
                this.metrics.registered

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            service:
                "bridge-adapter-registry",

            adapters:
                this.adapters.size,

            connected:
                this.connected().length,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = AdapterRegistry;
