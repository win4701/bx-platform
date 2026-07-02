"use strict";

/*
====================================================
BXS NETWORK
NODE HEALTH
Version: 3.0.0
====================================================
*/

class NodeHealth {

    constructor() {

        this.health =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.health =

            await NodeAPI.health();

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

        return this.health;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.health

            .status ||

            "offline";

    }

    /*
    ==========================================
    ONLINE
    ==========================================
    */

    online() {

        return this.status() ===

            "online";

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    uptime() {

        return this.health

            .uptime ||

            0;

    }

    /*
    ==========================================
    CPU
    ==========================================
    */

    cpu() {

        return this.health

            .cpu ||

            0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.health

            .memory ||

            0;

    }

    /*
    ==========================================
    DISK
    ==========================================
    */

    disk() {

        return this.health

            .disk ||

            0;

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.health

            .peers ||

            0;

    }

    /*
    ==========================================
    SYNCHRONIZED
    ==========================================
    */

    synchronized() {

        return Boolean(

            this.health

                .synchronized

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
    HEALTH
    ==========================================
    */

    healthStatus() {

        return {

            module:

                "health",

            status:

                this.status(),

            online:

                this.online(),

            synchronized:

                this.synchronized()

        };

    }

}

window.NodeHealth = new NodeHealth();
