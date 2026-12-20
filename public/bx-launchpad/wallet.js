
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD WALLET
Version: 4.2.0
====================================================
*/

class LaunchpadWallet {

    constructor() {

        this.version = "4.2.0";

        this.wallet = Object.create(null);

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

    validateWallet(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Invalid wallet response"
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
                "Wallet data must be an object"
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
                "Wallet key must be a non-empty string"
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
                "Invalid wallet key"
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
            "/wallet"
        );

        this.validateWallet(data);

        this.wallet = Object.assign(
            Object.create(null),
            data
        );

        return this.wallet;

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
            this.wallet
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
            this.wallet,
            key
        )
            ? this.wallet[key]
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
            this.wallet,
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
    ADDRESS
    ==========================================
    */

    address() {

        const value = this.wallet.address;

        return typeof value === "string"
            ? value
            : "";

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance() {

        const value = this.wallet.balance;

        return (
            typeof value === "number" &&
            Number.isFinite(value)
        )
            ? value
            : 0;

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "POST",
            "/wallet/connect"
        );

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        this.validateAPI();

        const result = await LaunchpadAPI.request(
            "POST",
            "/wallet/disconnect"
        );

        this.reset();

        return result;

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    async sign(data = {}) {

        this.validateAPI();

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            "/wallet/sign",
            data
        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        this.validateAPI();

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            "/wallet/verify",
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
            "/wallet/transactions"
        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.wallet = Object.create(null);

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

            module: "wallet",

            version: this.version,

            connected: Boolean(
                this.wallet.address
            ),

            apiAvailable

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadWallet =
    new LaunchpadWallet();

if (typeof window !== "undefined") {

    window.LaunchpadWallet =
        launchpadWallet;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = launchpadWallet;

}
