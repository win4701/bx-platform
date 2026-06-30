"use strict";

/*
====================================================
BXS NETWORK
SHUTDOWN
Version: 3.0.0
====================================================
*/

const Bootstrap =
    require("./bootstrap");

class Shutdown {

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

        await this.bootstrap.stop();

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

module.exports = Shutdown;
