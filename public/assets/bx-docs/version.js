"use strict";

/*
====================================================
BXS NETWORK
DOCS VERSION
Version: 3.0.0
====================================================
*/

class DocsVersion {

    constructor() {

        this.versions =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.versions =

            await DocsAPI.request(

                "GET",

                "/versions"

            );

        return this.versions;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.request(

            "GET",

            `/versions/${id}`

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

            "/versions",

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

            `/versions/${id}`,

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

            `/versions/${id}`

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

            `/versions/${id}/publish`

        );

    }

    /*
    ==========================================
    ARCHIVE
    ==========================================
    */

    async archive(id) {

        return DocsAPI.request(

            "POST",

            `/versions/${id}/archive`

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

            `/versions/${id}/restore`

        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    latest() {

        return this.versions[0] ||

            null;

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.versions.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "version",

            versions:

                this.count()

        };

    }

}

window.DocsVersion = new DocsVersion();
