"use strict";

/*
====================================================
BXS NETWORK
DOCS SEARCH
Version: 3.0.0
====================================================
*/

class DocsSearch {

    constructor() {

        this.results =
            [];

        this.keyword =
            "";

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(keyword = "") {

        this.keyword =
            keyword;

        this.results =

            await DocsAPI.search(

                keyword

            );

        return this.results;

    }

    /*
    ==========================================
    RESULTS
    ==========================================
    */

    list() {

        return this.results;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(index) {

        return this.results[
            index
        ];

    }

    /*
    ==========================================
    FILTER
    ==========================================
    */

    filter(callback) {

        return this.results.filter(

            callback

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.keyword =
            "";

        this.results =
            [];

        return true;

    }

    /*
    ==========================================
    EMPTY
    ==========================================
    */

    empty() {

        return this.results.length ===

            0;

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.results.length;

    }

    /*
    ==========================================
    KEYWORD
    ==========================================
    */

    query() {

        return this.keyword;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "search",

            keyword:

                this.keyword,

            results:

                this.count()

        };

    }

}

window.DocsSearch = new DocsSearch();
