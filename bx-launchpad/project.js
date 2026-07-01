"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD PROJECT
Version: 3.0.0
====================================================
*/

class LaunchpadProject {

    constructor() {

        this.projects =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.projects =

            await LaunchpadAPI.projects();

        return this.projects;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.project(

            id

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return LaunchpadAPI.create(

            data

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        return LaunchpadAPI.request(

            "PUT",

            `/projects/${id}`,

            data

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return LaunchpadAPI.request(

            "DELETE",

            `/projects/${id}`

        );

    }

    /*
    ==========================================
    FEATURED
    ==========================================
    */

    async featured() {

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

        return LaunchpadAPI.request(

            "GET",

            `/projects/search?q=${encodeURIComponent(query)}`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.projects.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "project",

            projects:

                this.count()

        };

    }

}

window.LaunchpadProject = new LaunchpadProject();
