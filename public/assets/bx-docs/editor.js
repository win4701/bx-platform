"use strict";

/*
====================================================
BXS NETWORK
DOCS EDITOR
Version: 3.0.0
====================================================
*/

class DocsEditor {

    constructor() {

        this.document =
            null;

        this.content =
            "";

        this.changed =
            false;

    }

    /*
    ==========================================
    OPEN
    ==========================================
    */

    async open(id) {

        this.document =

            await DocsAPI.document(

                id

            );

        this.content =

            this.document.content ||

            "";

        this.changed =
            false;

        return this.document;

    }

    /*
    ==========================================
    CONTENT
    ==========================================
    */

    get() {

        return this.content;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(content = "") {

        this.content =
            content;

        this.changed =
            true;

        return this.content;

    }

    /*
    ==========================================
    APPEND
    ==========================================
    */

    append(content = "") {

        this.content +=

            content;

        this.changed =
            true;

        return this.content;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.content =
            "";

        this.changed =
            true;

        return true;

    }

    /*
    ==========================================
    SAVE
    ==========================================
    */

    async save() {

        if (

            !this.document

        ) {

            return null;

        }

        const response =

            await DocsAPI.request(

                "PUT",

                `/documents/${this.document.id}`,

                {

                    content:

                        this.content

                }

            );

        this.changed =
            false;

        return response;

    }

    /*
    ==========================================
    PREVIEW
    ==========================================
    */

    async preview() {

        return DocsAPI.request(

            "POST",

            "/editor/preview",

            {

                content:

                    this.content

            }

        );

    }

    /*
    ==========================================
    CHANGED
    ==========================================
    */

    isChanged() {

        return this.changed;

    }

    /*
    ==========================================
    CLOSE
    ==========================================
    */

    close() {

        this.document =
            null;

        this.content =
            "";

        this.changed =
            false;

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

                "editor",

            opened:

                this.document !==

                null,

            changed:

                this.changed

        };

    }

}

window.DocsEditor = new DocsEditor();
