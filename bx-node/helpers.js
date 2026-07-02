"use strict";

/*
====================================================
BXS NETWORK
NODE HELPERS
Version: 3.0.0
====================================================
*/

class NodeHelpers {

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
    FORMAT BX
    ==========================================
    */

    bx(value = 0) {

        return `${

            Number(

                value

            ).toLocaleString()

        } BX`;

    }

    /*
    ==========================================
    FORMAT TIME
    ==========================================
    */

    time(seconds = 0) {

        return `${

            Number(

                seconds

            ).toLocaleString()

        } s`;

    }

    /*
    ==========================================
    FORMAT PERCENT
    ==========================================
    */

    percent(value = 0) {

        return `${

            Number(

                value

            ).toFixed(2)

        }%`;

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

window.NodeHelpers = new NodeHelpers();
