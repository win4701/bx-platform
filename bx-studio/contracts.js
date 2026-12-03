"use strict";

/*
====================================================
BXS NETWORK
SMART CONTRACT ENGINE
Version: 4.2.0
====================================================
*/

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

class Contracts {

    constructor(options = {}) {

        this.compiler =
            options.compiler;

        this.deployer =
            options.deployer;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.chain =
            options.chain;

        this.wallet =
            options.wallet;

        this.config =
            options.config || {};

        this.contracts =
            new Map();

        this.metrics = {

            created: 0,

            compiled: 0,

            deployed: 0,

            verified: 0,

            removed: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(

        name,

        source

    ) {

        const contract = {

            id:
                crypto.randomUUID(),

            name,

            source,

            version:
                "1.0.0",

            status:
                "CREATED",

            hash:

                crypto

                    .createHash("sha256")

                    .update(source)

                    .digest("hex"),

            createdAt:
                Date.now()

        };

        this.contracts.set(

            contract.id,

            contract

        );

        this.metrics.created++;

        await this.persist();

        return contract;

    }

    /*
    ==========================================
    COMPILE
    ==========================================
    */

    async compile(id) {

        const contract =
            this.get(id);

        if (!contract) {

            throw new Error(
                "CONTRACT_NOT_FOUND"
            );

        }

        contract.bytecode =

            Buffer

                .from(

                    contract.source

                )

                .toString("base64");

        contract.abi = [];

        contract.status =
            "COMPILED";

        contract.compiledAt =
            Date.now();

        this.metrics.compiled++;

        return contract;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const contract =
            this.get(id);

        if (!contract) {

            return false;

        }

        const hash =

            crypto

                .createHash("sha256")

                .update(

                    contract.source

                )

                .digest("hex");

        const valid =

            hash ===
            contract.hash;

        if (valid) {

            contract.verified =
                true;

            this.metrics.verified++;

        }

        return valid;

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(

        id,

        network = "mainnet"

    ) {

        const contract =
            this.get(id);

        if (!contract) {

            throw new Error(
                "CONTRACT_NOT_FOUND"
            );

        }

        if (

            contract.status !==
            "COMPILED"

        ) {

            await this.compile(id);

        }

        contract.address =

            "BXSCT" +

            crypto

                .randomBytes(20)

                .toString("hex")

                .toUpperCase();

        contract.network =
            network;

        contract.status =
            "DEPLOYED";

        contract.deployedAt =
            Date.now();

        this.metrics.deployed++;

        return contract;

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(file) {

        const source =

            fs.readFileSync(

                file,

                "utf8"

            );

        return this.create(

            path.basename(file),

            source

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export(id) {

        return this.get(id);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.contracts.get(id)
            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.contracts.values()

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.list()

            .filter(

                contract =>

                    contract.name

                        .toLowerCase()

                        .includes(keyword)

            );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(id) {

        const removed =

            this.contracts.delete(id);

        if (removed) {

            this.metrics.removed++;

        }

        return removed;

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

            "studio.contracts",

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

            "studio.contracts",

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

            contracts:
                this.contracts.size,

            created:
                this.metrics.created,

            compiled:
                this.metrics.compiled,

            deployed:
                this.metrics.deployed,

            verified:
                this.metrics.verified,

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

            contracts:
                this.contracts.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = Contracts;
