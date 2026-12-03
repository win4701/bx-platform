"use strict";

/*
====================================================
BXS NETWORK
STUDIO API ENGINE
Version: 4.2.0
====================================================
*/

class StudioAPI {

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

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    WORKSPACE
    ==========================================
    */

    async workspaceStatus() {

        return this.workspace
            ?.status?.()

            || {};

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    async createProject(

        name,

        template = "default"

    ) {

        return this.projects
            ?.create(

                name,

                template

            );

    }

    async projectsList() {

        return this.projects
            ?.list()

            || [];

    }

    async buildProject(name) {

        return this.projects
            ?.build(name);

    }

    /*
    ==========================================
    CONTRACTS
    ==========================================
    */

    async compile(id) {

        return this.contracts
            ?.compile(id);

    }

    async deploy(

        id,

        network = "mainnet"

    ) {

        return this.deployments
            ?.deploy(

                id,

                network

            );

    }

    async verify(id) {

        return this.contracts
            ?.verify(id);

    }

    /*
    ==========================================
    TEMPLATES
    ==========================================
    */

    async templatesList() {

        return this.templates
            ?.list()

            || [];

    }

    /*
    ==========================================
    PLUGINS
    ==========================================
    */

    async installPlugin(plugin) {

        return this.plugins
            ?.install(plugin);

    }

    async pluginsList() {

        return this.plugins
            ?.list()

            || [];

    }

    /*
    ==========================================
    TERMINAL
    ==========================================
    */

    async execute(command) {

        return this.terminal
            ?.execute(command);

    }

    /*
    ==========================================
    CONSOLE
    ==========================================
    */

    async evaluate(code) {

        return this.console
            ?.evaluate(code);

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            workspace:

                this.workspace
                    ?.status?.(),

            projects:

                this.projects
                    ?.statistics?.(),

            contracts:

                this.contracts
                    ?.statistics?.(),

            deployments:

                this.deployments
                    ?.statistics?.(),

            templates:

                this.templates
                    ?.statistics?.(),

            plugins:

                this.plugins
                    ?.statistics?.(),

            terminal:

                this.terminal
                    ?.statistics?.(),

            console:

                this.console
                    ?.statistics?.()

        };

    }

    /*
    ==========================================
    ROUTES
    ==========================================
    */

    routes() {

        return [

            "/api/workspace",

            "/api/projects",

            "/api/projects/create",

            "/api/projects/build",

            "/api/contracts",

            "/api/contracts/compile",

            "/api/contracts/deploy",

            "/api/contracts/verify",

            "/api/deployments",

            "/api/templates",

            "/api/plugins",

            "/api/plugins/install",

            "/api/terminal",

            "/api/console",

            "/api/dashboard",

            "/health"

        ];

    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    version() {

        return {

            name:
                "BXS Studio API",

            version:
                "3.0.0"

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
                "studio-api",

            version:
                "3.0.0",

            endpoints:
                this.routes().length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = StudioAPI;
