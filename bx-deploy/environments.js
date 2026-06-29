"use strict";

/*
====================================================
BXS NETWORK
DEPLOY ENVIRONMENTS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Environments {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.environments =
            new Map();

        this.metrics = {

            created: 0,

            updated: 0,

            deleted: 0,

            activated: 0

        };

        this.seed();

    }

    /*
    ==========================================
    DEFAULT ENVIRONMENTS
    ==========================================
    */

    seed() {

        [

            "local",

            "development",

            "testing",

            "staging",

            "production",

            "mainnet"

        ].forEach(

            name =>

                this.environments.set(

                    name,

                    {

                        id:
                            crypto.randomUUID(),

                        name,

                        active:
                            false,

                        variables:
                            {},

                        createdAt:
                            Date.now()

                    }

                )

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        if (

            this.exists(

                data.name

            )

        ) {

            return this.get(

                data.name

            );

        }

        const environment = {

            id:
                crypto.randomUUID(),

            name:
                data.name,

            active:
                false,

            variables:

                data.variables ||

                {},

            metadata:

                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.environments.set(

            environment.name,

            environment

        );

        this.metrics.created++;

        await this.persist();

        return environment;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(

        name,

        changes = {}

    ) {

        const env =
            this.get(name);

        if (!env) {

            return null;

        }

        Object.assign(

            env,

            changes,

            {

                updatedAt:
                    Date.now()

            }

        );

        this.metrics.updated++;

        await this.persist();

        return env;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(name) {

        if (

            !this.exists(name)

        ) {

            return false;

        }

        this.environments.delete(

            name

        );

        this.metrics.deleted++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    ACTIVATE
    ==========================================
    */

    async activate(name) {

        const env =
            this.get(name);

        if (!env) {

            return false;

        }

        for (

            const item

            of

            this.environments.values()

        ) {

            item.active =
                false;

        }

        env.active =
            true;

        env.activatedAt =
            Date.now();

        this.metrics.activated++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {

        return this.list()

            .find(

                env =>

                    env.active

            )

            ||

            null;

    }

    /*
    ==========================================
    VARIABLES
    ==========================================
    */

    variables(name) {

        return this.get(name)

            ?.variables ||

            {};

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        return this.environments.get(name)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(name) {

        return this.environments.has(name);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.environments.values()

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

                env =>

                    env.name

                        .toLowerCase()

                        .includes(

                            keyword

                        )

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

            "deploy.environments",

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

            "deploy.environments",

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
                this.environments.size,

            active:
                this.active()

                    ?.name ||

                null,

            created:
                this.metrics.created,

            updated:
                this.metrics.updated,

            deleted:
                this.metrics.deleted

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
                "deploy-environments",

            environments:
                this.environments.size,

            active:
                this.active()

                    ?.name ||

                null,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Environments;
