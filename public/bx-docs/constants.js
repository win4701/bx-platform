"use strict";

/*
====================================================
BXS NETWORK
DOCS CONSTANTS
Version: 3.0.0
====================================================
*/

const DocsConstants = Object.freeze({

    VERSION:
        "3.0.0",

    MODULE:
        "docs",

    API:
        "/api/docs",

    STORAGE:
        "bx-docs",

    EXPORT: Object.freeze({

        PDF:
            "pdf",

        HTML:
            "html",

        MARKDOWN:
            "markdown",

        JSON:
            "json",

        ZIP:
            "zip"

    }),

    IMPORT: Object.freeze({

        FILE:
            "file",

        HTML:
            "html",

        MARKDOWN:
            "markdown",

        JSON:
            "json",

        ZIP:
            "zip"

    }),

    DOCUMENT: Object.freeze({

        DRAFT:
            "draft",

        REVIEW:
            "review",

        PUBLISHED:
            "published",

        ARCHIVED:
            "archived"

    }),

    PAGE: Object.freeze({

        PUBLIC:
            "public",

        PRIVATE:
            "private"

    }),

    VERSION_STATUS: Object.freeze({

        CURRENT:
            "current",

        OLD:
            "old",

        BETA:
            "beta"

    }),

    RELEASE: Object.freeze({

        STABLE:
            "stable",

        RC:
            "release-candidate",

        ALPHA:
            "alpha",

        BETA:
            "beta"

    }),

    ASSET: Object.freeze({

        IMAGE:
            "image",

        VIDEO:
            "video",

        AUDIO:
            "audio",

        DOCUMENT:
            "document",

        ARCHIVE:
            "archive"

    }),

    EVENTS: Object.freeze({

        READY:
            "ready",

        LOAD:
            "load",

        CREATE:
            "create",

        UPDATE:
            "update",

        DELETE:
            "delete",

        SEARCH:
            "search",

        EXPORT:
            "export",

        IMPORT:
            "import"

    })

});

window.DocsConstants = DocsConstants;
