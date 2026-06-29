"use strict";

/*
====================================================
BXS NETWORK
DEPLOY MIGRATIONS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Migrations {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.migrations =
            new Map();

        this.metrics = {

            created: 0,

            executed: 0,

            succeeded: 0,

            failed: 0,

            rolledBack: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const migration = {

            id:
                crypto.randomUUID(),

            name:
                data.name ||

                "Migration",

            version:
                data.version ||

                "1.0.0",

            provider:
                data.provider ||

                "local",

            description:
                data.description ||

                "",

            steps:
                data.steps ||

                [],

            status:
                "CREATED",

            createdAt:
                Date.now()

        };

        this.migrations.set(

            migration.id,

            migration

        );

        this.metrics.created++;

        await this.persist();

        return migration;

    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run(id) {

        const migration =
            this.get(id);

        if (!migration) {

            return null;

        }

        migration.status =
            "RUNNING";

        migration.startedAt =
            Date.now();

        this.metrics.executed++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        migration.provider

                    );

            if (

                provider?.migrate

            ) {

                await provider.migrate(

                    migration

                );

            }

            migration.status =
                "SUCCESS";

            migration.finishedAt =
                Date.now();

            this.metrics.succeeded++;

        }

        catch (error) {

            migration.status =
                "FAILED";

            migration.error =
                error.message;

            migration.finishedAt =
                Date.now();

            this.metrics.failed++;

        }

        await this.persist();

        return migration;

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(id) {

        const migration =
            this.get(id);

        if (!migration) {

            return false;

        }

        const provider =

            this.providers
                ?.get?.(

                    migration.provider

                );

        if (

            provider?.rollback

        ) {

            await provider.rollback(

                migration

            );

        }

        migration.status =
            "ROLLED_BACK";

        migration.rollbackAt =
            Date.now();

        this.metrics.rolledBack++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    async reset(id) {

        const migration =
            this.get(id);

        if (!migration) {

            return false;

        }

        migration.status =
            "CREATED";

        delete migration.error;

        delete migration.startedAt;

        delete migration.finishedAt;

        delete migration.rollbackAt;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.migrations.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.migrations.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.migrations.values()

        );

    }

    /*
    ==========================================
    SUCCESSFUL
    ==========================================
    */

    successful() {

        return this.list()

            .filter(

                migration =>

                    migration.status ===

                    "SUCCESS"

            );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {

        return this.list()

            .filter(

                migration =>

                    migration.status ===

                    "FAILED"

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

                migration =>

                    migration.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    migration.version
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

            "deploy.migrations",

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

            "deploy.migrations",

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
                this.migrations.size,

            created:
                this.metrics.created,

            executed:
                this.metrics.executed,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed,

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
                "deploy-migrations",

            migrations:
                this.migrations.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Migrations;
