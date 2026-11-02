
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD ALLOCATION
Version: 4.2.0
====================================================
*/

class LaunchpadAllocation {

    constructor() {

        this.allocations = [];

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
                "Allocation ID is required"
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
                "Allocation data must be a valid object"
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

                "/allocations"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid allocations response: expected an array"
            );

        }

        this.allocations = result;

        return this.allocations;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const allocationId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/allocations/${allocationId}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const allocationData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/allocations",

            allocationData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const allocationId =
            this.validateId(id);

        const allocationData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/allocations/${allocationId}`,

            allocationData

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this.validateAPI();

        const allocationId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/allocations/${allocationId}`

        );

    }

    /*
    ==========================================
    DISTRIBUTE
    ==========================================
    */

    async distribute(id) {

        this.validateAPI();

        const allocationId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/allocations/${allocationId}/distribute`

        );

    }

    /*
    ==========================================
    BENEFICIARIES
    ==========================================
    */

    async beneficiaries(id) {

        this.validateAPI();

        const allocationId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/allocations/${allocationId}/beneficiaries`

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

            "/allocations/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.allocations)
            ? this.allocations.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "allocation",

            version: this.version,

            allocations: this.count(),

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

const launchpadAllocation =
    new LaunchpadAllocation();

if (typeof window !== "undefined") {

    window.LaunchpadAllocation =
        launchpadAllocation;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadAllocation;

}
