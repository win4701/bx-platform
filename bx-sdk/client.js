"use strict";

/*
====================================================
BXS NETWORK
SDK CLIENT
Version: 3.0.0
====================================================
*/

class Client {

    constructor(options = {}) {

        this.endpoint =
            options.endpoint ||
            "http://localhost:3000";

        this.headers = {

            "Content-Type":
                "application/json"

        };

        this.token =
            null;

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(endpoint) {

        if (endpoint) {

            this.endpoint =
                endpoint;

        }

        return true;

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        return true;

    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    token(value) {

        this.token =
            value;

        return this;

    }

    /*
    ==========================================
    HEADER
    ==========================================
    */

    header(name, value) {

        this.headers[name] =
            value;

        return this;

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(

        method,

        path,

        body

    ) {

        const response =

            await fetch(

                this.endpoint + path,

                {

                    method,

                    headers: {

                        ...this.headers,

                        Authorization:

                            this.token

                                ? `Bearer ${this.token}`

                                : undefined

                    },

                    body:

                        body

                            ? JSON.stringify(body)

                            : undefined

                }

            );

        return response.json();

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(path) {

        return this.request(

            "GET",

            path

        );

    }

    /*
    ==========================================
    POST
    ==========================================
    */

    post(path, body) {

        return this.request(

            "POST",

            path,

            body

        );

    }

    /*
    ==========================================
    PUT
    ==========================================
    */

    put(path, body) {

        return this.request(

            "PUT",

            path,

            body

        );

    }

    /*
    ==========================================
    PATCH
    ==========================================
    */

    patch(path, body) {

        return this.request(

            "PATCH",

            path,

            body

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(path) {

        return this.request(

            "DELETE",

            path

        );

    }

    /*
    ==========================================
    CONNECTED
    ==========================================
    */

    connected() {

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            endpoint:
                this.endpoint,

            connected:
                this.connected()

        };

    }

}

module.exports = Client;
