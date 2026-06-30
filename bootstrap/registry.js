"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP REGISTRY
Version: 3.0.0
====================================================
*/

class Registry {

    constructor() {

        this.services =
            new Map();

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(name, service) {

        this.services.set(

            name,

            service

        );

        return service;

    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(name) {

        return this.services.get(

            name

        );

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        return this.services.has(

            name

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        return this.services.delete(

            name

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.services.clear();

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [

            ...this.services.keys()

        ];

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.services.size;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            services:

                this.count(),

            registered:

                this.list()

        };

    }

}

module.exports = Registry;
