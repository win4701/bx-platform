"use strict";

/*
====================================================
BXS NETWORK
NODE STATISTICS
Version: 3.0.0
====================================================
*/

class NodeStatistics {

    constructor() {

        this.statistics =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.statistics =

            await NodeAPI.statistics();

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

        return this.statistics[
            key
        ];

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.statistics[
            key
        ] = value;

        return value;

    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    blocks() {

        return this.get(

            "blocks"

        ) ||

        0;

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    transactions() {

        return this.get(

            "transactions"

        ) ||

        0;

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    peers() {

        return this.get(

            "peers"

        ) ||

        0;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return this.get(

            "validators"

        ) ||

        0;

    }

    /*
    ==========================================
    TPS
    ==========================================
    */

    tps() {

        return this.get(

            "tps"

        ) ||

        0;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.get(

            "height"

        ) ||

        0;

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    uptime() {

        return this.get(

            "uptime"

        ) ||

        0;

    }

    /*
    ==========================================
    MEMORY
    ==========================================
    */

    memory() {

        return this.get(

            "memory"

        ) ||

        0;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.statistics =
            {};

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "statistics",

            loaded:

                Object.keys(

                    this.statistics

                ).length

        };

    }

}

window.NodeStatistics = new NodeStatistics();
