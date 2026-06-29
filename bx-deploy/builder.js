"use strict";

/*
====================================================
BXS NETWORK
DEPLOY BUILDER ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class Builder extends EventEmitter {

    constructor(options = {}) {

        super();

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.artifacts =
            options.artifacts;

        this.packages =
            options.packages;

        this.config =
            options.config || {};

        this.builds =
            new Map();

        this.metrics = {

            builds: 0,

            succeeded: 0,

            failed: 0,

            cleaned: 0

        };

    }

    /*
    ==========================================
    BUILD
    ==========================================
    */

    async build(project = {}) {

        const build = {

            id:
                crypto.randomUUID(),

            name:
                project.name ||

                "unknown",

            version:
                project.version ||

                "1.0.0",

            status:
                "BUILDING",

            startedAt:
                Date.now()

        };

        this.builds.set(

            build.id,

            build

        );

        this.metrics.builds++;

        this.emit(

            "build:start",

            build

        );

        try {

            build.artifacts =

                await this.artifacts
                    ?.create?.(
                        build
                    );

            build.package =

                await this.packages
                    ?.create?.(
                        build
                    );

            build.status =
                "SUCCESS";

            build.finishedAt =
                Date.now();

            this.metrics.succeeded++;

            this.emit(

                "build:success",

                build

            );

        }

        catch (error) {

            build.status =
                "FAILED";

            build.error =
                error.message;

            build.finishedAt =
                Date.now();

            this.metrics.failed++;

            this.emit(

                "build:failed",

                build

            );

        }

        await this.persist();

        return build;

    }

    /*
    ==========================================
    CLEAN
    ==========================================
    */

    async clean(id) {

        const build =
            this.get(id);

        if (!build) {

            return false;

        }

        build.cleanedAt =
            Date.now();

        this.metrics.cleaned++;

        return true;

    }

    /*
    ==========================================
    REBUILD
    ==========================================
    */

    async rebuild(id) {

        const build =
            this.get(id);

        if (!build) {

            return null;

        }

        return this.build(build);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.builds.get(id)

            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.builds.values()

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

                build =>

                    build.status ===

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

                build =>

                    build.status ===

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

                build =>

                    build.name
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    build.id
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

            "deploy.builds",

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

            "deploy.builds",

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
                this.builds.size,

            builds:
                this.metrics.builds,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed,

            cleaned:
                this.metrics.cleaned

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
                "deploy-builder",

            builds:
                this.builds.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Builder;
