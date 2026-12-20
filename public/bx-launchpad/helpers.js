
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD HELPERS
Version: 4.2.0
====================================================
*/

class LaunchpadHelpers {

    /*
    ==========================================
    CLONE
    ==========================================
    */

    clone(value) {

        if (value === undefined) {
            return undefined;
        }

        try {
            return JSON.parse(
                JSON.stringify(value)
            );
        } catch (error) {
            throw new TypeError(
                `Launchpad clone failed: ${error.message}`
            );
        }
    }

    /*
    ==========================================
    MERGE
    ==========================================
    */

    merge(...objects) {

        const result = {};

        for (const object of objects) {

            if (
                object === null ||
                object === undefined
            ) {
                continue;
            }

            if (
                typeof object !== "object" ||
                Array.isArray(object)
            ) {
                throw new TypeError(
                    "Merge arguments must be objects."
                );
            }

            Object.assign(result, object);
        }

        return result;
    }

    /*
    ==========================================
    NUMBER NORMALIZATION
    ==========================================
    */

    normalizeNumber(value, fallback = 0) {

        const number = Number(value);

        return Number.isFinite(number)
            ? number
            : fallback;
    }

    /*
    ==========================================
    FORMAT BX
    ==========================================
    */

    bx(value = 0, locale) {

        const number = this.normalizeNumber(value);

        return `${number.toLocaleString(locale)} BX`;
    }

    /*
    ==========================================
    FORMAT USDC
    ==========================================
    */

    usdc(value = 0, locale) {

        const number = this.normalizeNumber(value);

        return `${number.toLocaleString(locale)} USDC`;
    }

    /*
    ==========================================
    PERCENT
    ==========================================
    */

    percent(value = 0, digits = 2) {

        const number = this.normalizeNumber(value);

        if (
            !Number.isInteger(digits) ||
            digits < 0 ||
            digits > 20
        ) {
            throw new RangeError(
                "Percent digits must be an integer between 0 and 20."
            );
        }

        return `${number.toFixed(digits)}%`;
    }

    /*
    ==========================================
    DATE
    ==========================================
    */

    date(value, locale) {

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleDateString(locale);
    }

    /*
    ==========================================
    DATETIME
    ==========================================
    */

    datetime(value, locale) {

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleString(locale);
    }

    /*
    ==========================================
    RANDOM ID
    ==========================================
    */

    id(length = 16) {

        if (
            !Number.isInteger(length) ||
            length < 1 ||
            length > 128
        ) {
            throw new RangeError(
                "ID length must be an integer between 1 and 128."
            );
        }

        let result = "";

        while (result.length < length) {

            result += Math.random()
                .toString(36)
                .slice(2);
        }

        return result.slice(0, length);
    }

    /*
    ==========================================
    DELAY
    ==========================================
    */

    delay(ms = 0) {

        if (
            !Number.isFinite(ms) ||
            ms < 0
        ) {
            return Promise.reject(
                new RangeError(
                    "Delay must be a non-negative finite number."
                )
            );
        }

        return new Promise(resolve => {
            setTimeout(resolve, ms);
        });
    }

    /*
    ==========================================
    ELEMENT
    ==========================================
    */

    element(id) {

        if (typeof document === "undefined") {
            return null;
        }

        if (
            typeof id !== "string" ||
            id.trim() === ""
        ) {
            return null;
        }

        return document.getElementById(id);
    }

    /*
    ==========================================
    QUERY
    ==========================================
    */

    query(selector) {

        if (typeof document === "undefined") {
            return null;
        }

        if (
            typeof selector !== "string" ||
            selector.trim() === ""
        ) {
            return null;
        }

        try {
            return document.querySelector(selector);
        } catch (error) {
            return null;
        }
    }

    /*
    ==========================================
    QUERY ALL
    ==========================================
    */

    queryAll(selector) {

        if (typeof document === "undefined") {
            return [];
        }

        if (
            typeof selector !== "string" ||
            selector.trim() === ""
        ) {
            return [];
        }

        try {
            return Array.from(
                document.querySelectorAll(selector)
            );
        } catch (error) {
            return [];
        }
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {
            module: "helpers",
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

const launchpadHelpers = new LaunchpadHelpers();

if (typeof window !== "undefined") {
    window.LaunchpadHelpers = launchpadHelpers;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadHelpers;
}
