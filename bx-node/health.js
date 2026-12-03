
"use strict";

/*
====================================================
BXS NETWORK
NODE HEALTH
Version: 4.2.0
====================================================
*/

class NodeHealth {

    constructor() {

        this.health = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.health();

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid node health response from API."
            );
        }

        this.health = result;

        this.lastUpdated = Date.now();

        return this.health;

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

        return { ...this.health };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.health.status ?? "offline";

    }

    /*
    ==========================================
    ONLINE
    ==========================================
    */

    online() {

        return this.status() === "online";

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    uptime() {

        return this.health.uptime ?? 0;

    }

    /*
    ==========================================
    CPU
    ==========================================
    */

    cpu() {

        return this.health.cpu ?? 0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.health.memory ?? 0;

    }

    /*
    ==========================================
    DISK
    ==========================================
    */

    disk() {

        return this.health.disk ?? 0;

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.health.peers ?? 0;

    }

    /*
    ==========================================
    SYNCHRONIZED
    ==========================================
    */

    synchronized() {

        return Boolean(
            this.health.synchronized
        );

    }

    /*
    ==========================================
    CHECK
    ==========================================
    */

    async check() {

        return NodeAPI.request(
            "GET",
            "/health/check"
        );

    }

    /*
    ==========================================
    HEALTH STATUS
    ==========================================
    */

    healthStatus() {

        return {

            module: "health",

            status: this.status(),

            online: this.online(),

            synchronized: this.synchronized(),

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

window.NodeHealth = new NodeHealth();
