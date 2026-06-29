"use strict";

/*
====================================================
BXS NETWORK
DEPLOY SERVICES MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Services {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.services =
            new Map();

        this.metrics = {

            deployed: 0,

            running: 0,

            stopped: 0,

            restarted: 0,

            removed: 0

        };

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(data = {}) {

        const service = {

            id:
                crypto.randomUUID(),

            name:
                data.name ||

                "service",

            type:
                data.type ||

                "api",

            provider:
                data.provider ||

                "local",

            host:
                data.host ||

                "127.0.0.1",

            port:
                data.port ||

                3000,

            status:
                "RUNNING",

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        const provider =

            this.providers
                ?.get?.(

                    service.provider

                );

        if (

            provider?.deploy

        ) {

            await provider.deploy(

                service

            );

        }

        this.services.set(

            service.id,

            service

        );

        this.metrics.deployed++;

        this.metrics.running++;

        await this.persist();

        return service;

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start(id) {

        const service =
            this.get(id);

        if (!service) {

            return false;

        }

        if (

            service.status !==

            "RUNNING"

        ) {

            service.status =
                "RUNNING";

            service.startedAt =
                Date.now();

            this.metrics.running++;

            if (

                this.metrics.stopped >

                0

            ) {

                this.metrics.stopped--;

            }

        }

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop(id) {

        const service =
            this.get(id);

        if (!service) {

            return false;

        }

        if (

            service.status ===

            "RUNNING"

        ) {

            service.status =
                "STOPPED";

            service.stoppedAt =
                Date.now();

            this.metrics.stopped++;

            if (

                this.metrics.running >

                0

            ) {

                this.metrics.running--;

            }

        }

        return true;

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart(id) {

        const service =
            this.get(id);

        if (!service) {

            return false;

        }

        await this.stop(id);

        await this.start(id);

        this.metrics.restarted++;

        return true;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        const service =
            this.get(id);

        if (!service) {

            return false;

        }

        const provider =

            this.providers
                ?.get?.(

                    service.provider

                );

        if (

            provider?.remove

        ) {

            await provider.remove(

                service

            );

        }

        this.services.delete(id);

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

        return this.services.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.services.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.services.values()

        );

    }

    /*
    ==========================================
    RUNNING
    ==========================================
    */

    running() {

        return this.list()

            .filter(

                service =>

                    service.status ===

                    "RUNNING"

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

                service =>

                    service.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    service.type
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    service.provider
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

            "deploy.services",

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

            "deploy.services",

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
                this.services.size,

            running:
                this.running().length,

            deployed:
                this.metrics.deployed,

            restarted:
                this.metrics.restarted,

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
                "deploy-services",

            services:
                this.services.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Services;
