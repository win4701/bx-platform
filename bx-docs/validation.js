"use strict";

/*
====================================================
BXS NETWORK
DOCS VALIDATION
Version: 3.0.0
====================================================
*/

class DocsValidation {

    /*
    ==========================================
    REQUIRED
    ==========================================
    */

    required(value) {

        return (

            value !==

            undefined &&

            value !==

            null &&

            value !== ""

        );

    }

    /*
    ==========================================
    STRING
    ==========================================
    */

    string(value) {

        return typeof value ===

            "string";

    }

    /*
    ==========================================
    NUMBER
    ==========================================
    */

    number(value) {

        return typeof value ===

            "number" &&

            !Number.isNaN(

                value

            );

    }

    /*
    ==========================================
    BOOLEAN
    ==========================================
    */

    boolean(value) {

        return typeof value ===

            "boolean";

    }

    /*
    ==========================================
    ARRAY
    ==========================================
    */

    array(value) {

        return Array.isArray(

            value

        );

    }

    /*
    ==========================================
    OBJECT
    ==========================================
    */

    object(value) {

        return (

            value &&

            typeof value ===

            "object" &&

            !Array.isArray(

                value

            )

        );

    }

    /*
    ==========================================
    DOCUMENT ID
    ==========================================
    */

    document(value) {

        return /^[a-zA-Z0-9_-]{4,64}$/

            .test(

                value

            );

    }

    /*
    ==========================================
    TITLE
    ==========================================
    */

    title(value) {

        return this.string(

            value

        ) &&

        value.trim()

            .length >= 3;

    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    version(value) {

        return /^\d+\.\d+\.\d+$/

            .test(

                value

            );

    }

    /*
    ==========================================
    URL
    ==========================================
    */

    url(value) {

        try {

            new URL(

                value

            );

            return true;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    EMAIL
    ==========================================
    */

    email(value) {

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/

            .test(

                value

            );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "validation",

            status:

                "ready"

        };

    }

}

window.DocsValidation = new DocsValidation();
