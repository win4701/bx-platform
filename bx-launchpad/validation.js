
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD VALIDATION
Version: 4.2.0
====================================================
*/

class LaunchpadValidation {

    /*
    ==========================================
    REQUIRED
    ==========================================
    */

    required(value) {

        if (value === undefined || value === null) {
            return false;
        }

        if (typeof value === "string") {
            return value.trim().length > 0;
        }

        return true;
    }

    /*
    ==========================================
    STRING
    ==========================================
    */

    string(value) {

        return typeof value === "string";
    }

    /*
    ==========================================
    NUMBER
    ==========================================
    */

    number(value) {

        return (
            typeof value === "number" &&
            Number.isFinite(value)
        );
    }

    /*
    ==========================================
    BOOLEAN
    ==========================================
    */

    boolean(value) {

        return typeof value === "boolean";
    }

    /*
    ==========================================
    ARRAY
    ==========================================
    */

    array(value) {

        return Array.isArray(value);
    }

    /*
    ==========================================
    OBJECT
    ==========================================
    */

    object(value) {

        return (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        );
    }

    /*
    ==========================================
    WALLET ADDRESS
    Format prefix: bx
    ==========================================
    */

    address(value) {

        if (typeof value !== "string") {
            return false;
        }

        return /^bx[a-zA-Z0-9]+$/.test(value);
    }

    /*
    ==========================================
    SMART CONTRACT ADDRESS
    Format prefix: xb
    ==========================================
    */

    contractAddress(value) {

        if (typeof value !== "string") {
            return false;
        }

        return /^xb[a-zA-Z0-9]+$/.test(value);
    }

    /*
    ==========================================
    BX ADDRESS TYPE
    ==========================================
    */

    bxAddress(value) {

        return (
            this.address(value) ||
            this.contractAddress(value)
        );
    }

    /*
    ==========================================
    SYMBOL
    ==========================================
    */

    symbol(value) {

        return (
            typeof value === "string" &&
            /^[A-Z0-9]{2,12}$/.test(value)
        );
    }

    /*
    ==========================================
    AMOUNT
    ==========================================
    */

    amount(value) {

        return (
            this.number(value) &&
            value >= 0
        );
    }

    /*
    ==========================================
    POSITIVE AMOUNT
    ==========================================
    */

    positiveAmount(value) {

        return (
            this.number(value) &&
            value > 0
        );
    }

    /*
    ==========================================
    INTEGER
    ==========================================
    */

    integer(value) {

        return Number.isSafeInteger(value);
    }

    /*
    ==========================================
    URL
    ==========================================
    */

    url(value) {

        if (
            typeof value !== "string" ||
            value.trim() === ""
        ) {
            return false;
        }

        try {

            const parsed = new URL(value);

            return (
                parsed.protocol === "http:" ||
                parsed.protocol === "https:"
            );

        } catch {

            return false;
        }
    }

    /*
    ==========================================
    EMAIL
    ==========================================
    */

    email(value) {

        if (typeof value !== "string") {
            return false;
        }

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    }

    /*
    ==========================================
    ENUM
    ==========================================
    */

    oneOf(value, allowedValues) {

        return (
            Array.isArray(allowedValues) &&
            allowedValues.includes(value)
        );
    }

    /*
    ==========================================
    MINIMUM LENGTH
    ==========================================
    */

    minLength(value, minimum) {

        return (
            typeof value === "string" &&
            Number.isInteger(minimum) &&
            minimum >= 0 &&
            value.length >= minimum
        );
    }

    /*
    ==========================================
    MAXIMUM LENGTH
    ==========================================
    */

    maxLength(value, maximum) {

        return (
            typeof value === "string" &&
            Number.isInteger(maximum) &&
            maximum >= 0 &&
            value.length <= maximum
        );
    }

    /*
    ==========================================
    RANGE
    ==========================================
    */

    range(value, minimum, maximum) {

        return (
            this.number(value) &&
            this.number(minimum) &&
            this.number(maximum) &&
            minimum <= maximum &&
            value >= minimum &&
            value <= maximum
        );
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {
            module: "validation",
            version: "4.2.0",
            status: "ready"
        };
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadValidation = new LaunchpadValidation();

if (typeof window !== "undefined") {
    window.LaunchpadValidation = launchpadValidation;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadValidation;
}
