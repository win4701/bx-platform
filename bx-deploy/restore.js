"use strict";

/*
====================================================
BXS NETWORK
DEPLOY RESTORE MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Restore {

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

        this.restores =
            new Map();

        this.metrics = {

            created: 0,

            completed: 0,

            failed: 0,

            cancelled: 0

        };

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(data = {}) {

        const restore = {

            id:
                crypto.randomUUID(),

            backupId:
                data.backupId ||

                null,

            target:
                data.target ||

                "default",

            provider:
                data.provider ||

                "local",

            status:
                "RESTORING",

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.metrics.created++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        restore.provider

                    );

            let result = {

                success: true

            };

            if (

                provider?.restore

            ) {

                result =

                    await provider.restore(

                        restore

                    );

            }

            restore.status =

                result.success

                    ? "COMPLETED"

                    : "FAILED";

            restore.finishedAt =
                Date.now();

            restore.result =
                result;

            if (

                result.success

            ) {

                this.metrics.completed++;

            }

            else {

                this.metrics.failed++;

            }

            await this.registry
                ?.update?.(

                    restore.target,

                    {

                        restored:

                            result.success,

                        restoredAt:

                            Date.now()

                    }

                );

        }

        catch (error) {

            restore.status =
                "FAILED";

            restore.error =
                error.message;

            restore.finishedAt =
                Date.now();

            this.metrics.failed++;

        }

        this.restores.set(

            restore.id,

            restore

        );

        await this.persist();

        return restore;

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        const restore =
            this.get(id);

        if (!restore) {

            return false;

        }

        restore.status =
            "CANCELLED";

        restore.cancelledAt =
            Date.now();

        this.metrics.cancelled++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {

        const restore =
            this.get(id);

        if (!restore) {

            return null;

        }

        return this.restore({

            backupId:
                restore.backupId,

            provider:
                restore.provider,

            target:
                restore.target,

            metadata:
                restore.metadata

        });

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.restores.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.restores.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.restores.values()

        );

    }

    /*
    ==========================================
    COMPLETED
    ==========================================
    */

    completed() {

        return this.list()

            .filter(

                restore =>

                    restore.status ===

                    "COMPLETED"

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

                restore =>

                    restore.status ===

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

                restore =>

                    restore.target
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    restore.provider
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

            "deploy.restores",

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

            "deploy.restores",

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
                this.restores.size,

            created:
                this.metrics.created,

            completed:
                this.metrics.completed,

            failed:
                this.metrics.failed,

            cancelled:
                this.metrics.cancelled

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
                "deploy-restore",

            restores:
                this.restores.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Restore;
