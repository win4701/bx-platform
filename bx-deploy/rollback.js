"use strict";

/*
====================================================
BXS NETWORK
DEPLOY ROLLBACK MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Rollback {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.registry =
            options.registry;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.rollbacks =
            new Map();

        this.metrics = {

            created: 0,

            executed: 0,

            succeeded: 0,

            failed: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const rollback = {

            id:
                crypto.randomUUID(),

            deploymentId:
                data.deploymentId ||

                null,

            provider:
                data.provider ||

                "local",

            target:
                data.target ||

                null,

            reason:
                data.reason ||

                "",

            status:
                "CREATED",

            createdAt:
                Date.now()

        };

        this.rollbacks.set(

            rollback.id,

            rollback

        );

        this.metrics.created++;

        await this.persist();

        return rollback;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(id) {

        const rollback =
            this.get(id);

        if (!rollback) {

            return {

                success: false,

                error:
                    "ROLLBACK_NOT_FOUND"

            };

        }

        rollback.status =
            "RUNNING";

        rollback.startedAt =
            Date.now();

        this.metrics.executed++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        rollback.provider

                    );

            let result = {

                success: true

            };

            if (

                provider?.rollback

            ) {

                result =

                    await provider.rollback(

                        rollback

                    );

            }

            rollback.status =
                result.success

                    ? "SUCCESS"

                    : "FAILED";

            rollback.finishedAt =
                Date.now();

            if (

                result.success

            ) {

                this.metrics.succeeded++;

            }

            else {

                this.metrics.failed++;

            }

            await this.registry
                ?.update?.(

                    rollback.deploymentId,

                    {

                        status:
                            "ROLLED_BACK"

                    }

                );

            await this.persist();

            return {

                rollback,

                ...result

            };

        }

        catch (error) {

            rollback.status =
                "FAILED";

            rollback.error =
                error.message;

            rollback.finishedAt =
                Date.now();

            this.metrics.failed++;

            await this.persist();

            return {

                success: false,

                error:
                    error.message

            };

        }

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        const rollback =
            this.get(id);

        if (!rollback) {

            return false;

        }

        rollback.status =
            "CANCELLED";

        rollback.cancelledAt =
            Date.now();

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.rollbacks.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.rollbacks.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.rollbacks.values()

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

                rollback =>

                    rollback.status ===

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

                rollback =>

                    rollback.status ===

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

                rollback =>

                    rollback.target
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    rollback.provider
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    rollback.reason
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

            "deploy.rollbacks",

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

            "deploy.rollbacks",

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
                this.rollbacks.size,

            created:
                this.metrics.created,

            executed:
                this.metrics.executed,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed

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
                "deploy-rollback",

            rollbacks:
                this.rollbacks.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Rollback;
