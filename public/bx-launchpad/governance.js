
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD GOVERNANCE
Version: 4.2.0
====================================================
*/

class LaunchpadGovernance {

    constructor() {

        this.version = "4.2.0";

        this.governance = Object.create(null);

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

    validateGovernance(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Invalid governance response"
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
                "Governance data must be an object"
            );

        }

        return true;

    }

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            !String(id).trim()
        ) {

            throw new TypeError(
                "Proposal ID is required"
            );

        }

        return encodeURIComponent(
            String(id)
        );

    }

    validateKey(key) {

        if (
            typeof key !== "string" ||
            !key.trim()
        ) {

            throw new TypeError(
                "Governance key must be a non-empty string"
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
                "Invalid governance key"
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
            "/governance"
        );

        this.validateGovernance(data);

        this.governance = Object.assign(
            Object.create(null),
            data
        );

        return this.governance;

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
            this.governance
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
            this.governance,
            key
        )
            ? this.governance[key]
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
            this.governance,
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
    PROPOSALS
    ==========================================
    */

    async proposals() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/governance/proposals"
        );

    }

    /*
    ==========================================
    PROPOSAL
    ==========================================
    */

    async proposal(id) {

        this.validateAPI();

        const proposalId = this.validateId(id);

        return LaunchpadAPI.request(
            "GET",
            `/governance/proposals/${proposalId}`
        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            "/governance/proposals",
            data
        );

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(id, data = {}) {

        this.validateAPI();

        const proposalId = this.validateId(id);

        this.validateData(data);

        return LaunchpadAPI.request(
            "POST",
            `/governance/proposals/${proposalId}/vote`,
            data
        );

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasury() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/governance/treasury"
        );

    }

    /*
    ==========================================
    MEMBERS
    ==========================================
    */

    async members() {

        this.validateAPI();

        return LaunchpadAPI.request(
            "GET",
            "/governance/members"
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
            "/governance/statistics"
        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.governance = Object.create(null);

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

            module: "governance",

            version: this.version,

            loaded: Object.keys(
                this.governance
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

const launchpadGovernance =
    new LaunchpadGovernance();

if (typeof window !== "undefined") {

    window.LaunchpadGovernance =
        launchpadGovernance;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = launchpadGovernance;

}
