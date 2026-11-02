
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INVESTMENT
Version: 4.2.0
====================================================
*/

class LaunchpadInvestment {

    constructor() {

        this.investments = [];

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
                "Investment ID is required"
            );

        }

        return encodeURIComponent(
            String(id)
        );

    }

    validateData(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Investment data must be a valid object"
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

                "/investments"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid investments response: expected an array"
            );

        }

        this.investments = result;

        return this.investments;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const investmentId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/investments/${investmentId}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const investmentData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/investments",

            investmentData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const investmentId =
            this.validateId(id);

        const investmentData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/investments/${investmentId}`,

            investmentData

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        this.validateAPI();

        const investmentId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/investments/${investmentId}/cancel`

        );

    }

    /*
    ==========================================
    CLAIM
    ==========================================
    */

    async claim(id) {

        this.validateAPI();

        const investmentId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/investments/${investmentId}/claim`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history() {

        this.validateAPI();

        return LaunchpadAPI.request(

            "GET",

            "/investments/history"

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

            "/investments/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.investments)
            ? this.investments.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "investment",

            version: this.version,

            investments: this.count(),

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

const launchpadInvestment =
    new LaunchpadInvestment();

if (typeof window !== "undefined") {

    window.LaunchpadInvestment =
        launchpadInvestment;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadInvestment;

}
