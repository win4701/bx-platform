
"use strict";

/*
====================================================
BXS NETWORK
NODE VALIDATION
Version: 4.2.0
====================================================
*/

class NodeValidation {

    /*
    ==========================================
    REQUIRED
    ==========================================
    */

    required(value) {

        return (
            value !== undefined &&
            value !== null &&
            value !== ""
        );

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
    ADDRESS
    ==========================================
    */

    address(value) {

        if (typeof value !== "string") {
            return false;
        }

        return /^bx[a-zA-Z0-9]{32,64}$/.test(value);

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(value) {

        if (typeof value !== "string") {
            return false;
        }

        return /^[a-fA-F0-9]{64}$/.test(value);

    }

    /*
    ==========================================
    PORT
    ==========================================
    */

    port(value) {

        return (
            this.number(value) &&
            Number.isInteger(value) &&
            value >= 1 &&
            value <= 65535
        );

    }

    /*
    ==========================================
    URL
    ==========================================
    */

    url(value) {

        if (typeof value !== "string" || value.trim() === "") {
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
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "validation",

            status: "ready",

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeValidation = new NodeValidation();
