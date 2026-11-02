
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD STATE
Version: 4.2.0
====================================================
*/

class LaunchpadState {

    constructor() {

        this.state = Object.create(null);
    }

    /*
    ==========================================
    VALIDATE KEY
    ==========================================
    */

    validateKey(key) {

        if (
            typeof key !== "string" ||
            key.trim() === ""
        ) {
            throw new TypeError(
                "State key must be a non-empty string."
            );
        }

        if (
            key === "__proto__" ||
            key === "prototype" ||
            key === "constructor"
        ) {
            throw new TypeError(
                "Unsafe state key."
            );
        }

        return key;
    }

    /*
    ==========================================
    VALIDATE VALUES
    ==========================================
    */

    validateValues(values) {

        if (
            values === null ||
            typeof values !== "object" ||
            Array.isArray(values)
        ) {
            throw new TypeError(
                "State update requires an object."
            );
        }

        return values;
    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        key = this.validateKey(key);

        Object.defineProperty(
            this.state,
            key,
            {
                value,
                writable: true,
                enumerable: true,
                configurable: true
            }
        );

        return value;
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key, fallback = null) {

        key = this.validateKey(key);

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

        key = this.validateKey(key);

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

        key = this.validateKey(key);

        delete this.state[key];

        return true;
    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    update(values = {}) {

        this.validateValues(values);

        for (const key of Object.keys(values)) {

            this.set(
                key,
                values[key]
            );
        }

        return this.all();
    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.state = Object.create(null);

        return true;
    }

    /*
    ==========================================
    ALL
    ==========================================
    */

    all() {

        return Object.assign(
            Object.create(null),
            this.state
        );
    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        return Object.keys(this.state);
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
            version: "4.2.0",
            status: "ready",
            entries: this.count()
        };
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadState = new LaunchpadState();

if (typeof window !== "undefined") {
    window.LaunchpadState = launchpadState;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadState;
}
