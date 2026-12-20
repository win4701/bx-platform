"use strict";

/*
====================================================
BXS NETWORK
DOCS EXPORT
Version: 3.0.0
====================================================
*/

class DocsExport {

    constructor() {

        this.exports =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.exports =

            await DocsAPI.request(

                "GET",

                "/exports"

            );

        return this.exports;

    }

    /*
    ==========================================
    EXPORT PDF
    ==========================================
    */

    async pdf(id) {

        return DocsAPI.request(

            "POST",

            `/export/pdf/${id}`

        );

    }

    /*
    ==========================================
    EXPORT HTML
    ==========================================
    */

    async html(id) {

        return DocsAPI.request(

            "POST",

            `/export/html/${id}`

        );

    }

    /*
    ==========================================
    EXPORT MARKDOWN
    ==========================================
    */

    async markdown(id) {

        return DocsAPI.request(

            "POST",

            `/export/markdown/${id}`

        );

    }

    /*
    ==========================================
    EXPORT JSON
    ==========================================
    */

    async json(id) {

        return DocsAPI.request(

            "POST",

            `/export/json/${id}`

        );

    }

    /*
    ==========================================
    EXPORT ZIP
    ==========================================
    */

    async zip(id) {

        return DocsAPI.request(

            "POST",

            `/export/zip/${id}`

        );

    }

    /*
    ==========================================
    DOWNLOAD
    ==========================================
    */

    async download(id) {

        return DocsAPI.request(

            "GET",

            `/export/download/${id}`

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

            "/export/history"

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

            `/export/${id}`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.exports.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "export",

            exports:

                this.count()

        };

    }

}

window.DocsExport = new DocsExport();
