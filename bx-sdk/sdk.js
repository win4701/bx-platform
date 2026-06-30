"use strict";

/*
====================================================
BXS NETWORK
SDK
Version: 3.0.0
====================================================
*/

const Client = require("./client");
const Provider = require("./provider");

const Wallet = require("./wallet");
const Chain = require("./chain");
const Validator = require("./validator");
const Governance = require("./governance");
const Bridge = require("./bridge");
const Deploy = require("./deploy");

const Contract = require("./contract");
const Transaction = require("./transaction");
const Account = require("./account");
const Network = require("./network");
const Event = require("./event");
const Signer = require("./signer");
const Cache = require("./cache");
const Utils = require("./utils");

class SDK {

    constructor(options = {}) {

        this.config =
            options;

        /*
        ======================================
        CORE
        ======================================
        */

        this.client =
            new Client(options);

        this.provider =
            new Provider(options);

        this.cache =
            new Cache(options);

        this.signer =
            new Signer(options);

        this.utils =
            new Utils(options);

        /*
        ======================================
        SERVICES
        ======================================
        */

        this.wallet =
            new Wallet(this);

        this.chain =
            new Chain(this);

        this.validator =
            new Validator(this);

        this.governance =
            new Governance(this);

        this.bridge =
            new Bridge(this);

        this.deploy =
            new Deploy(this);

        this.contract =
            new Contract(this);

        this.transaction =
            new Transaction(this);

        this.account =
            new Account(this);

        this.network =
            new Network(this);

        this.event =
            new Event(this);

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(endpoint) {

        return this.client.connect(

            endpoint

        );

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        return this.client.disconnect();

    }

    /*
    ==========================================
    LOGIN
    ==========================================
    */

    async login(credentials) {

        return this.provider.login(

            credentials

        );

    }

    /*
    ==========================================
    LOGOUT
    ==========================================
    */

    async logout() {

        return this.provider.logout();

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status() {

        return {

            connected:

                this.client.connected(),

            provider:

                this.provider.name(),

            network:

                await this.network.info()

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            sdk:
                "3.0.0",

            client:

                this.client.health(),

            provider:

                this.provider.health(),

            cache:

                this.cache.health(),

            connected:

                this.client.connected(),

            timestamp:

                Date.now()

        };

    }

}

module.exports = SDK;
