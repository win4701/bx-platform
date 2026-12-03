"use strict";

/*
====================================================
BXS NETWORK
STUDIO WORKSPACE ENGINE
Version: 4.2.0
====================================================
*/

const fs = require("fs");
const path = require("path");

class Workspace {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.current =
            null;

        this.recent =
            [];

        this.metrics = {

            opened: 0,

            created: 0,

            saved: 0,

            closed: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(directory) {

        if (

            !fs.existsSync(directory)

        ) {

            fs.mkdirSync(

                directory,

                {

                    recursive: true

                }

            );

        }

        this.current = {

            path: directory,

            name:

                path.basename(
                    directory
                ),

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.addRecent(directory);

        this.metrics.created++;

        await this.persist();

        return this.current;

    }

    /*
    ==========================================
    OPEN
    ==========================================
    */

    async open(directory) {

        if (

            !fs.existsSync(directory)

        ) {

            throw new Error(
                "WORKSPACE_NOT_FOUND"
            );

        }

        this.current = {

            path: directory,

            name:

                path.basename(
                    directory
                ),

            openedAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.addRecent(directory);

        this.metrics.opened++;

        await this.persist();

        return this.current;

    }

    /*
    ==========================================
    SAVE
    ==========================================
    */

    async save() {

        if (!this.current) {

            return false;

        }

        this.current.updatedAt =
            Date.now();

        this.metrics.saved++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    CLOSE
    ==========================================
    */

    async close() {

        this.current = null;

        this.metrics.closed++;

        return true;

    }

    /*
    ==========================================
    CURRENT
    ==========================================
    */

    currentWorkspace() {

        return this.current;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(directory) {

        return fs.existsSync(
            directory
        );

    }

    /*
    ==========================================
    FILES
    ==========================================
    */

    files(directory = null) {

        const workspace =

            directory ||

            this.current?.path;

        if (!workspace) {

            return [];

        }

        return fs.readdirSync(
            workspace
        );

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    projects() {

        return this.files()

            .filter(

                item =>

                    fs.statSync(

                        path.join(

                            this.current.path,

                            item

                        )

                    ).isDirectory()

            );

    }

    /*
    ==========================================
    RECENT
    ==========================================
    */

    addRecent(directory) {

        this.recent =

            this.recent.filter(

                item =>

                    item !== directory

            );

        this.recent.unshift(
            directory
        );

        this.recent =

            this.recent.slice(
                0,
                20
            );

    }

    recentWorkspaces() {

        return this.recent;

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

            "studio.workspace",

            {

                current:
                    this.current,

                recent:
                    this.recent

            }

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

            "studio.workspace",

            this.current

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            current:

                this.current
                    ?.name ||

                null,

            recent:

                this.recent.length,

            opened:
                this.metrics.opened,

            created:
                this.metrics.created,

            saved:
                this.metrics.saved,

            closed:
                this.metrics.closed

        };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            loaded:

                this.current !==
                null,

            workspace:

                this.current
                    ?.name ||

                null,

            path:

                this.current
                    ?.path ||

                null,

            timestamp:
                Date.now()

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

            workspace:

                this.current
                    ?.name ||

                null,

            recent:

                this.recent.length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = Workspace;
