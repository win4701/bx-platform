"use strict";

/*
====================================================
BXS NETWORK
STUDIO PROJECTS ENGINE
Version: 4.2.0
====================================================
*/

const fs = require("fs");
const path = require("path");

class Projects {

    constructor(options = {}) {

        this.workspace =
            options.workspace;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.templates =
            options.templates;

        this.config =
            options.config || {};

        this.projects =
            new Map();

        this.metrics = {

            created: 0,

            opened: 0,

            removed: 0,

            builds: 0,

            cloned: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(

        name,

        template = "default"

    ) {

        const root =

            this.workspace
                ?.currentWorkspace()
                ?.path;

        if (!root) {

            throw new Error(
                "WORKSPACE_NOT_OPEN"
            );

        }

        const directory =

            path.join(
                root,
                name
            );

        if (

            fs.existsSync(directory)

        ) {

            throw new Error(
                "PROJECT_EXISTS"
            );

        }

        fs.mkdirSync(

            directory,

            {

                recursive: true

            }

        );

        const project = {

            name,

            template,

            path: directory,

            version: "1.0.0",

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.projects.set(

            name,

            project

        );

        this.metrics.created++;

        await this.persist();

        return project;

    }

    /*
    ==========================================
    OPEN
    ==========================================
    */

    open(name) {

        const project =

            this.projects.get(name);

        if (!project) {

            return null;

        }

        this.metrics.opened++;

        return project;

    }

    /*
    ==========================================
    BUILD
    ==========================================
    */

    async build(name) {

        const project =
            this.open(name);

        if (!project) {

            throw new Error(
                "PROJECT_NOT_FOUND"
            );

        }

        project.lastBuild =
            Date.now();

        this.metrics.builds++;

        return {

            success: true,

            project: name,

            buildTime:
                Date.now()

        };

    }

    /*
    ==========================================
    CLONE
    ==========================================
    */

    async clone(

        source,

        target

    ) {

        const project =
            this.open(source);

        if (!project) {

            throw new Error(
                "PROJECT_NOT_FOUND"
            );

        }

        const cloned = {

            ...project,

            name: target,

            path:

                project.path.replace(

                    source,

                    target

                ),

            createdAt:
                Date.now()

        };

        fs.cpSync(

            project.path,

            cloned.path,

            {

                recursive: true

            }

        );

        this.projects.set(

            target,

            cloned

        );

        this.metrics.cloned++;

        return cloned;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        const project =
            this.open(name);

        if (!project) {

            return false;

        }

        if (

            fs.existsSync(
                project.path
            )

        ) {

            fs.rmSync(

                project.path,

                {

                    recursive: true,

                    force: true

                }

            );

        }

        this.projects.delete(
            name
        );

        this.metrics.removed++;

        return true;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(name) {

        return this.projects.has(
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

            this.projects.values()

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

                project =>

                    project.name

                        .toLowerCase()

                        .includes(
                            keyword
                        )

            );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(project) {

        this.projects.set(

            project.name,

            project

        );

        await this.persist();

        return true;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export(name) {

        return this.open(name);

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

            "studio.projects",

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

            "studio.projects",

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
                this.projects.size,

            created:
                this.metrics.created,

            opened:
                this.metrics.opened,

            builds:
                this.metrics.builds,

            cloned:
                this.metrics.cloned,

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

            projects:
                this.projects.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports =  Projects;
