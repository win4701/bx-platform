"use strict";

/*
====================================================
BXS NETWORK
BRIDGE RELAYER ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Relayer {

    constructor(options = {}) {

        this.adapters =
            options.adapters;

        this.messages =
            options.messages;

        this.validators =
            options.validators;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.running =
            false;

        this.queue = [];

        this.history =
            new Map();

        this.metrics = {

            queued: 0,

            relayed: 0,

            succeeded: 0,

            failed: 0,

            retries: 0

        };

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        this.running = true;

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.running = false;

        return true;

    }

    /*
    ==========================================
    RELAY
    ==========================================
    */

    async relay(message) {

        if (!this.running) {

            throw new Error(
                "RELAYER_OFFLINE"
            );

        }

        const adapter =

            this.adapters?.get(

                message.destination

            );

        if (!adapter) {

            throw new Error(
                "DESTINATION_ADAPTER_NOT_FOUND"
            );

        }

        const relay = {

            id:
                crypto.randomUUID(),

            ...message,

            status:
                "PROCESSING",

            createdAt:
                Date.now()

        };

        try {

            relay.txHash =

                await adapter.broadcast(

                    relay

                );

            relay.status =
                "SUCCESS";

            relay.completedAt =
                Date.now();

            this.metrics.relayed++;

            this.metrics.succeeded++;

        }

        catch (error) {

            relay.status =
                "FAILED";

            relay.error =
                error.message;

            this.metrics.failed++;

        }

        this.history.set(

            relay.id,

            relay

        );

        await this.persist();

        return relay;

    }

    /*
    ==========================================
    QUEUE
    ==========================================
    */

    enqueue(message) {

        const item = {

            id:
                crypto.randomUUID(),

            ...message,

            queuedAt:
                Date.now()

        };

        this.queue.push(item);

        this.metrics.queued++;

        return item;

    }

    /*
    ==========================================
    PROCESS QUEUE
    ==========================================
    */

    async process() {

        while (

            this.running &&

            this.queue.length

        ) {

            const message =

                this.queue.shift();

            await this.relay(
                message
            );

        }

        return true;

    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {

        const relay =
            this.get(id);

        if (!relay) {

            return null;

        }

        this.metrics.retries++;

        return this.relay(relay);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.history.get(id)

            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.history.values()

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {

        return this.queue;

    }

    /*
    ==========================================
    SUCCESSFUL
    ==========================================
    */

    successful() {

        return this.list()

            .filter(

                relay =>

                    relay.status ===
                    "SUCCESS"

            );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {

        return this.list()

            .filter(

                relay =>

                    relay.status ===
                    "FAILED"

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

                relay =>

                    relay.id
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    relay.txHash
                        ?.toLowerCase()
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

            "bridge.relayer",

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

            "bridge.relayer",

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

            queued:
                this.metrics.queued,

            relayed:
                this.metrics.relayed,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed,

            retries:
                this.metrics.retries,

            pending:
                this.queue.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online:
                this.running,

            service:
                "bridge-relayer",

            pending:
                this.queue.length,

            history:
                this.history.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Relayer;
