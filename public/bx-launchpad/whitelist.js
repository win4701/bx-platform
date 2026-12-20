
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD WHITELIST
Version: 4.2.0
====================================================
*/

class LaunchpadWhitelist {

    constructor() {

        this.whitelist = [];

        this.version = "4.2.0";

    }

    /*
    ==========================================
    INTERNAL VALIDATION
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

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            String(id).trim() === ""
        ) {

            throw new TypeError(
                "Whitelist ID is required"
            );

        }

        return encodeURIComponent(
            String(id)
        );

    }

    validateAddress(address) {

        if (
            typeof address !== "string" ||
            address.trim() === ""
        ) {

            throw new TypeError(
                "Wallet address is required"
            );

        }

        return encodeURIComponent(
            address.trim()
        );

    }

    validateData(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Whitelist data must be a valid object"
            );

        }

        return data;

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.validateAPI();

        const result =
            await LaunchpadAPI.request(

                "GET",

                "/whitelist"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid whitelist response: expected an array"
            );

        }

        this.whitelist = result;

        return this.whitelist;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const whitelistId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/whitelist/${whitelistId}`

        );

    }

    /*
    ==========================================
    ADD
    ==========================================
    */

    async add(data = {}) {

        this.validateAPI();

        const whitelistData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/whitelist",

            whitelistData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const whitelistId =
            this.validateId(id);

        const whitelistData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/whitelist/${whitelistId}`,

            whitelistData

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        this.validateAPI();

        const whitelistId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/whitelist/${whitelistId}`

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(address) {

        this.validateAPI();

        const walletAddress =
            this.validateAddress(address);

        return LaunchpadAPI.request(

            "GET",

            `/whitelist/verify/${walletAddress}`

        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(data = {}) {

        this.validateAPI();

        const importData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/whitelist/import",

            importData

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        this.validateAPI();

        return LaunchpadAPI.request(

            "GET",

            "/whitelist/export"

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

            "/whitelist/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.whitelist)
            ? this.whitelist.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "whitelist",

            version: this.version,

            entries: this.count(),

            apiAvailable:
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.request === "function"

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadWhitelist =
    new LaunchpadWhitelist();

if (typeof window !== "undefined") {

    window.LaunchpadWhitelist =
        launchpadWhitelist;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadWhitelist;

}
