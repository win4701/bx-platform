"use strict";

/*
====================================================
BXS NETWORK
DOCS
Version: 3.0.0
====================================================
*/

class BXDocs {

    constructor() {

        this.ready =
            false;

        this.documents =
            [];

        this.statistics =
            {};

        this.initialize();

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        this.bind();

        await this.refresh();

        this.ready =
            true;

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    bind() {

        document

            .getElementById(

                "refreshDocsBtn"

            )

            ?.addEventListener(

                "click",

                () =>

                    this.refresh()

            );

        document

            .getElementById(

                "searchDocs"

            )

            ?.addEventListener(

                "input",

                event =>

                    this.search(

                        event.target.value

                    )

            );

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        await Promise.all([

            this.loadDocuments(),

            this.loadCategories(),

            this.loadVersions(),

            this.loadStatistics(),

            this.loadAnalytics()

        ]);

    }

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    async loadDocuments() {

        return [];

    }

    /*
    ==========================================
    CATEGORIES
    ==========================================
    */

    async loadCategories() {

        return [];

    }

    /*
    ==========================================
    VERSIONS
    ==========================================
    */

    async loadVersions() {

        return [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async loadStatistics() {

        return {};

    }

    /*
    ==========================================
    ANALYTICS
    ==========================================
    */

    async loadAnalytics() {

        return {};

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(keyword = "") {

        return keyword;

    }

    /*
    ==========================================
    OPEN
    ==========================================
    */

    async open(id) {

        return id;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            ready:

                this.ready,

            documents:

                this.documents.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "docs",

            status:

                "online",

            ready:

                this.ready

        };

    }

}

window.Docs = new BXDocs();
