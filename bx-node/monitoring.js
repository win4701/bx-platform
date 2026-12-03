
"use strict";

/*
====================================================
BXS NETWORK
NODE MONITORING
Version: 4.2.0
====================================================
*/

class NodeMonitoring {

    constructor() {

        this.monitoring = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.monitoring();

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid monitoring response from Node API."
            );
        }

        this.monitoring = result;

        this.lastUpdated = Date.now();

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

        return { ...this.monitoring };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.monitoring.status ?? "offline";

    }

    /*
    ==========================================
    CPU
    ==========================================
    */

    cpu() {

        return this.monitoring.cpu ?? 0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.monitoring.memory ?? 0;

    }

    /*
    ==========================================
    DISK
    ==========================================
    */

    disk() {

        return this.monitoring.disk ?? 0;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network() {

        const value = this.monitoring.network;

        return (
            value &&
            typeof value === "object" &&
            !Array.isArray(value)
        )
            ? { ...value }
            : {};

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    latency() {

        return this.monitoring.latency ?? 0;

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

            module: "monitoring",

            status: this.status(),

            cpu: this.cpu(),

            memory: this.memory(),

            disk: this.disk(),

            latency: this.latency(),

            lastUpdated: this.lastUpdated,

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeMonitoring = new NodeMonitoring();
