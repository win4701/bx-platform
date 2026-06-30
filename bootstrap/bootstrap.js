"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP
Version: 3.0.0
====================================================
*/

const config =
    require("../config");

const Core =
    require("../core");

const Server =
    require("../server");

class Bootstrap {

    constructor(options = {}) {

        this.config = {

            ...config,

            ...options

        };

        this.core =
            null;

        this.server =
            null;

        this.started =
            false;

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        this.core =

            new Core(

                this.config

            );

        this.server =

            new Server(

                this.config

            );

        if (

            this.core.initialize

        ) {

            await this.core.initialize();

        }

        return this;

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (

            !this.core

        ) {

            await this.initialize();

        }

        if (

            this.server.start

        ) {

            await this.server.start();

        }

        this.started =
            true;

        return this;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        if (

            this.server?.stop

        ) {

            await this.server.stop();

        }

        if (

            this.core?.shutdown

        ) {

            await this.core.shutdown();

        }

        this.started =
            false;

        return this;

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart() {

        await this.stop();

        await this.start();

        return this;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            started:

                this.started,

            version:

                this.config.version,

            network:

                this.config.network
                    ?.name ||

                "mainnet"

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            bootstrap:
                true,

            started:

                this.started,

            core:

                this.core?.health

                    ? this.core.health()

                    : null,

            server:

                this.server?.health

                    ? this.server.health()

                    : null

        };

    }

}

module.exports = Bootstrap;
