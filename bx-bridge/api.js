"use strict";

/*
====================================================
BXS NETWORK
BRIDGE API ENGINE
Version: 3.0.0
====================================================
*/

class BridgeAPI {

    constructor(options = {}) {

        this.bridge =
            options.bridge;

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

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    TRANSFERS
    ==========================================
    */

    async transfer(request) {

        return this.transfers
            ?.transfer(request);

    }

    async deposit(request) {

        return this.transfers
            ?.deposit(request);

    }

    async withdraw(request) {

        return this.transfers
            ?.withdraw(request);

    }

    async transferStatus(id) {

        return this.transfers
            ?.get(id);

    }

    /*
    ==========================================
    RELAYER
    ==========================================
    */

    async relay(message) {

        return this.relayer
            ?.relay(message);

    }

    async relayQueue() {

        return this.relayer
            ?.pending()

            || [];

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validator(address) {

        return this.validators
            ?.get(address);

    }

    async validatorList() {

        return this.validators
            ?.list()

            || [];

    }

    /*
    ==========================================
    PROOFS
    ==========================================
    */

    async createProof(data) {

        return this.proof
            ?.create(data);

    }

    async verifyProof(id) {

        return this.proof
            ?.verify(id);

    }

    /*
    ==========================================
    MESSAGES
    ==========================================
    */

    async send(message) {

        return this.messages
            ?.send(message);

    }

    async receive(message) {

        return this.messages
            ?.receive(message);

    }

    /*
    ==========================================
    NETWORKS
    ==========================================
    */

    async networksList() {

        return this.networks
            ?.list()

            || [];

    }

    async network(id) {

        return this.networks
            ?.get(id);

    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    async assetsList() {

        return this.assets
            ?.list()

            || [];

    }

    async asset(symbol) {

        return this.assets
            ?.get(symbol);

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            bridge:

                this.bridge
                    ?.health?.(),

            transfers:

                this.transfers
                    ?.statistics?.(),

            relayer:

                this.relayer
                    ?.statistics?.(),

            validators:

                this.validators
                    ?.statistics?.(),

            proofs:

                this.proof
                    ?.statistics?.(),

            messages:

                this.messages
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
    ROUTES
    ==========================================
    */

    routes() {

        return [

            "/api/bridge",

            "/api/bridge/dashboard",

            "/api/bridge/health",

            "/api/transfers",

            "/api/transfers/:id",

            "/api/deposit",

            "/api/withdraw",

            "/api/relayer",

            "/api/validators",

            "/api/proofs",

            "/api/proofs/verify",

            "/api/messages",

            "/api/networks",

            "/api/assets"

        ];

    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    version() {

        return {

            name:
                "BXS Bridge API",

            version:
                "3.0.0"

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
                "bridge-api",

            version:
                "3.0.0",

            endpoints:
                this.routes().length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = BridgeAPI;
