"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE VALIDATION
Version: 3.0.0
====================================================
*/

class GovernanceValidation {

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
    PROPOSAL ID
    ==========================================
    */

    proposal(value) {

        return /^[a-zA-Z0-9_-]{4,64}$/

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
    PERCENTAGE
    ==========================================
    */

    percentage(value) {

        return this.number(

            value

        ) &&

        value >= 0 &&

        value <= 100;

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

window.GovernanceValidation = new GovernanceValidation();
