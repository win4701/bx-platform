"use strict";

/*
====================================================
BXS NETWORK
DOCS PAGE
Version: 3.0.0
====================================================
*/

class DocsPage {

    constructor() {

        this.pages =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.pages =

            await DocsAPI.pages();

        return this.pages;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.request(

            "GET",

            `/pages/${id}`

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

            "/pages",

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

            `/pages/${id}`,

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

            `/pages/${id}`

        );

    }

    /*
    ==========================================
    MOVE
    ==========================================
    */

    async move(id, data = {}) {

        return DocsAPI.request(

            "POST",

            `/pages/${id}/move`,

            data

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

            `/pages/${id}/duplicate`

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

            `/pages/${id}/publish`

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

            `/pages/${id}/unpublish`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.pages.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "page",

            pages:

                this.count()

        };

    }

}

window.DocsPage = new DocsPage();
