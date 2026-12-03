
"use strict";

/*
====================================================
BXS NETWORK
NODE SYNC
Version: 4.2.0
====================================================
*/

class NodeSync {

    constructor() {

        this.sync = {};

        this.lastUpdated = null;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.request(
            "GET",
            "/sync"
        );

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid synchronization response from Node API."
            );
        }

        this.sync = result;

        this.lastUpdated = Date.now();

        return this.sync;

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

        return { ...this.sync };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.sync.status ?? "idle";

    }

    /*
    ==========================================
    PROGRESS
    ==========================================
    */

    progress() {

        const value = Number(this.sync.progress ?? 0);

        if (!Number.isFinite(value)) {
            return 0;
        }

        return Math.min(100, Math.max(0, value));

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.sync.height ?? 0;

    }

    /*
    ==========================================
    TARGET
    ==========================================
    */

    target() {

        return this.sync.target ?? 0;

    }

    /*
    ==========================================
    REMAINING
    ==========================================
    */

    remaining() {

        return this.sync.remaining ?? 0;

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        return NodeAPI.request(
            "POST",
            "/sync/start"
        );

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        return NodeAPI.request(
            "POST",
            "/sync/stop"
        );

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart() {

        return NodeAPI.request(
            "POST",
            "/sync/restart"
        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    async reset() {

        return NodeAPI.request(
            "POST",
            "/sync/reset"
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "sync",

            status: this.status(),

            progress: this.progress(),

            height: this.height(),

            target: this.target(),

            remaining: this.remaining(),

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

window.NodeSync = new NodeSync();
