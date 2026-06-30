"use strict";

/*
====================================================
BXS NETWORK
SDK PROVIDER
Version: 3.0.0
====================================================
*/

class Provider {

    constructor(options = {}) {

        this.current = {

            name:

                options.provider ||

                "local",

            network:

                options.network ||

                "mainnet",

            endpoint:

                options.endpoint ||

                "http://localhost:3000"

        };

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(options = {}) {

        this.current = {

            ...this.current,

            ...options

        };

        return this.current;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get() {

        return this.current;

    }

    /*
    ==========================================
    NAME
    ==========================================
    */

    name() {

        return this.current.name;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network() {

        return this.current.network;

    }

    /*
    ==========================================
    ENDPOINT
    ==========================================
    */

    endpoint() {

        return this.current.endpoint;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.current = {

            name:
                "local",

            network:
                "mainnet",

            endpoint:
                "http://localhost:3000"

        };

        return this.current;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            provider:

                this.current.name,

            network:

                this.current.network,

            endpoint:

                this.current.endpoint

        };

    }

}

module.exports = Provider;
