
"use strict";

/*
====================================================
BXS NETWORK
NODE STATISTICS
Version: 4.2.0
====================================================
*/

class NodeStatistics {

    constructor() {

        this.statistics = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.statistics();

        if (
            !result ||
            typeof result !== "object" ||
            result === null ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid statistics response from Node API."
            );
        }

        this.statistics = result;

        this.lastUpdated = Date.now();

        return this.statistics;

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
    GET
    ==========================================
    */

    get(key) {

        return this.statistics[key];

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        if (
            typeof key !== "string" ||
            !key.trim()
        ) {
            throw new TypeError(
                "Statistics key must be a non-empty string."
            );
        }

        this.statistics[key] = value;

        return value;

    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    blocks() {

        return this.get("blocks") ?? 0;

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    transactions() {

        return this.get("transactions") ?? 0;

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.get("peers") ?? 0;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return this.get("validators") ?? 0;

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    tps() {

        return this.get("tps") ?? 0;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.get("height") ?? 0;

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    uptime() {

        return this.get("uptime") ?? 0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.get("memory") ?? 0;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.statistics = {};

        this.lastUpdated = null;

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "statistics",

            status: "ready",

            loaded: Object.keys(
                this.statistics
            ).length,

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

window.NodeStatistics = new NodeStatistics();
