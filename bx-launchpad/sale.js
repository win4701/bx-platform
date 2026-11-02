
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD SALE
Version: 4.2.0
====================================================
*/

class LaunchpadSale {

    constructor() {

        this.sales = [];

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
                "Sale ID is required"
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
                "Sale data must be a valid object"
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

                "/sales"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid sales response: expected an array"
            );

        }

        this.sales = result;

        return this.sales;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const saleId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/sales/${saleId}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const saleData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/sales",

            saleData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const saleId =
            this.validateId(id);

        const saleData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/sales/${saleId}`,

            saleData

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this.validateAPI();

        const saleId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/sales/${saleId}`

        );

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start(id) {

        this.validateAPI();

        const saleId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/sales/${saleId}/start`

        );

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop(id) {

        this.validateAPI();

        const saleId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/sales/${saleId}/stop`

        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    async active() {

        this.validateAPI();

        return LaunchpadAPI.request(

            "GET",

            "/sales/active"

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

            "/sales/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.sales)
            ? this.sales.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "sale",

            version: this.version,

            sales: this.count(),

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

const launchpadSale =
    new LaunchpadSale();

if (typeof window !== "undefined") {

    window.LaunchpadSale =
        launchpadSale;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadSale;

}
