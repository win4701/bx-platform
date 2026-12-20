"use strict";

/*
====================================================
BXS NETWORK
DOCS ASSET
Version: 3.0.0
====================================================
*/

class DocsAsset {

    constructor() {

        this.assets =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.assets =

            await DocsAPI.request(

                "GET",

                "/assets"

            );

        return this.assets;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return DocsAPI.request(

            "GET",

            `/assets/${id}`

        );

    }

    /*
    ==========================================
    UPLOAD
    ==========================================
    */

    async upload(data = {}) {

        return DocsAPI.request(

            "POST",

            "/assets",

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

            `/assets/${id}`,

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

            `/assets/${id}`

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

            `/assets/${id}/download`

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

            `/assets/${id}/move`,

            data

        );

    }

    /*
    ==========================================
    COPY
    ==========================================
    */

    async copy(id) {

        return DocsAPI.request(

            "POST",

            `/assets/${id}/copy`

        );

    }

    /*
    ==========================================
    URL
    ==========================================
    */

    async url(id) {

        return DocsAPI.request(

            "GET",

            `/assets/${id}/url`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.assets.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "asset",

            assets:

                this.count()

        };

    }

}

window.DocsAsset = new DocsAsset();
