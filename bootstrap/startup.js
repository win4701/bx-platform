"use strict";

/*
====================================================
BXS NETWORK
STARTUP
Version: 3.0.0
====================================================
*/

const Bootstrap =
    require("./bootstrap");

class Startup {

    constructor(options = {}) {

        this.bootstrap =

            new Bootstrap(

                options

            );

    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run() {

        await this.bootstrap.initialize();

        await this.bootstrap.start();

        return this.bootstrap.status();

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.bootstrap.status();

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.bootstrap.health();

    }

}

module.exports = Startup;
