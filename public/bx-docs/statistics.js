"use strict";

/*
====================================================
BXS NETWORK
DOCS STATISTICS
Version: 3.0.0
====================================================
*/

class DocsStatistics {

    constructor() {

        this.statistics =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.statistics =

            await DocsAPI.statistics();

        return this.statistics;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key) {

        return this.statistics[
            key
        ];

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.statistics[
            key
        ] = value;

        return value;

    }

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    documents() {

        return this.get(

            "documents"

        ) ||

        0;

    }

    /*
    ==========================================
    PAGES
    ==========================================
    */

    pages() {

        return this.get(

            "pages"

        ) ||

        0;

    }

    /*
    ==========================================
    CATEGORIES
    ==========================================
    */

    categories() {

        return this.get(

            "categories"

        ) ||

        0;

    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    assets() {

        return this.get(

            "assets"

        ) ||

        0;

    }

    /*
    ==========================================
    VERSIONS
    ==========================================
    */

    versions() {

        return this.get(

            "versions"

        ) ||

        0;

    }

    /*
    ==========================================
    RELEASES
    ==========================================
    */

    releases() {

        return this.get(

            "releases"

        ) ||

        0;

    }

    /*
    ==========================================
    VIEWS
    ==========================================
    */

    views() {

        return this.get(

            "views"

        ) ||

        0;

    }

    /*
    ==========================================
    DOWNLOADS
    ==========================================
    */

    downloads() {

        return this.get(

            "downloads"

        ) ||

        0;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.statistics =
            {};

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "statistics",

            loaded:

                Object.keys(

                    this.statistics

                ).length

        };

    }

}

window.DocsStatistics = new DocsStatistics();
