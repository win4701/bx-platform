"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE ROUTER
Version: 3.0.0
====================================================
*/

class GovernanceRouter {

    constructor() {

        this.routes =
            new Map();

        this.current =
            null;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(path, handler) {

        this.routes.set(

            path,

            handler

        );

        return this;

    }

    /*
    ==========================================
    NAVIGATE
    ==========================================
    */

    navigate(path, ...args) {

        if (

            !this.routes.has(

                path

            )

        ) {

            return false;

        }

        this.current =
            path;

        this.routes

            .get(path)(

                ...args

            );

        return true;

    }

    /*
    ==========================================
    CURRENT
    ==========================================
    */

    currentRoute() {

        return this.current;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(path) {

        return this.routes.has(

            path

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(path) {

        return this.routes.delete(

            path

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.routes.clear();

        this.current =
            null;

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [

            ...this.routes.keys()

        ];

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.routes.size;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "router",

            routes:

                this.count(),

            current:

                this.current

        };

    }

}

window.GovernanceRouter = new GovernanceRouter();
