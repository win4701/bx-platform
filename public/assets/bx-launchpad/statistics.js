
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD STATISTICS
Version: 4.2.0
====================================================
*/

class LaunchpadStatistics {

    constructor() {

        this.statistics = Object.create(null);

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
            typeof LaunchpadAPI.statistics !== "function"
        ) {

            throw new Error(
                "LaunchpadAPI.statistics is not available"
            );

        }

        return true;

    }

    validateKey(key) {

        if (
            typeof key !== "string" ||
            key.trim() === ""
        ) {

            throw new TypeError(
                "Statistics key must be a non-empty string"
            );

        }

        const forbiddenKeys = [
            "__proto__",
            "prototype",
            "constructor"
        ];

        if (forbiddenKeys.includes(key)) {

            throw new TypeError(
                "Invalid statistics key"
            );

        }

        return key;

    }

    validateStatistics(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Invalid statistics response: expected an object"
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
            await LaunchpadAPI.statistics();

        this.validateStatistics(result);

        this.statistics =
            Object.assign(
                Object.create(null),
                result
            );

        return this.statistics;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key) {

        this.validateKey(key);

        if (
            !Object.prototype.hasOwnProperty.call(
                this.statistics,
                key
            )
        ) {

            return undefined;

        }

        return this.statistics[key];

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.validateKey(key);

        Object.defineProperty(
            this.statistics,
            key,
            {
                value,
                writable: true,
                enumerable: true,
                configurable: true
            }
        );

        return value;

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
    RESET
    ==========================================
    */

    reset() {

        this.statistics =
            Object.create(null);

        return true;

    }

    /*
    ==========================================
    TOTAL PROJECTS
    ==========================================
    */

    totalProjects() {

        return this.get("projects") ?? 0;

    }

    /*
    ==========================================
    TOTAL INVESTORS
    ==========================================
    */

    totalInvestors() {

        return this.get("investors") ?? 0;

    }

    /*
    ==========================================
    TOTAL INVESTMENTS
    ==========================================
    */

    totalInvestments() {

        return this.get("investments") ?? 0;

    }

    /*
    ==========================================
    TOTAL RAISED
    ==========================================
    */

    totalRaised() {

        return this.get("raised") ?? 0;

    }

    /*
    ==========================================
    ACTIVE LAUNCHES
    ==========================================
    */

    activeLaunches() {

        return this.get("active") ?? 0;

    }

    /*
    ==========================================
    COMPLETED LAUNCHES
    ==========================================
    */

    completedLaunches() {

        return this.get("completed") ?? 0;

    }

    /*
    ==========================================
    SUCCESS RATE
    ==========================================
    */

    successRate() {

        return this.get("successRate") ?? 0;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "statistics",

            version: this.version,

            loaded: Object.keys(
                this.statistics
            ).length,

            apiAvailable:
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.statistics === "function"

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadStatistics =
    new LaunchpadStatistics();

if (typeof window !== "undefined") {

    window.LaunchpadStatistics =
        launchpadStatistics;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports =
        launchpadStatistics;

}
