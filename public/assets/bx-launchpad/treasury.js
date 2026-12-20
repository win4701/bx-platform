
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD TREASURY
Version: 4.2.0
====================================================
*/

class LaunchpadTreasury {

    constructor() {

        this.version = "4.2.0";

        this.treasury = Object.create(null);

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateAPI() {

        if (
            typeof LaunchpadAPI === "undefined" ||
            !LaunchpadAPI ||
            typeof LaunchpadAPI.request !== "function"
        ) {

            throw new Error(
                "LaunchpadAPI is not available"
            );

        }

        return true;

    }

    validateTreasury(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Invalid treasury response"
            );

        }

        return true;

    }

    validateData(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Treasury data must be an object"
            );

        }

        return true;

    }

    validateKey(key) {

        if (
            typeof key !== "string" ||
            !key.trim()
        ) {

            throw new TypeError(
                "Treasury key must be a non-empty string"
            );

        }

        if (
            [
                "__proto__",
                "prototype",
                "constructor"
            ].includes(key)
        ) {

            throw new Error(
                "Invalid treasury key"
            );

        }

        return key;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.validateAPI();

        const data = await LaunchpadAPI.request(
            "GET",
            "/treasury"
        );

        this.validateTreasury(data);

        this.treasury = Object.assign(
            Object.create(null),
            data
        );

        return this.treasury;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return Object.assign(
            Object.create(null),
            this.treasury
        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key, fallback = undefined) {

        this.validateKey(key);

        return Object.prototype.hasOwnProperty.call(
            this.treasury,
            key
        )
            ? this.treasury[key]
            : fallback;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.validateKey(key);

        Object.defineProperty(
            this.treasury,
            key,
            {
                value,
                enumerable: true,
                configurable: true,
                writable: true
            }
        );

        return value;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance() {

        const value = this.treasury.balance;

        return (
            typeof value === "number" &&
            Number.isFinite(value)
        )
            ? value
            : 0;

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {

        this.validateAPI();

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            "/treasury/deposit",
            data
        );

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(data = {}) {

        this.validateAPI();

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            "/treasury/withdraw",
            data
        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/treasury/transactions"
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/treasury/statistics"
        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.treasury = Object.create(null);

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let apiAvailable = false;

        try {

            apiAvailable = (
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.request === "function"
            );

        } catch (error) {

            apiAvailable = false;

        }

        return {

            module: "treasury",

            version: this.version,

            loaded: Object.keys(
                this.treasury
            ).length,

            apiAvailable

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadTreasury =
    new LaunchpadTreasury();

if (typeof window !== "undefined") {

    window.LaunchpadTreasury =
        launchpadTreasury;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = launchpadTreasury;

}
