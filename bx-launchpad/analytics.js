
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD ANALYTICS
Version: 4.2.0
====================================================
*/

class LaunchpadAnalytics {

    constructor() {

        this.version = "4.2.0";

        this.analytics = Object.create(null);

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

    validateAnalytics(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Invalid analytics response"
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
                "Analytics key must be a non-empty string"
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
                "Invalid analytics key"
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
            "/analytics"
        );

        this.validateAnalytics(data);

        this.analytics = Object.assign(
            Object.create(null),
            data
        );

        return this.analytics;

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
    OVERVIEW
    ==========================================
    */

    overview() {

        const value = this.analytics.overview;

        return (
            value &&
            typeof value === "object" &&
            !Array.isArray(value)
        )
            ? value
            : {};

    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    performance() {

        const value = this.analytics.performance;

        return (
            value &&
            typeof value === "object" &&
            !Array.isArray(value)
        )
            ? value
            : {};

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    projects() {

        const value = this.analytics.projects;

        return Array.isArray(value)
            ? value
            : [];

    }

    /*
    ==========================================
    INVESTORS
    ==========================================
    */

    investors() {

        const value = this.analytics.investors;

        return Array.isArray(value)
            ? value
            : [];

    }

    /*
    ==========================================
    INVESTMENTS
    ==========================================
    */

    investments() {

        const value = this.analytics.investments;

        return Array.isArray(value)
            ? value
            : [];

    }

    /*
    ==========================================
    VOLUME
    ==========================================
    */

    volume() {

        const value = this.analytics.volume;

        return (
            value &&
            typeof value === "object" &&
            !Array.isArray(value)
        )
            ? value
            : {};

    }

    /*
    ==========================================
    SUCCESS RATE
    ==========================================
    */

    successRate() {

        const value = this.analytics.successRate;

        return (
            typeof value === "number" &&
            Number.isFinite(value)
        )
            ? value
            : 0;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(key, fallback = undefined) {

        this.validateKey(key);

        return Object.prototype.hasOwnProperty.call(
            this.analytics,
            key
        )
            ? this.analytics[key]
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
            this.analytics,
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
    EXPORT
    ==========================================
    */

    async export() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/analytics/export"
        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.analytics = Object.create(null);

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

            module: "analytics",

            version: this.version,

            loaded: Object.keys(
                this.analytics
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

const launchpadAnalytics =
    new LaunchpadAnalytics();

if (typeof window !== "undefined") {

    window.LaunchpadAnalytics =
        launchpadAnalytics;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = launchpadAnalytics;

}
