"use strict";

/*
====================================================
BXS NETWORK
DEPLOY REGISTRY
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Registry {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.records =
            new Map();

        this.metrics = {

            registered: 0,

            updated: 0,

            removed: 0,

            archived: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data = {}) {

        const record = {

            id:

                data.id ||

                crypto.randomUUID(),

            type:

                data.type ||

                "deployment",

            name:

                data.name ||

                "Unknown",

            version:

                data.version ||

                "1.0.0",

            target:

                data.target ||

                null,

            provider:

                data.provider ||

                "local",

            status:

                data.status ||

                "REGISTERED",

            metadata:

                data.metadata ||

                {},

            createdAt:

                Date.now()

        };

        this.records.set(

            record.id,

            record

        );

        this.metrics.registered++;

        await this.persist();

        return record;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, changes = {}) {

        const record =
            this.get(id);

        if (!record) {

            return null;

        }

        Object.assign(

            record,

            changes,

            {

                updatedAt:
                    Date.now()

            }

        );

        this.metrics.updated++;

        await this.persist();

        return record;

    }

    /*
    ==========================================
    ARCHIVE
    ==========================================
    */

    async archive(id) {

        const record =
            this.get(id);

        if (!record) {

            return false;

        }

        record.status =
            "ARCHIVED";

        record.archivedAt =
            Date.now();

        this.metrics.archived++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        if (

            !this.exists(id)

        ) {

            return false;

        }

        this.records.delete(id);

        this.metrics.removed++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.records.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.records.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.records.values()

        );

    }

    /*
    ==========================================
    FILTER
    ==========================================
    */

    filter(type) {

        return this.list()

            .filter(

                record =>

                    record.type ===

                    type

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

                record =>

                    record.name
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    record.version
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    record.provider
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    record.target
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

            "deploy.registry",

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

            "deploy.registry",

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
                this.records.size,

            registered:
                this.metrics.registered,

            updated:
                this.metrics.updated,

            archived:
                this.metrics.archived,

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

            service:
                "deploy-registry",

            records:
                this.records.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Registry;
