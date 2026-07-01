"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD VALIDATION
Version: 3.0.0
====================================================
*/

class LaunchpadValidation {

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
    ADDRESS
    ==========================================
    */

    address(value) {

        return /^bx[a-zA-Z0-9]{32,64}$/

            .test(

                value

            );

    }

    /*
    ==========================================
    SYMBOL
    ==========================================
    */

    symbol(value) {

        return /^[A-Z0-9]{2,12}$/

            .test(

                value

            );

    }

    /*
    ==========================================
    AMOUNT
    ==========================================
    */

    amount(value) {

        return this.number(

            value

        ) &&

        value >= 0;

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

window.LaunchpadValidation = new LaunchpadValidation();
