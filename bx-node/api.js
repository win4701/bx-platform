
"use strict";

/*
====================================================
BXS NETWORK
NODE API
Version: 4.2.0
====================================================
*/

class NodeAPI {

    constructor(options = {}) {

        this.endpoint =
            options.endpoint || "/api/node";

        this.timeout =
            options.timeout || 30000;

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(method, path = "", body) {

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            this.timeout
        );

        try {

            const response = await fetch(
                this.endpoint + path,
                {
                    method,

                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },

                    body:
                        body !== undefined
                            ? JSON.stringify(body)
                            : undefined,

                    signal: controller.signal
                }
            );

            const contentType =
                response.headers.get("content-type") || "";

            let data;

            if (contentType.includes("application/json")) {

                data = await response.json();

            } else {

                data = await response.text();

            }

            if (!response.ok) {

                const error = new Error(
                    `Node API request failed: ${response.status}`
                );

                error.status = response.status;
                error.data = data;

                throw error;

            }

            return data;

        } catch (error) {

            if (error.name === "AbortError") {

                throw new Error(
                    `Node API request timed out after ${this.timeout}ms`
                );

            }

            throw error;

        } finally {

            clearTimeout(timeout);

        }

    }

    /*
    ==========================================
    NODE
    ==========================================
    */

    node() {

        return this.request("GET", "");

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.request("GET", "/peers");

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network() {

        return this.request("GET", "/network");

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    blockchain() {

        return this.request("GET", "/blockchain");

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    mempool() {

        return this.request("GET", "/mempool");

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    validator() {

        return this.request("GET", "/validator");

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return this.request("GET", "/statistics");

    }

    /*
    ==========================================
    MONITORING
    ==========================================
    */

    monitoring() {

        return this.request("GET", "/monitoring");

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.request("GET", "/health");

    }

    /*
    ==========================================
    START
    ==========================================
    */

    start() {

        return this.request("POST", "/start");

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    stop() {

        return this.request("POST", "/stop");

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    restart() {

        return this.request("POST", "/restart");

    }

    /*
    ==========================================
    PING
    ==========================================
    */

    ping() {

        return this.request("GET", "/ping");

    }

}

window.NodeAPI = new NodeAPI(
    window.NodeConfig?.api || {}
);
