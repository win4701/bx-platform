"use strict";

/*
====================================================
BXS NETWORK
DEPLOYMENT ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class Deploy extends EventEmitter {

    constructor(options = {}) {

        super();

        this.builder =
            options.builder;

        this.artifacts =
            options.artifacts;

        this.packages =
            options.packages;

        this.release =
            options.release;

        this.environments =
            options.environments;

        this.targets =
            options.targets;

        this.nodes =
            options.nodes;

        this.services =
            options.services;

        this.contracts =
            options.contracts;

        this.migrations =
            options.migrations;

        this.rollback =
            options.rollback;

        this.verifier =
            options.verifier;

        this.health =
            options.health;

        this.backup =
            options.backup;

        this.restore =
            options.restore;

        this.hooks =
            options.hooks;

        this.secrets =
            options.secrets;

        this.registry =
            options.registry;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.started =
            false;

        this.startedAt =
            null;

        this.metrics = {

            deployments: 0,

            succeeded: 0,

            failed: 0,

            rollback: 0,

            verified: 0

        };

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (this.started) {

            return true;

        }

        this.started = true;

        this.startedAt =
            Date.now();

        this.emit("started");

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.started = false;

        this.emit("stopped");

        return true;

    }

    /*
    ==========================================
    BUILD
    ==========================================
    */

    async build(project) {

        return this.builder
            ?.build?.(project);

    }

    /*
    ==========================================
    PACKAGE
    ==========================================
    */

    async package(project) {

        return this.packages
            ?.create?.(project);

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(request) {

        await this.hooks
            ?.beforeDeploy?.(
                request
            );

        const result =

            await this.targets
                ?.deploy?.(
                    request
                );

        this.metrics.deployments++;

        if (

            result?.success

        ) {

            this.metrics.succeeded++;

        }

        else {

            this.metrics.failed++;

        }

        await this.registry
            ?.register?.(
                result
            );

        await this.hooks
            ?.afterDeploy?.(
                result
            );

        this.emit(

            "deploy",

            result

        );

        return result;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const ok =

            await this.verifier
                ?.verify?.(
                    id
                );

        if (ok) {

            this.metrics.verified++;

        }

        return ok;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async check(id) {

        return this.health
            ?.check?.(id);

    }

    /*
    ==========================================
    MIGRATE
    ==========================================
    */

    async migrate(target) {

        return this.migrations
            ?.run?.(
                target
            );

    }

    /*
    ==========================================
    CONTRACT
    ==========================================
    */

    async contract(data) {

        return this.contracts
            ?.deploy?.(
                data
            );

    }

    /*
    ==========================================
    NODE
    ==========================================
    */

    async node(data) {

        return this.nodes
            ?.deploy?.(
                data
            );

    }

    /*
    ==========================================
    SERVICE
    ==========================================
    */

    async service(data) {

        return this.services
            ?.deploy?.(
                data
            );

    }

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    async createBackup() {

        return this.backup
            ?.create?.();

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restoreBackup(id) {

        return this.restore
            ?.restore?.(
                id
            );

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollbackDeployment(id) {

        this.metrics.rollback++;

        return this.rollback
            ?.execute?.(
                id
            );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            running:
                this.started,

            uptime:

                this.started

                    ? Date.now() -

                    this.startedAt

                    : 0,

            startedAt:
                this.startedAt

        };

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            deploy:
                this.status(),

            registry:

                this.registry
                    ?.statistics?.(),

            targets:

                this.targets
                    ?.statistics?.(),

            builder:

                this.builder
                    ?.statistics?.(),

            verifier:

                this.verifier
                    ?.statistics?.(),

            health:

                this.health
                    ?.statistics?.()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            ...this.metrics

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    healthStatus() {

        return {

            online:
                this.started,

            service:
                "deploy",

            version:
                "3.0.0",

            uptime:

                this.started

                    ? Date.now()

                    - this.startedAt

                    : 0,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Deploy;
