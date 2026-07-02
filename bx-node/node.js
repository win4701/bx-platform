"use strict";

/*
====================================================
BXS NETWORK
NODE
Version: 3.0.0
====================================================
*/

class BXNode {

    constructor() {

        this.ready =
            false;

        this.status =
            "offline";

        this.peers =
            [];

        this.statistics =
            {};

        this.initialize();

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        this.bind();

        await this.refresh();

        this.ready =
            true;

        this.status =
            "online";

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    bind() {

        document

            .getElementById(

                "refreshNodeBtn"

            )

            ?.addEventListener(

                "click",

                () =>

                    this.refresh()

            );

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        await Promise.all([

            this.loadNode(),

            this.loadPeers(),

            this.loadNetwork(),

            this.loadBlockchain(),

            this.loadMempool(),

            this.loadValidator(),

            this.loadStatistics(),

            this.loadMonitoring(),

            this.loadHealth()

        ]);

    }

    /*
    ==========================================
    NODE
    ==========================================
    */

    async loadNode() {

        return {};

    }

    /*
    ==========================================
    PEERS
    ==========================================
    */

    async loadPeers() {

        return [];

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async loadNetwork() {

        return {};

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    async loadBlockchain() {

        return {};

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async loadMempool() {

        return [];

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async loadValidator() {

        return {};

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async loadStatistics() {

        return {};

    }

    /*
    ==========================================
    MONITORING
    ==========================================
    */

    async loadMonitoring() {

        return {};

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async loadHealth() {

        return {};

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        this.status =
            "online";

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.status =
            "offline";

        return true;

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart() {

        await this.stop();

        await this.start();

        return true;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    state() {

        return {

            ready:

                this.ready,

            status:

                this.status,

            peers:

                this.peers.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "node",

            status:

                this.status,

            ready:

                this.ready

        };

    }

}

window.Node = new BXNode();
