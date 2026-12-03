"use strict";

/*
====================================================
BXS NETWORK
SDK UTILITIES
Version: 4.2.0
====================================================
*/

class Utils {

    /*
    ==========================================
    UUID
    ==========================================
    */

    uuid() {

        return crypto.randomUUID();

    }

    /*
    ==========================================
    TIMESTAMP
    ==========================================
    */

    timestamp() {

        return Date.now();

    }

    /*
    ==========================================
    DELAY
    ==========================================
    */

    delay(ms = 0) {

        return new Promise(

            resolve =>

                setTimeout(

                    resolve,

                    ms

                )

        );

    }

    /*
    ==========================================
    CLONE
    ==========================================
    */

    clone(object) {

        return structuredClone(

            object

        );

    }

    /*
    ==========================================
    MERGE
    ==========================================
    */

    merge(...objects) {

        return Object.assign(

            {},

            ...objects

        );

    }

    /*
    ==========================================
    PICK
    ==========================================
    */

    pick(object, keys = []) {

        return Object.fromEntries(

            Object.entries(object)

                .filter(

                    ([key]) =>

                        keys.includes(

                            key

                        )

                )

        );

    }

    /*
    ==========================================
    OMIT
    ==========================================
    */

    omit(object, keys = []) {

        return Object.fromEntries(

            Object.entries(object)

                .filter(

                    ([key]) =>

                        !keys.includes(

                            key

                        )

                )

        );

    }

    /*
    ==========================================
    IS EMPTY
    ==========================================
    */

    empty(value) {

        return value == null ||

            value === "" ||

            (Array.isArray(value) && !value.length) ||

            (typeof value === "object" && !Object.keys(value).length);

    }

    /*
    ==========================================
    SLEEP
    ==========================================
    */

    sleep(ms) {

        return this.delay(ms);

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            healthy:
                true,

            timestamp:

                this.timestamp()

        };

    }

}

const crypto =
    require("crypto");

module.exports = Utils;
