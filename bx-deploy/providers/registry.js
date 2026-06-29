"use strict";

/*
====================================================
BXS NETWORK
DEPLOY PROVIDERS REGISTRY
Version: 3.0.0
====================================================
*/

class ProviderRegistry {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            new Map();

        this.defaultProvider =
            options.defaultProvider ||

            "local";

        this.metrics = {

            registered: 0,

            removed: 0,

            resolved: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(name, provider) {

        if (

            !name ||

            !provider

        ) {

            throw new Error(

                "INVALID_PROVIDER"

            );

        }

        this.providers.set(

            name,

            provider

        );

        this.metrics.registered++;

        await this.persist();

        return provider;

    }

    /*
    ==========================================
    UNREGISTER
    ==========================================
    */

    async unregister(name) {

        if (

            !this.exists(name)

        ) {

            return false;

        }

        this.providers.delete(

            name

        );

        this.metrics.removed++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        this.metrics.resolved++;

        return (

            this.providers.get(name)

            ||

            this.providers.get(

                this.defaultProvider

            )

            ||

            null

        );

    }

    /*
    ==========================================
    DEFAULT
    ==========================================
    */

    setDefault(name) {

        if (

            !this.exists(name)

        ) {

            return false;

        }

        this.defaultProvider =
            name;

        return true;

    }

    /*
    ==========================================
    DEFAULT PROVIDER
    ==========================================
    */

    default() {

        return this.get(

            this.defaultProvider

        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(name) {

        return this.providers.has(

            name

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.providers.keys()

        );

    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return Array.from(

            this.providers.entries()

        ).map(

            ([name, provider]) => ({

                name,

                class:

                    provider

                        ?.constructor

                        ?.name ||

                    "Unknown"

            })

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

                name =>

                    name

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

            "deploy.providers",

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

            "deploy.providers",

            this.list()

        );

    }

    /*
    ==========================================
    LOAD DEFAULT PROVIDERS
    ==========================================
    */

    async loadDefaults() {

        const Local =
            require("./local");

        const Docker =
            require("./docker");

        const Kubernetes =
            require("./kubernetes");

        const AWS =
            require("./aws");

        const Azure =
            require("./azure");

        const GCP =
            require("./gcp");

        const SSH =
            require("./ssh");

        await this.register(

            "local",

            new Local()

        );

        await this.register(

            "docker",

            new Docker()

        );

        await this.register(

            "kubernetes",

            new Kubernetes()

        );

        await this.register(

            "aws",

            new AWS()

        );

        await this.register(

            "azure",

            new Azure()

        );

        await this.register(

            "gcp",

            new GCP()

        );

        await this.register(

            "ssh",

            new SSH()

        );

        return this.list();

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:

                this.providers.size,

            default:

                this.defaultProvider,

            registered:

                this.metrics.registered,

            removed:

                this.metrics.removed,

            resolved:

                this.metrics.resolved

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
                "deploy-provider-registry",

            providers:

                this.providers.size,

            default:

                this.defaultProvider,

            statistics:

                this.statistics(),

            timestamp:

                Date.now()

        };

    }

}

module.exports = ProviderRegistry;
