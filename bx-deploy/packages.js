"use strict";

/*
====================================================
BXS NETWORK
DEPLOY PACKAGE MANAGER
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

class Packages {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.output =

            options.output ||

            path.join(

                process.cwd(),

                "packages"

            );

        this.packages =
            new Map();

        this.metrics = {

            created: 0,

            loaded: 0,

            exported: 0,

            deleted: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(build = {}) {

        await fs.mkdir(

            this.output,

            {

                recursive: true

            }

        );

        const pkg = {

            id:
                crypto.randomUUID(),

            name:
                build.name ||

                "application",

            version:
                build.version ||

                "1.0.0",

            buildId:
                build.id ||

                null,

            filename:

                `${build.name || "package"}-${build.version || "1.0.0"}.bxs`,

            checksum:

                crypto

                    .createHash("sha256")

                    .update(

                        JSON.stringify(build)

                    )

                    .digest("hex"),

            createdAt:
                Date.now()

        };

        pkg.path =

            path.join(

                this.output,

                pkg.filename

            );

        await fs.writeFile(

            pkg.path,

            JSON.stringify(

                {

                    package: pkg,

                    build

                },

                null,

                4

            )

        );

        this.packages.set(

            pkg.id,

            pkg

        );

        this.metrics.created++;

        await this.persist();

        return pkg;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load(file) {

        const data =

            JSON.parse(

                await fs.readFile(

                    file,

                    "utf8"

                )

            );

        this.metrics.loaded++;

        return data;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export(id, destination) {

        const pkg =
            this.get(id);

        if (!pkg) {

            return null;

        }

        await fs.copyFile(

            pkg.path,

            destination

        );

        this.metrics.exported++;

        return destination;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        const pkg =
            this.get(id);

        if (!pkg) {

            return false;

        }

        try {

            await fs.unlink(

                pkg.path

            );

        }

        catch {

        }

        this.packages.delete(id);

        this.metrics.deleted++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const pkg =
            this.get(id);

        if (!pkg) {

            return false;

        }

        try {

            await fs.access(

                pkg.path

            );

            return true;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.packages.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.packages.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.packages.values()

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

                pkg =>

                    pkg.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    pkg.version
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

            "deploy.packages",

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

            "deploy.packages",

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
                this.packages.size,

            created:
                this.metrics.created,

            loaded:
                this.metrics.loaded,

            exported:
                this.metrics.exported,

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
                "deploy-packages",

            packages:
                this.packages.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Packages;
