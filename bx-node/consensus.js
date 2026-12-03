
"use strict";

/*
====================================================
BXS NETWORK
NODE CONSENSUS
Version: 4.2.0
====================================================
*/

class NodeConsensus {

    constructor() {

        this.consensus = {};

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
            "/consensus"
        );

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid consensus response from Node API."
            );
        }

        this.consensus = result;

        this.lastUpdated = Date.now();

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

        return { ...this.consensus };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return this.consensus.status ?? "offline";

    }

    /*
    ==========================================
    ALGORITHM
    ==========================================
    */

    algorithm() {

        return this.consensus.algorithm ?? "PoS";

    }

    /*
    ==========================================
    ROUND
    ==========================================
    */

    round() {

        return this.consensus.round ?? 0;

    }

    /*
    ==========================================
    LEADER
    ==========================================
    */

    leader() {

        return this.consensus.leader ?? null;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators() {

        return Array.isArray(this.consensus.validators)
            ? [...this.consensus.validators]
            : [];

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

            module: "consensus",

            status: this.status(),

            algorithm: this.algorithm(),

            round: this.round(),

            validators: this.validators().length,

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

window.NodeConsensus = new NodeConsensus();
