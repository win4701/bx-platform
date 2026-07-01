"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STORAGE
Version: 3.0.0
====================================================
*/

class GovernanceStorage {

    constructor(namespace = "bx-governance") {

        this.namespace =
            namespace;

    }

    /*
    ==========================================
    KEY
    ==========================================
    */

    key(name) {

        return `${

            this.namespace

        }:${

            name

        }`;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(name, value) {

        localStorage.setItem(

            this.key(

                name

            ),

            JSON.stringify(

                value

            )

        );

        return value;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name, fallback = null) {

        const value =

            localStorage.getItem(

                this.key(

                    name

                )

            );

        if (

            value ===

            null

        ) {

            return fallback;

        }

        try {

            return JSON.parse(

                value

            );

        }

        catch {

            return fallback;

        }

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        return localStorage.getItem(

            this.key(

                name

            )

        ) !== null;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        localStorage.removeItem(

            this.key(

                name

            )

        );

        return true;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        const prefix =

            `${

                this.namespace

            }:`;

        for (

            const key

            of Object.keys(

                localStorage

            )

        ) {

            if (

                key.startsWith(

                    prefix

                )

            ) {

                localStorage.removeItem(

                    key

                );

            }

        }

        return true;

    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        const prefix =

            `${

                this.namespace

            }:`;

        return Object.keys(

            localStorage

        ).filter(

            key =>

                key.startsWith(

                    prefix

                )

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

                "storage",

            namespace:

                this.namespace,

            entries:

                this.count()

        };

    }

}

window.GovernanceStorage = new GovernanceStorage();
