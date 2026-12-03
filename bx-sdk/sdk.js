"use strict";

/*
====================================================
BXS NETWORK
SDK
Version: 4.2.0
====================================================
*/

const Config = require("./sdk.config");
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

        this.config = {
            ...Config,
            ...options,
            authentication: {
                ...Config.authentication,
                ...(options.authentication || {})
            },
            cache: {
                ...Config.cache,
                ...(options.cache || {})
            },
            headers: {
                ...Config.headers,
                ...(options.headers || {})
            }
        };

        /*
        ======================================
        CORE
        ======================================
        */

        this.client =
            new Client(this.config);

        this.provider =
            new Provider(this.config);

        this.cache =
            new Cache(this.config);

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

        const result = await this.client.connect(endpoint);
        this.provider.set({ endpoint: this.client.endpoint });
        return result;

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
        const result = this.provider.login(credentials);
        this.client.token(result.token);
        return { authenticated: true };
    }

    async logout() {
        this.client.token(null);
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
                "4.2.0",

            client:

                this.client.health(),

            provider:

                this.provider.health(),

            cache:

                this.cache.health(),

            network:
                this.provider.health(),

            connected:

                this.client.connected(),

            timestamp:

                Date.now()

        };

    }

}

SDK.version = "4.2.0";
SDK.Config = Config;

module.exports = SDK;
