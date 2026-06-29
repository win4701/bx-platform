"use strict";

/*
====================================================
BXS NETWORK
DEPLOY NODES MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Nodes {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.nodes =
            new Map();

        this.metrics = {

            deployed: 0,

            running: 0,

            stopped: 0,

            restarted: 0,

            removed: 0

        };

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(data = {}) {

        const node = {

            id:

                crypto.randomUUID(),

            name:

                data.name ||

                "node",

            type:

                data.type ||

                "full",

            provider:

                data.provider ||

                "local",

            host:

                data.host ||

                "127.0.0.1",

            port:

                data.port ||

                8545,

            status:

                "RUNNING",

            metadata:

                data.metadata ||

                {},

            createdAt:

                Date.now()

        };

        const provider =

            this.providers
                ?.get?.(

                    node.provider

                );

        if (

            provider?.deploy

        ) {

            await provider.deploy(

                node

            );

        }

        this.nodes.set(

            node.id,

            node

        );

        this.metrics.deployed++;

        this.metrics.running++;

        await this.persist();

        return node;

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start(id) {

        const node =
            this.get(id);

        if (!node) {

            return false;

        }

        if (

            node.status !==

            "RUNNING"

        ) {

            node.status =
                "RUNNING";

            node.startedAt =
                Date.now();

            this.metrics.running++;

            if (

                this.metrics.stopped >

                0

            ) {

                this.metrics.stopped--;

            }

        }

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop(id) {

        const node =
            this.get(id);

        if (!node) {

            return false;

        }

        if (

            node.status ===

            "RUNNING"

        ) {

            node.status =
                "STOPPED";

            node.stoppedAt =
                Date.now();

            this.metrics.stopped++;

            if (

                this.metrics.running >

                0

            ) {

                this.metrics.running--;

            }

        }

        return true;

    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart(id) {

        const node =
            this.get(id);

        if (!node) {

            return false;

        }

        await this.stop(id);

        await this.start(id);

        this.metrics.restarted++;

        return true;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        const node =
            this.get(id);

        if (!node) {

            return false;

        }

        const provider =

            this.providers
                ?.get?.(

                    node.provider

                );

        if (

            provider?.remove

        ) {

            await provider.remove(

                node

            );

        }

        this.nodes.delete(id);

        this.metrics.removed++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.nodes.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.nodes.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.nodes.values()

        );

    }

    /*
    ==========================================
    RUNNING
    ==========================================
    */

    running() {

        return this.list()

            .filter(

                node =>

                    node.status ===

                    "RUNNING"

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =

            String(keyword)

                .toLowerCase();

        return this.list()

            .filter(

                node =>

                    node.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    node.type
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    node.provider
                        .toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "deploy.nodes",

            this.list()

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;

        }

        await this.cache.set(

            "deploy.nodes",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.nodes.size,

            running:
                this.running().length,

            deployed:
                this.metrics.deployed,

            restarted:
                this.metrics.restarted,

            removed:
                this.metrics.removed

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            service:
                "deploy-nodes",

            nodes:
                this.nodes.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Nodes;
