"use strict";

/*
====================================================
BXS NETWORK
DOCS IMPORT
Version: 3.0.0
====================================================
*/

class DocsImport {

    constructor() {

        this.imports =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.imports =

            await DocsAPI.request(

                "GET",

                "/imports"

            );

        return this.imports;

    }

    /*
    ==========================================
    IMPORT FILE
    ==========================================
    */

    async file(data = {}) {

        return DocsAPI.request(

            "POST",

            "/import/file",

            data

        );

    }

    /*
    ==========================================
    IMPORT JSON
    ==========================================
    */

    async json(data = {}) {

        return DocsAPI.request(

            "POST",

            "/import/json",

            data

        );

    }

    /*
    ==========================================
    IMPORT HTML
    ==========================================
    */

    async html(data = {}) {

        return DocsAPI.request(

            "POST",

            "/import/html",

            data

        );

    }

    /*
    ==========================================
    IMPORT MARKDOWN
    ==========================================
    */

    async markdown(data = {}) {

        return DocsAPI.request(

            "POST",

            "/import/markdown",

            data

        );

    }

    /*
    ==========================================
    IMPORT ZIP
    ==========================================
    */

    async zip(data = {}) {

        return DocsAPI.request(

            "POST",

            "/import/zip",

            data

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(id) {

        return DocsAPI.request(

            "GET",

            `/import/${id}/status`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history() {

        return DocsAPI.request(

            "GET",

            "/import/history"

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        return DocsAPI.request(

            "POST",

            `/import/${id}/cancel`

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

            `/import/${id}`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.imports.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "import",

            imports:

                this.count()

        };

    }

}

window.DocsImport = new DocsImport();
