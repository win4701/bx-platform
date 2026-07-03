"use strict";

/*
====================================================
BXS NETWORK
DOCS INDEX
Version: 3.0.0
====================================================
*/

require("./config");
require("./constants");

require("./helpers");
require("./validation");
require("./storage");
require("./state");
require("./events");
require("./router");

require("./api");

require("./document");
require("./category");
require("./page");
require("./search");
require("./editor");
require("./markdown");
require("./version");
require("./release");
require("./asset");
require("./export");
require("./import");

require("./statistics");
require("./analytics");
require("./notification");

require("./docs");

module.exports = {

    Config:
        window.DocsConfig,

    Constants:
        window.DocsConstants,

    API:
        window.DocsAPI,

    Docs:
        window.Docs,

    Document:
        window.DocsDocument,

    Category:
        window.DocsCategory,

    Page:
        window.DocsPage,

    Search:
        window.DocsSearch,

    Editor:
        window.DocsEditor,

    Markdown:
        window.DocsMarkdown,

    Version:
        window.DocsVersion,

    Release:
        window.DocsRelease,

    Asset:
        window.DocsAsset,

    Export:
        window.DocsExport,

    Import:
        window.DocsImport,

    Statistics:
        window.DocsStatistics,

    Analytics:
        window.DocsAnalytics,

    Notification:
        window.DocsNotification,

    Validation:
        window.DocsValidation,

    Helpers:
        window.DocsHelpers,

    Events:
        window.DocsEvents,

    Router:
        window.DocsRouter,

    Storage:
        window.DocsStorage,

    State:
        window.DocsState

};
