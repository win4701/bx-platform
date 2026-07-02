"use strict";

/*
====================================================
BXS NETWORK
NODE SYNC
Version: 3.0.0
====================================================
*/

class NodeSync {

    constructor() {

        this.sync =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.sync =

            await NodeAPI.request(

                "GET",

                "/sync"

            );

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

        return this.sync;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.sync

            .status ||

            "idle";

    }

    /*
    ==========================================
    PROGRESS
    ==========================================
    */

    progress() {

        return this.sync

            .progress ||

            0;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.sync

            .height ||

            0;

    }

    /*
    ==========================================
    TARGET
    ==========================================
    */

    target() {

        return this.sync

            .target ||

            0;

    }

    /*
    ==========================================
    REMAINING
    ==========================================
    */

    remaining() {

        return this.sync

            .remaining ||

            0;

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

            module:

                "sync",

            status:

                this.status(),

            progress:

                this.progress()

        };

    }

}

window.NodeSync = new NodeSync();
