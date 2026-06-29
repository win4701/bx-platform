"use strict";

/*
====================================================
BXS NETWORK
DEPLOY HEALTH MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Health {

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

        this.checks =
            new Map();

        this.metrics = {

            checks: 0,

            healthy: 0,

            unhealthy: 0,

            warnings: 0

        };

    }

    /*
    ==========================================
    CHECK
    ==========================================
    */

    async check(data = {}) {

        const report = {

            id:
                crypto.randomUUID(),

            target:
                data.target ||

                "unknown",

            provider:
                data.provider ||

                "local",

            status:
                "CHECKING",

            services:
                {},

            createdAt:
                Date.now()

        };

        this.metrics.checks++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        report.provider

                    );

            let result = {

                online: true,

                healthy: true,

                latency: 0

            };

            if (

                provider?.health

            ) {

                result =

                    await provider.health(

                        data

                    );

            }

            report.services =
                result;

            report.status =

                result.healthy

                    ? "HEALTHY"

                    : "UNHEALTHY";

            report.finishedAt =
                Date.now();

            if (

                result.healthy

            ) {

                this.metrics.healthy++;

            }

            else {

                this.metrics.unhealthy++;

            }

        }

        catch (error) {

            report.status =
                "FAILED";

            report.error =
                error.message;

            report.finishedAt =
                Date.now();

            this.metrics.unhealthy++;

        }

        this.checks.set(

            report.id,

            report

        );

        await this.persist();

        return report;

    }

    /*
    ==========================================
    WARNING
    ==========================================
    */

    warning(message) {

        this.metrics.warnings++;

        return {

            id:
                crypto.randomUUID(),

            level:
                "WARNING",

            message,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    summary() {

        return {

            total:

                this.checks.size,

            healthy:

                this.metrics.healthy,

            unhealthy:

                this.metrics.unhealthy,

            warnings:

                this.metrics.warnings

        };

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.checks.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.checks.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.checks.values()

        );

    }

    /*
    ==========================================
    HEALTHY
    ==========================================
    */

    healthy() {

        return this.list()

            .filter(

                report =>

                    report.status ===

                    "HEALTHY"

            );

    }

    /*
    ==========================================
    UNHEALTHY
    ==========================================
    */

    unhealthy() {

        return this.list()

            .filter(

                report =>

                    report.status !==

                    "HEALTHY"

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

                report =>

                    report.target
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    report.provider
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

            "deploy.health",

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

            "deploy.health",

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
                this.checks.size,

            checks:
                this.metrics.checks,

            healthy:
                this.metrics.healthy,

            unhealthy:
                this.metrics.unhealthy,

            warnings:
                this.metrics.warnings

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
                "deploy-health",

            reports:
                this.checks.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Health;
