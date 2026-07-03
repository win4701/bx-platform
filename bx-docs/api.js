"use strict";

/*
====================================================
BXS NETWORK
DOCS API
Version: 3.0.0
====================================================
*/

class DocsAPI {

    constructor() {

        this.endpoint =
            "/api/docs";

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(

        method,

        path = "",

        body

    ) {

        const response =

            await fetch(

                this.endpoint + path,

                {

                    method,

                    headers: {

                        "Content-Type":

                            "application/json"

                    },

                    body:

                        body

                            ? JSON.stringify(

                                body

                            )

                            : undefined

                }

            );

        return response.json();

    }

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    documents() {

        return this.request(

            "GET",

            "/documents"

        );

    }

    /*
    ==========================================
    DOCUMENT
    ==========================================
    */

    document(id) {

        return this.request(

            "GET",

            `/documents/${id}`

        );

    }

    /*
    ==========================================
    CATEGORIES
    ==========================================
    */

    categories() {

        return this.request(

            "GET",

            "/categories"

        );

    }

    /*
    ==========================================
    PAGES
    ==========================================
    */

    pages() {

        return this.request(

            "GET",

            "/pages"

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        return this.request(

            "GET",

            `/search?q=${encodeURIComponent(

                keyword

            )}`

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return this.request(

            "GET",

            "/statistics"

        );

    }

    /*
    ==========================================
    ANALYTICS
    ==========================================
    */

    analytics() {

        return this.request(

            "GET",

            "/analytics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.request(

            "GET",

            "/health"

        );

    }

}

window.DocsAPI = new DocsAPI();
