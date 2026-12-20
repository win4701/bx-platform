
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD PROJECT
Version: 4.2.0
====================================================
*/

class LaunchpadProject {

    constructor() {

        this.projects = [];

        this.version = "4.2.0";

    }

    /*
    ==========================================
    INTERNAL VALIDATION
    ==========================================
    */

    validateAPI() {

        if (
            typeof LaunchpadAPI === "undefined" ||
            !LaunchpadAPI ||
            typeof LaunchpadAPI.request !== "function"
        ) {

            throw new Error(
                "LaunchpadAPI is not available"
            );

        }

        return true;

    }

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            String(id).trim() === ""
        ) {

            throw new TypeError(
                "Project ID is required"
            );

        }

        return encodeURIComponent(
            String(id)
        );

    }

    validateData(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Project data must be a valid object"
            );

        }

        return data;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.validateAPI();

        const result =
            await LaunchpadAPI.projects();

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid projects response: expected an array"
            );

        }

        this.projects = result;

        return this.projects;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const projectId =
            this.validateId(id);

        return LaunchpadAPI.project(
            projectId
        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const projectData =
            this.validateData(data);

        return LaunchpadAPI.create(
            projectData
        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const projectId =
            this.validateId(id);

        const projectData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/projects/${projectId}`,

            projectData

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this.validateAPI();

        const projectId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/projects/${projectId}`

        );

    }

    /*
    ==========================================
    FEATURED
    ==========================================
    */

    async featured() {

        this.validateAPI();

        return LaunchpadAPI.request(

            "GET",

            "/projects/featured"

        );

    }

    /*
    ==========================================
    TRENDING
    ==========================================
    */

    async trending() {

        this.validateAPI();

        return LaunchpadAPI.request(

            "GET",

            "/projects/trending"

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(query) {

        this.validateAPI();

        if (
            typeof query !== "string" ||
            query.trim() === ""
        ) {

            throw new TypeError(
                "Search query must be a non-empty string"
            );

        }

        const encodedQuery =
            encodeURIComponent(query.trim());

        return LaunchpadAPI.request(

            "GET",

            `/projects/search?q=${encodedQuery}`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.projects)
            ? this.projects.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "project",

            version: this.version,

            projects: this.count(),

            apiAvailable:
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.request === "function"

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadProject =
    new LaunchpadProject();

if (typeof window !== "undefined") {

    window.LaunchpadProject =
        launchpadProject;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadProject;

}
