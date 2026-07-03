"use strict";

/*
====================================================
BXS NETWORK
DOCS HELPERS
Version: 3.0.0
====================================================
*/

class DocsHelpers {

    /*
    ==========================================
    CLONE
    ==========================================
    */

    clone(value) {

        return JSON.parse(

            JSON.stringify(

                value

            )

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
    SLUG
    ==========================================
    */

    slug(value = "") {

        return value

            .toLowerCase()

            .trim()

            .replace(

                /\s+/g,

                "-"

            )

            .replace(

                /[^a-z0-9-_]/g,

                ""

            );

    }

    /*
    ==========================================
    RANDOM ID
    ==========================================
    */

    id(length = 16) {

        return Math.random()

            .toString(36)

            .slice(

                2,

                2 + length

            );

    }

    /*
    ==========================================
    DATE
    ==========================================
    */

    date(value) {

        return new Date(

            value

        ).toLocaleDateString();

    }

    /*
    ==========================================
    DATETIME
    ==========================================
    */

    datetime(value) {

        return new Date(

            value

        ).toLocaleString();

    }

    /*
    ==========================================
    WORDS
    ==========================================
    */

    words(text = "") {

        return text

            .trim()

            .split(

                /\s+/

            )

            .filter(

                Boolean

            )

            .length;

    }

    /*
    ==========================================
    CHARACTERS
    ==========================================
    */

    characters(text = "") {

        return text.length;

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
    ELEMENT
    ==========================================
    */

    element(id) {

        return document.getElementById(

            id

        );

    }

    /*
    ==========================================
    QUERY
    ==========================================
    */

    query(selector) {

        return document.querySelector(

            selector

        );

    }

    /*
    ==========================================
    QUERY ALL
    ==========================================
    */

    queryAll(selector) {

        return [

            ...document.querySelectorAll(

                selector

            )

        ];

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "helpers",

            status:

                "ready"

        };

    }

}

window.DocsHelpers = new DocsHelpers();
