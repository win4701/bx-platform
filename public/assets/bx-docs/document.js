"use strict";

/*
====================================================
BXS NETWORK
DOCS DOCUMENT
Version: 3.0.0
====================================================
*/

class DocsDocument {

    constructor() {

        this.documents =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.documents =

            await DocsAPI.documents();

        return this.documents;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.document(

            id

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

            "/documents",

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

            `/documents/${id}`,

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

            `/documents/${id}`

        );

    }

    /*
    ==========================================
    DUPLICATE
    ==========================================
    */

    async duplicate(id) {

        return DocsAPI.request(

            "POST",

            `/documents/${id}/duplicate`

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

            `/documents/${id}/publish`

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

            `/documents/${id}/unpublish`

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

            `/documents/${id}/archive`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.documents.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "document",

            documents:

                this.count()

        };

    }

}

window.DocsDocument = new DocsDocument();
