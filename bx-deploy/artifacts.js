"use strict";

/*
====================================================
BXS NETWORK
DEPLOY ARTIFACTS ENGINE
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

class Artifacts {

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

                "artifacts"

            );

        this.artifacts =
            new Map();

        this.metrics = {

            created: 0,

            loaded: 0,

            deleted: 0,

            exported: 0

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

        const artifact = {

            id:

                crypto.randomUUID(),

            name:

                build.name ||

                "unknown",

            version:

                build.version ||

                "1.0.0",

            buildId:

                build.id ||

                null,

            filename:

                `${build.name || "build"}-${build.version || "1.0.0"}.json`,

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

        const file =

            path.join(

                this.output,

                artifact.filename

            );

        await fs.writeFile(

            file,

            JSON.stringify(

                {

                    artifact,

                    build

                },

                null,

                4

            )

        );

        artifact.path =
            file;

        this.artifacts.set(

            artifact.id,

            artifact

        );

        this.metrics.created++;

        await this.persist();

        return artifact;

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

        const artifact =
            this.get(id);

        if (!artifact) {

            return null;

        }

        await fs.copyFile(

            artifact.path,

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

        const artifact =
            this.get(id);

        if (!artifact) {

            return false;

        }

        try {

            await fs.unlink(

                artifact.path

            );

        }

        catch {

        }

        this.artifacts.delete(id);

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

        const artifact =
            this.get(id);

        if (!artifact) {

            return false;

        }

        try {

            await fs.access(

                artifact.path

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

        return this.artifacts.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.artifacts.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.artifacts.values()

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

                artifact =>

                    artifact.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    artifact.version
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

            "deploy.artifacts",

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

            "deploy.artifacts",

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
                this.artifacts.size,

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
                "deploy-artifacts",

            artifacts:
                this.artifacts.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Artifacts;
