"use strict";

/*
====================================================
BXS NETWORK
DEPLOY BACKUP MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Backup {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.registry =
            options.registry;

        this.config =
            options.config || {};

        this.backups =
            new Map();

        this.metrics = {

            created: 0,

            restored: 0,

            deleted: 0,

            exported: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const backup = {

            id:
                crypto.randomUUID(),

            name:
                data.name ||

                "Backup",

            target:
                data.target ||

                "default",

            provider:
                data.provider ||

                "local",

            status:
                "CREATING",

            size:
                0,

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        try {

            const provider =

                this.providers
                    ?.get?.(
                        backup.provider
                    );

            if (

                provider?.backup

            ) {

                const result =

                    await provider.backup(
                        backup
                    );

                Object.assign(

                    backup,

                    result

                );

            }

            backup.status =
                "READY";

            this.backups.set(

                backup.id,

                backup

            );

            this.metrics.created++;

            await this.persist();

            return backup;

        }

        catch (error) {

            backup.status =
                "FAILED";

            backup.error =
                error.message;

            return backup;

        }

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(id) {

        const backup =
            this.get(id);

        if (!backup) {

            return false;

        }

        const provider =

            this.providers
                ?.get?.(
                    backup.provider
                );

        if (

            provider?.restore

        ) {

            await provider.restore(
                backup
            );

        }

        backup.restoredAt =
            Date.now();

        this.metrics.restored++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export(id, destination) {

        const backup =
            this.get(id);

        if (!backup) {

            return null;

        }

        backup.exportedTo =
            destination;

        backup.exportedAt =
            Date.now();

        this.metrics.exported++;

        await this.persist();

        return backup;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        if (

            !this.exists(id)

        ) {

            return false;

        }

        this.backups.delete(id);

        this.metrics.deleted++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.backups.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.backups.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.backups.values()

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

                backup =>

                    backup.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    backup.target
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    backup.provider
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

            "deploy.backups",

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

            "deploy.backups",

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
                this.backups.size,

            created:
                this.metrics.created,

            restored:
                this.metrics.restored,

            exported:
                this.metrics.exported,

            deleted:
                this.metrics.deleted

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
                "deploy-backup",

            backups:
                this.backups.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Backup;
