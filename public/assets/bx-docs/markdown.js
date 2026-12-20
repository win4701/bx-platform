"use strict";

/*
====================================================
BXS NETWORK
DOCS MARKDOWN
Version: 3.0.0
====================================================
*/

class DocsMarkdown {

    constructor() {

        this.source =
            "";

        this.html =
            "";

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(markdown = "") {

        this.source =
            markdown;

        return this.source;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get() {

        return this.source;

    }

    /*
    ==========================================
    PARSE
    ==========================================
    */

    async parse(markdown = this.source) {

        this.source =
            markdown;

        this.html =

            await DocsAPI.request(

                "POST",

                "/markdown/parse",

                {

                    markdown

                }

            );

        return this.html;

    }

    /*
    ==========================================
    HTML
    ==========================================
    */

    output() {

        return this.html;

    }

    /*
    ==========================================
    PREVIEW
    ==========================================
    */

    async preview(markdown = this.source) {

        return DocsAPI.request(

            "POST",

            "/markdown/preview",

            {

                markdown

            }

        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    async validate(markdown = this.source) {

        return DocsAPI.request(

            "POST",

            "/markdown/validate",

            {

                markdown

            }

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.source =
            "";

        this.html =
            "";

        return true;

    }

    /*
    ==========================================
    LENGTH
    ==========================================
    */

    length() {

        return this.source.length;

    }

    /*
    ==========================================
    EMPTY
    ==========================================
    */

    empty() {

        return this.length() ===

            0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "markdown",

            characters:

                this.length(),

            parsed:

                this.html !== ""

        };

    }

}

window.DocsMarkdown = new DocsMarkdown();
