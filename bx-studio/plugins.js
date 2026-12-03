"use strict";

/*
====================================================
BXS NETWORK
STUDIO PLUGINS ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Plugins {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.plugins =
            new Map();

        this.metrics = {

            installed: 0,

            enabled: 0,

            disabled: 0,

            updated: 0,

            removed: 0

        };

    }

    /*
    ==========================================
    INSTALL
    ==========================================
    */

    async install(plugin = {}) {

        if (!plugin.name) {

            throw new Error(
                "PLUGIN_NAME_REQUIRED"
            );

        }

        if (

            this.plugins.has(
                plugin.name
            )

        ) {

            throw new Error(
                "PLUGIN_ALREADY_EXISTS"
            );

        }

        const record = {

            id:
                crypto.randomUUID(),

            name:
                plugin.name,

            version:
                plugin.version ||

                "1.0.0",

            author:
                plugin.author ||

                "Unknown",

            description:
                plugin.description ||

                "",

            enabled:
                true,

            metadata:
                plugin.metadata ||

                {},

            installedAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.plugins.set(

            record.name,

            record

        );

        this.metrics.installed++;

        this.metrics.enabled++;

        await this.persist();

        return record;

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(name) {

        const plugin =
            this.get(name);

        if (!plugin) {

            return false;

        }

        if (!plugin.enabled) {

            plugin.enabled = true;

            plugin.updatedAt =
                Date.now();

            this.metrics.enabled++;

            await this.persist();

        }

        return true;

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(name) {

        const plugin =
            this.get(name);

        if (!plugin) {

            return false;

        }

        if (plugin.enabled) {

            plugin.enabled = false;

            plugin.updatedAt =
                Date.now();

            this.metrics.disabled++;

            await this.persist();

        }

        return true;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(

        name,

        version

    ) {

        const plugin =
            this.get(name);

        if (!plugin) {

            return false;

        }

        plugin.version =
            version;

        plugin.updatedAt =
            Date.now();

        this.metrics.updated++;

        await this.persist();

        return plugin;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(name) {

        const removed =

            this.plugins.delete(
                name
            );

        if (removed) {

            this.metrics.removed++;

            await this.persist();

        }

        return removed;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        return this.plugins.get(
            name
        ) || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(name) {

        return this.plugins.has(
            name
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.plugins.values()

        );

    }

    /*
    ==========================================
    ENABLED
    ==========================================
    */

    enabled() {

        return this.list()

            .filter(

                plugin =>

                    plugin.enabled

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.list()

            .filter(

                plugin =>

                    plugin.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    plugin.author
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    plugin.description
                        .toLowerCase()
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

            "studio.plugins",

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

            "studio.plugins",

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

            installed:
                this.plugins.size,

            enabled:
                this.enabled().length,

            disabled:

                this.plugins.size -

                this.enabled().length,

            updated:
                this.metrics.updated,

            removed:
                this.metrics.removed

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

            plugins:
                this.plugins.size,

            enabled:
                this.enabled().length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = Plugins;
