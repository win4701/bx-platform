
"use strict";

/*
====================================================
BXS NETWORK
NODE
Version: 4.2.0
====================================================
*/

class BXNode {

    constructor() {

        this.ready = false;

        this.status = "offline";

        this.peers = [];

        this.statistics = {};

        this.errors = [];

        this.lastUpdated = null;

        this.refreshButton = null;

        this.refreshHandler = () => this.refresh();

        this.initialize();

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        this.bind();

        try {

            await this.refresh();

            this.ready = true;

            return this.state();

        } catch (error) {

            this.ready = true;

            this.status = "error";

            throw error;

        }

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    bind() {

        const button = document.getElementById(
            "refreshNodeBtn"
        );

        if (this.refreshButton === button) {
            return;
        }

        if (this.refreshButton) {

            this.refreshButton.removeEventListener(
                "click",
                this.refreshHandler
            );

        }

        this.refreshButton = button;

        this.refreshButton?.addEventListener(
            "click",
            this.refreshHandler
        );

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        const tasks = [

            this.loadNode(),

            this.loadPeers(),

            this.loadNetwork(),

            this.loadBlockchain(),

            this.loadMempool(),

            this.loadValidator(),

            this.loadStatistics(),

            this.loadMonitoring(),

            this.loadHealth()

        ];

        const results = await Promise.allSettled(tasks);

        this.errors = results
            .filter(result => result.status === "rejected")
            .map(result => ({
                message: result.reason?.message || String(result.reason)
            }));

        this.lastUpdated = Date.now();

        this.status = this.errors.length === 0
            ? "online"
            : "error";

        if (this.errors.length > 0) {

            const error = new Error(
                "Node refresh completed with errors."
            );

            error.errors = this.errors;

            throw error;

        }

        return this.state();

    }

    /*
    ==========================================
    NODE
    ==========================================
    */

    async loadNode() {

        const result = await NodeAPI.node();

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            throw new TypeError(
                "Invalid node response."
            );
        }

        return result;

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    async loadPeers() {

        const result = await NodePeer.load();

        this.peers = result;

        return result;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async loadNetwork() {

        return NodeNetwork.load();

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    async loadBlockchain() {

        return NodeBlockchain.load();

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async loadMempool() {

        return NodeMempool.load();

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async loadValidator() {

        return NodeValidator.load();

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async loadStatistics() {

        const result = await NodeStatistics.load();

        this.statistics = result;

        return result;

    }

    /*
    ==========================================
    MONITORING
    ==========================================
    */

    async loadMonitoring() {

        return NodeMonitoring.load();

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async loadHealth() {

        return NodeHealth.load();

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        await NodeAPI.start();

        this.status = "online";

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        await NodeAPI.stop();

        this.status = "offline";

        return true;

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart() {

        await NodeAPI.restart();

        this.status = "starting";

        await this.refresh();

        this.status = "online";

        return true;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    state() {

        return {

            ready: this.ready,

            status: this.status,

            peers: this.peers.length,

            statistics: {
                ...this.statistics
            },

            errors: [...this.errors],

            lastUpdated: this.lastUpdated

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "node",

            status: this.status,

            ready: this.ready,

            peers: this.peers.length,

            errors: this.errors.length,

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

window.Node = new BXNode();
