"use strict";

/*
====================================================
BXS NETWORK
NODE MONITORING
Version: 3.0.0
====================================================
*/

class NodeMonitoring {

    constructor() {

        this.monitoring =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.monitoring =

            await NodeAPI.monitoring();

        return this.monitoring;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return this.monitoring;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.monitoring

            .status ||

            "offline";

    }

    /*
    ==========================================
    CPU
    ==========================================
    */

    cpu() {

        return this.monitoring

            .cpu ||

            0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.monitoring

            .memory ||

            0;

    }

    /*
    ==========================================
    DISK
    ==========================================
    */

    disk() {

        return this.monitoring

            .disk ||

            0;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network() {

        return this.monitoring

            .network ||

            {};

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    latency() {

        return this.monitoring

            .latency ||

            0;

    }

    /*
    ==========================================
    ALERTS
    ==========================================
    */

    async alerts() {

        return NodeAPI.request(

            "GET",

            "/monitoring/alerts"

        );

    }

    /*
    ==========================================
    LOGS
    ==========================================
    */

    async logs() {

        return NodeAPI.request(

            "GET",

            "/monitoring/logs"

        );

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    async metrics() {

        return NodeAPI.request(

            "GET",

            "/monitoring/metrics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "monitoring",

            status:

                this.status(),

            cpu:

                this.cpu(),

            memory:

                this.memory()

        };

    }

}

window.NodeMonitoring = new NodeMonitoring();
