"use strict";

/*
====================================================
BXS NETWORK
NODE API
Version: 3.0.0
====================================================
*/

class NodeAPI {

    constructor() {

        this.endpoint =
            "/api/node";

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(

        method,

        path = "",

        body

    ) {

        const response =

            await fetch(

                this.endpoint + path,

                {

                    method,

                    headers: {

                        "Content-Type":

                            "application/json"

                    },

                    body:

                        body

                            ? JSON.stringify(

                                body

                            )

                            : undefined

                }

            );

        return response.json();

    }

    /*
    ==========================================
    NODE
    ==========================================
    */

    node() {

        return this.request(

            "GET",

            ""

        );

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.request(

            "GET",

            "/peers"

        );

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network() {

        return this.request(

            "GET",

            "/network"

        );

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    blockchain() {

        return this.request(

            "GET",

            "/blockchain"

        );

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    mempool() {

        return this.request(

            "GET",

            "/mempool"

        );

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    validator() {

        return this.request(

            "GET",

            "/validator"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return this.request(

            "GET",

            "/statistics"

        );

    }

    /*
    ==========================================
    MONITORING
    ==========================================
    */

    monitoring() {

        return this.request(

            "GET",

            "/monitoring"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.request(

            "GET",

            "/health"

        );

    }

    /*
    ==========================================
    START
    ==========================================
    */

    start() {

        return this.request(

            "POST",

            "/start"

        );

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    stop() {

        return this.request(

            "POST",

            "/stop"

        );

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    restart() {

        return this.request(

            "POST",

            "/restart"

        );

    }

    /*
    ==========================================
    HEALTH CHECK
    ==========================================
    */

    ping() {

        return this.request(

            "GET",

            "/ping"

        );

    }

}

window.NodeAPI = new NodeAPI();
