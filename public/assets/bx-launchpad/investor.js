
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INVESTOR
Version: 4.2.0
====================================================
*/

class LaunchpadInvestor {

    constructor() {

        this.investors = [];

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
                "Investor ID is required"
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
                "Investor data must be a valid object"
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

                "/investors"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid investors response: expected an array"
            );

        }

        this.investors = result;

        return this.investors;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/investors/${investorId}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const investorData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/investors",

            investorData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        const investorData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/investors/${investorId}`,

            investorData

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/investors/${investorId}`

        );

    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    async portfolio(id) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/investors/${investorId}/portfolio`

        );

    }

    /*
    ==========================================
    INVESTMENTS
    ==========================================
    */

    async investments(id) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/investors/${investorId}/investments`

        );

    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    async activity(id) {

        this.validateAPI();

        const investorId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/investors/${investorId}/activity`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.investors)
            ? this.investors.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "investor",

            version: this.version,

            investors: this.count(),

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

const launchpadInvestor =
    new LaunchpadInvestor();

if (typeof window !== "undefined") {

    window.LaunchpadInvestor =
        launchpadInvestor;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadInvestor;

}
