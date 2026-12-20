"use strict";

/*
====================================================
BXS NETWORK
DOCS RELEASE
Version: 3.0.0
====================================================
*/

class DocsRelease {

    constructor() {

        this.releases =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.releases =

            await DocsAPI.request(

                "GET",

                "/releases"

            );

        return this.releases;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.request(

            "GET",

            `/releases/${id}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return DocsAPI.request(

            "POST",

            "/releases",

            data

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        return DocsAPI.request(

            "PUT",

            `/releases/${id}`,

            data

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return DocsAPI.request(

            "DELETE",

            `/releases/${id}`

        );

    }

    /*
    ==========================================
    PUBLISH
    ==========================================
    */

    async publish(id) {

        return DocsAPI.request(

            "POST",

            `/releases/${id}/publish`

        );

    }

    /*
    ==========================================
    UNPUBLISH
    ==========================================
    */

    async unpublish(id) {

        return DocsAPI.request(

            "POST",

            `/releases/${id}/unpublish`

        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    latest() {

        return this.releases[0] ||

            null;

    }

    /*
    ==========================================
    ARCHIVE
    ==========================================
    */

    async archive(id) {

        return DocsAPI.request(

            "POST",

            `/releases/${id}/archive`

        );

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(id) {

        return DocsAPI.request(

            "POST",

            `/releases/${id}/restore`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.releases.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "release",

            releases:

                this.count()

        };

    }

}

window.DocsRelease = new DocsRelease();
