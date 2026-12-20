"use strict";

/*
====================================================
BXS NETWORK
DOCS CATEGORY
Version: 3.0.0
====================================================
*/

class DocsCategory {

    constructor() {

        this.categories =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.categories =

            await DocsAPI.categories();

        return this.categories;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.request(

            "GET",

            `/categories/${id}`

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

            "/categories",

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

            `/categories/${id}`,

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

            `/categories/${id}`

        );

    }

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    async documents(id) {

        return DocsAPI.request(

            "GET",

            `/categories/${id}/documents`

        );

    }

    /*
    ==========================================
    SORT
    ==========================================
    */

    async sort(data = {}) {

        return DocsAPI.request(

            "POST",

            "/categories/sort",

            data

        );

    }

    /*
    ==========================================
    TREE
    ==========================================
    */

    async tree() {

        return DocsAPI.request(

            "GET",

            "/categories/tree"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.categories.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "category",

            categories:

                this.count()

        };

    }

}

window.DocsCategory = new DocsCategory();
