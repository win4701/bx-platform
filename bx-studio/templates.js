"use strict";

/*
====================================================
BXS NETWORK
PROJECT TEMPLATES ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Templates {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.templates =
            new Map();

        this.metrics = {

            registered: 0,

            generated: 0,

            removed: 0

        };

        this.registerDefaults();

    }

    /*
    ==========================================
    DEFAULT TEMPLATES
    ==========================================
    */

    registerDefaults() {

        this.register({

            name: "default",

            description:
                "Default BXS Project"

        });

        this.register({

            name: "token",

            description:
                "Fungible Token"

        });

        this.register({

            name: "nft",

            description:
                "NFT Collection"

        });

        this.register({

            name: "dao",

            description:
                "DAO Governance"

        });

        this.register({

            name: "validator",

            description:
                "Validator Node"

        });

        this.register({

            name: "bridge",

            description:
                "Cross Chain Bridge"

        });

        this.register({

            name: "treasury",

            description:
                "Treasury Module"

        });

        this.register({

            name: "contract",

            description:
                "Smart Contract"

        });

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(template) {

        const item = {

            id:
                crypto.randomUUID(),

            name:
                template.name,

            description:
                template.description ||

                "",

            version:

                template.version ||

                "1.0.0",

            files:

                template.files ||

                [],

            metadata:

                template.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.templates.set(

            item.name,

            item

        );

        this.metrics.registered++;

        return item;

    }

    /*
    ==========================================
    GENERATE
    ==========================================
    */

    async generate(

        name,

        projectName

    ) {

        const template =
            this.get(name);

        if (!template) {

            throw new Error(
                "TEMPLATE_NOT_FOUND"
            );

        }

        this.metrics.generated++;

        return {

            project:

                projectName,

            template:
                template.name,

            files:
                template.files,

            metadata:
                template.metadata,

            generatedAt:
                Date.now()

        };

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        return this.templates.get(
            name
        ) || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(name) {

        return this.templates.has(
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

            this.templates.values()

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

                template =>

                    template.name

                        .toLowerCase()

                        .includes(keyword)

                    ||

                    template.description

                        .toLowerCase()

                        .includes(keyword)

            );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        const removed =

            this.templates.delete(
                name
            );

        if (removed) {

            this.metrics.removed++;

        }

        return removed;

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(template) {

        return this.register(
            template
        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export(name) {

        return this.get(name);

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

            "studio.templates",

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

            "studio.templates",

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

            templates:
                this.templates.size,

            registered:
                this.metrics.registered,

            generated:
                this.metrics.generated,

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

            templates:
                this.templates.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = Templates;
