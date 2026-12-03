
"use strict";

/*
====================================================
BXS NETWORK
NODE STATE
Version: 4.2.0
====================================================
*/

class NodeState {

    constructor() {

        this.state = {};

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.state[key] = value;

        return value;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key, fallback = null) {

        return Object.prototype.hasOwnProperty.call(
            this.state,
            key
        )
            ? this.state[key]
            : fallback;

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(key) {

        return Object.prototype.hasOwnProperty.call(
            this.state,
            key
        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(key) {

        const exists = this.has(key);

        delete this.state[key];

        return exists;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    update(values = {}) {

        if (
            values === null ||
            typeof values !== "object" ||
            Array.isArray(values)
        ) {
            throw new TypeError(
                "State update must be a plain object."
            );
        }

        Object.assign(
            this.state,
            values
        );

        return this.all();

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.state = {};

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

        return this.keys().length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "state",

            status: "ready",

            entries: this.count(),

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeState = new NodeState();
