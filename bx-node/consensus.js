"use strict";

/*
====================================================
BXS NETWORK
NODE CONSENSUS
Version: 3.0.0
====================================================
*/

class NodeConsensus {

    constructor() {

        this.consensus =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.consensus =

            await NodeAPI.request(

                "GET",

                "/consensus"

            );

        return this.consensus;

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

        return this.consensus;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.consensus

            .status ||

            "offline";

    }

    /*
    ==========================================
    ALGORITHM
    ==========================================
    */

    algorithm() {

        return this.consensus

            .algorithm ||

            "PoS";

    }

    /*
    ==========================================
    ROUND
    ==========================================
    */

    round() {

        return this.consensus

            .round ||

            0;

    }

    /*
    ==========================================
    LEADER
    ==========================================
    */

    leader() {

        return this.consensus

            .leader ||

            null;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return this.consensus

            .validators ||

            [];

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        return NodeAPI.request(

            "POST",

            "/consensus/start"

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

            "/consensus/stop"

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

            "/consensus/restart"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return NodeAPI.request(

            "GET",

            "/consensus/statistics"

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

                "consensus",

            status:

                this.status(),

            round:

                this.round()

        };

    }

}

window.NodeConsensus = new NodeConsensus();
