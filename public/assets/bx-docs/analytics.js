"use strict";

/*
====================================================
BXS NETWORK
DOCS ANALYTICS
Version: 3.0.0
====================================================
*/

class DocsAnalytics {

    constructor() {

        this.analytics =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.analytics =

            await DocsAPI.analytics();

        return this.analytics;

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
    OVERVIEW
    ==========================================
    */

    overview() {

        return this.analytics

            .overview ||

            {};

    }

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    documents() {

        return this.analytics

            .documents ||

            [];

    }

    /*
    ==========================================
    PAGES
    ==========================================
    */

    pages() {

        return this.analytics

            .pages ||

            [];

    }

    /*
    ==========================================
    CATEGORIES
    ==========================================
    */

    categories() {

        return this.analytics

            .categories ||

            [];

    }

    /*
    ==========================================
    SEARCHES
    ==========================================
    */

    searches() {

        return this.analytics

            .searches ||

            [];

    }

    /*
    ==========================================
    VIEWS
    ==========================================
    */

    views() {

        return this.analytics

            .views ||

            {};

    }

    /*
    ==========================================
    DOWNLOADS
    ==========================================
    */

    downloads() {

        return this.analytics

            .downloads ||

            {};

    }

    /*
    ==========================================
    USERS
    ==========================================
    */

    users() {

        return this.analytics

            .users ||

            [];

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return DocsAPI.request(

            "GET",

            "/analytics/export"

        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.analytics =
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

                "analytics",

            loaded:

                Object.keys(

                    this.analytics

                ).length

        };

    }

}

window.DocsAnalytics = new DocsAnalytics();
