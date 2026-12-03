"use strict";

/*
====================================================
BXS NETWORK
STUDIO ENGINE
Version: 4.2.0
====================================================
*/

class Studio {

    constructor(options = {}) {

        this.workspace =
            options.workspace;

        this.projects =
            options.projects;

        this.contracts =
            options.contracts;

        this.deployments =
            options.deployments;

        this.console =
            options.console;

        this.templates =
            options.templates;

        this.plugins =
            options.plugins;

        this.terminal =
            options.terminal;

        this.api =
            options.api;

        this.wallet =
            options.wallet;

        this.chain =
            options.chain;

        this.validator =
            options.validator;

        this.indexer =
            options.indexer;

        this.monitoring =
            options.monitoring;

        this.explorer =
            options.explorer;

        this.identity =
            options.identity;

        this.consensus =
            options.consensus;

        this.security =
            options.security;

        this.config =
            options.config || {};

        this.started =
            false;

        this.startedAt =
            null;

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

        this.startedAt = Date.now();

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.started = false;

        return true;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            version: "4.2.0",

            running:
                this.started,

            startedAt:
                this.startedAt,

            uptime:

                this.started

                    ? Date.now() - this.startedAt

                    : 0

        };

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            studio:
                this.status(),

            workspace:

                this.workspace
                    ?.status?.(),

            projects:

                this.projects
                    ?.statistics?.(),

            deployments:

                this.deployments
                    ?.statistics?.(),

            chain:

                this.chain
                    ?.health?.(),

            wallet:

                this.wallet
                    ?.health?.(),

            validator:

                this.validator
                    ?.health?.(),

            consensus:

                this.consensus
                    ?.health?.(),

            explorer:

                this.explorer
                    ?.health?.(),

            monitoring:

                this.monitoring
                    ?.health?.()

        };

    }

    /*
    ==========================================
    BUILD
    ==========================================
    */

    async build(project) {

        return this.projects
            ?.build?.(project);

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(

        project,

        network

    ) {

        return this.deployments
            ?.deploy?.(

                project,

                network

            );

    }

    /*
    ==========================================
    COMPILE
    ==========================================
    */

    async compile(contract) {

        return this.contracts
            ?.compile?.(contract);

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(contract) {

        return this.contracts
            ?.verify?.(contract);

    }

    /*
    ==========================================
    OPEN PROJECT
    ==========================================
    */

    async open(path) {

        return this.workspace
            ?.open?.(path);

    }

    /*
    ==========================================
    CREATE PROJECT
    ==========================================
    */

    async create(

        name,

        template

    ) {

        return this.projects
            ?.create?.(

                name,

                template

            );

    }

    /*
    ==========================================
    TERMINAL
    ==========================================
    */

    async execute(command) {

        return this.terminal
            ?.execute?.(

                command

            );

    }

    /*
    ==========================================
    CONSOLE
    ==========================================
    */

    async evaluate(code) {

        return this.console
            ?.evaluate?.(

                code

            );

    }

    /*
    ==========================================
    PLUGINS
    ==========================================
    */

    async installPlugin(name) {

        return this.plugins
            ?.install?.(

                name

            );

    }

    /*
    ==========================================
    API
    ==========================================
    */

    apiRoutes() {

        return this.api
            ?.routes?.()

            || [];

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online:
                this.started,

            version:
                "3.0.0",

            workspace:

                Boolean(
                    this.workspace
                ),

            projects:

                Boolean(
                    this.projects
                ),

            contracts:

                Boolean(
                    this.contracts
                ),

            deployments:

                Boolean(
                    this.deployments
                ),

            terminal:

                Boolean(
                    this.terminal
                ),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Studio;
