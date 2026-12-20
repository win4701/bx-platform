"use strict";

/*
====================================================
BXS NETWORK
DOCS CONFIG
Version: 3.0.0
====================================================
*/

const DocsConfig = Object.freeze({

    /*
    ==========================================
    APPLICATION
    ==========================================
    */

    name:
        "BX Docs",

    version:
        "3.0.0",

    module:
        "docs",

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        endpoint:
            "/api/docs",

        timeout:
            30000

    },

    /*
    ==========================================
    DOCUMENTS
    ==========================================
    */

    documents: {

        autoSave:
            true,

        autoPublish:
            false,

        defaultCategory:
            "general"

    },

    /*
    ==========================================
    EDITOR
    ==========================================
    */

    editor: {

        markdown:
            true,

        preview:
            true,

        spellCheck:
            true

    },

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search: {

        live:
            true,

        minimumCharacters:
            2

    },

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    storage: {

        namespace:
            "bx-docs"

    },

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    refresh: {

        interval:
            30000

    },

    /*
    ==========================================
    PAGINATION
    ==========================================
    */

    pagination: {

        size:
            20

    },

    /*
    ==========================================
    FEATURES
    ==========================================
    */

    features: {

        documents:
            true,

        categories:
            true,

        pages:
            true,

        markdown:
            true,

        versions:
            true,

        releases:
            true,

        assets:
            true,

        import:
            true,

        export:
            true,

        analytics:
            true,

        statistics:
            true,

        notifications:
            true

    }

});

window.DocsConfig = DocsConfig;
