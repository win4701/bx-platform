"use strict";

/*
====================================================
BXS NETWORK
DOCS STATE
Version: 3.0.0
====================================================
*/

class DocsState {

    constructor() {

        this.state =
            {};

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.state[
            key
        ] = value;

        return value;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key, fallback = null) {

        return key in

            this.state

            ?

            this.state[
                key
            ]

            :

            fallback;

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(key) {

        return key in

            this.state;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(key) {

        delete this.state[
            key
        ];

        return true;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    update(values = {}) {

        Object.assign(

            this.state,

            values

        );

        return this.state;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.state =
            {};

        return true;

    }

    /*
    ==========================================
    ALL
    ==========================================
    */

    all() {

        return {

            ...this.state

        };

    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        return Object.keys(

            this.state

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.keys()

            .length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "state",

            entries:

                this.count()

        };

    }

}

window.DocsState = new DocsState();
