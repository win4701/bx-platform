"use strict";

/*
====================================================
BXS NETWORK
DEPLOY RELEASE MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class ReleaseManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.packages =
            options.packages;

        this.artifacts =
            options.artifacts;

        this.registry =
            options.registry;

        this.config =
            options.config || {};

        this.releases =
            new Map();

        this.metrics = {

            created: 0,

            published: 0,

            archived: 0,

            rolledBack: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const release = {

            id:
                crypto.randomUUID(),

            version:
                data.version ||

                "1.0.0",

            name:
                data.name ||

                "Release",

            packageId:
                data.packageId ||

                null,

            artifactId:
                data.artifactId ||

                null,

            notes:
                data.notes ||

                "",

            status:
                "CREATED",

            createdAt:
                Date.now()

        };

        this.releases.set(

            release.id,

            release

        );

        this.metrics.created++;

        await this.persist();

        return release;

    }

    /*
    ==========================================
    PUBLISH
    ==========================================
    */

    async publish(id) {

        const release =
            this.get(id);

        if (!release) {

            return null;

        }

        release.status =
            "PUBLISHED";

        release.publishedAt =
            Date.now();

        this.metrics.published++;

        await this.registry
            ?.register?.(
                release
            );

        await this.persist();

        return release;

    }

    /*
    ==========================================
    ARCHIVE
    ==========================================
    */

    async archive(id) {

        const release =
            this.get(id);

        if (!release) {

            return null;

        }

        release.status =
            "ARCHIVED";

        release.archivedAt =
            Date.now();

        this.metrics.archived++;

        await this.persist();

        return release;

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(id) {

        const release =
            this.get(id);

        if (!release) {

            return null;

        }

        release.status =
            "ROLLED_BACK";

        release.rollbackAt =
            Date.now();

        this.metrics.rolledBack++;

        await this.persist();

        return release;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.releases.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.releases.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.releases.values()

        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    latest() {

        return this.list()

            .sort(

                (a, b) =>

                    b.createdAt -

                    a.createdAt

            )[0] ||

            null;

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

                release =>

                    release.version
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    release.name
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

            "deploy.releases",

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

            "deploy.releases",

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
                this.releases.size,

            created:
                this.metrics.created,

            published:
                this.metrics.published,

            archived:
                this.metrics.archived,

            rolledBack:
                this.metrics.rolledBack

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
                "deploy-release",

            releases:
                this.releases.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = ReleaseManager;
