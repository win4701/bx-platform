
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD VESTING
Version: 4.2.0
====================================================
*/

class LaunchpadVesting {

    constructor() {

        this.vestings = [];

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
                "Vesting ID is required"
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
                "Vesting data must be a valid object"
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

                "/vestings"

            );

        if (!Array.isArray(result)) {

            throw new TypeError(
                "Invalid vestings response: expected an array"
            );

        }

        this.vestings = result;

        return this.vestings;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/vestings/${vestingId}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        const vestingData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "POST",

            "/vestings",

            vestingData

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        const vestingData =
            this.validateData(data);

        return LaunchpadAPI.request(

            "PUT",

            `/vestings/${vestingId}`,

            vestingData

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "DELETE",

            `/vestings/${vestingId}`

        );

    }

    /*
    ==========================================
    RELEASE
    ==========================================
    */

    async release(id) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "POST",

            `/vestings/${vestingId}/release`

        );

    }

    /*
    ==========================================
    SCHEDULE
    ==========================================
    */

    async schedule(id) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/vestings/${vestingId}/schedule`

        );

    }

    /*
    ==========================================
    BENEFICIARIES
    ==========================================
    */

    async beneficiaries(id) {

        this.validateAPI();

        const vestingId =
            this.validateId(id);

        return LaunchpadAPI.request(

            "GET",

            `/vestings/${vestingId}/beneficiaries`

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

            "/vestings/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return Array.isArray(this.vestings)
            ? this.vestings.length
            : 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "vesting",

            version: this.version,

            vestings: this.count(),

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

const launchpadVesting =
    new LaunchpadVesting();

if (typeof window !== "undefined") {

    window.LaunchpadVesting =
        launchpadVesting;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadVesting;

}
