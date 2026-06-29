"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class Bridge extends EventEmitter {

    constructor(options = {}) {

        super();

        this.transfers =
            options.transfers;

        this.relayer =
            options.relayer;

        this.validators =
            options.validators;

        this.proof =
            options.proof;

        this.messages =
            options.messages;

        this.networks =
            options.networks;

        this.assets =
            options.assets;

        this.adapters =
            options.adapters;

        this.api =
            options.api;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.started =
            false;

        this.startedAt =
            null;

        this.metrics = {

            transfers: 0,

            deposits: 0,

            withdrawals: 0,

            relayed: 0,

            verified: 0,

            failed: 0

        };

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (this.started) {

            return true;

        }

        await this.networks?.initialize?.();

        await this.adapters?.initialize?.();

        await this.relayer?.start?.();

        this.started = true;

        this.startedAt = Date.now();

        this.emit("started");

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        await this.relayer?.stop?.();

        await this.adapters?.shutdown?.();

        this.started = false;

        this.emit("stopped");

        return true;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(request) {

        const result =

            await this.transfers
                ?.transfer?.(request);

        this.metrics.transfers++;

        this.emit(

            "transfer",

            result

        );

        return result;

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(request) {

        const result =

            await this.transfers
                ?.deposit?.(request);

        this.metrics.deposits++;

        this.emit(

            "deposit",

            result

        );

        return result;

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(request) {

        const result =

            await this.transfers
                ?.withdraw?.(request);

        this.metrics.withdrawals++;

        this.emit(

            "withdraw",

            result

        );

        return result;

    }

    /*
    ==========================================
    VERIFY PROOF
    ==========================================
    */

    async verify(proof) {

        const valid =

            await this.proof
                ?.verify?.(proof);

        if (valid) {

            this.metrics.verified++;

        }

        return valid;

    }

    /*
    ==========================================
    RELAY MESSAGE
    ==========================================
    */

    async relay(message) {

        const result =

            await this.relayer
                ?.relay?.(message);

        this.metrics.relayed++;

        return result;

    }

    /*
    ==========================================
    SEND MESSAGE
    ==========================================
    */

    async send(message) {

        return this.messages
            ?.send?.(message);

    }

    /*
    ==========================================
    RECEIVE MESSAGE
    ==========================================
    */

    async receive(message) {

        return this.messages
            ?.receive?.(message);

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network(name) {

        return this.networks
            ?.get?.(name)

            || null;

    }

    /*
    ==========================================
    ASSET
    ==========================================
    */

    asset(symbol) {

        return this.assets
            ?.get?.(symbol)

            || null;

    }

    /*
    ==========================================
    ADAPTER
    ==========================================
    */

    adapter(network) {

        return this.adapters
            ?.get?.(network)

            || null;

    }

    /*
    ==========================================
    API
    ==========================================
    */

    routes() {

        return this.api
            ?.routes?.()

            || [];

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            bridge:
                this.status(),

            relayer:

                this.relayer
                    ?.statistics?.(),

            validators:

                this.validators
                    ?.statistics?.(),

            transfers:

                this.transfers
                    ?.statistics?.(),

            networks:

                this.networks
                    ?.statistics?.(),

            assets:

                this.assets
                    ?.statistics?.()

        };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            running:
                this.started,

            uptime:

                this.started

                    ? Date.now() - this.startedAt

                    : 0,

            startedAt:
                this.startedAt

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            ...this.metrics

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
                this.started,

            service:
                "bridge",

            version:
                "3.0.0",

            uptime:

                this.started

                    ? Date.now() - this.startedAt

                    : 0,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Bridge;
