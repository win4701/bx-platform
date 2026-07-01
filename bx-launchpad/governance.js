"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD GOVERNANCE
Version: 3.0.0
====================================================
*/

class LaunchpadGovernance {

    constructor() {

        this.governance =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.governance =

            await LaunchpadAPI.request(

                "GET",

                "/governance"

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

        return this.governance;

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    async proposals() {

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

        return LaunchpadAPI.request(

            "GET",

            `/governance/proposals/${id}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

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

        return LaunchpadAPI.request(

            "POST",

            `/governance/proposals/${id}/vote`,

            data

        );

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasury() {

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

        this.governance =
            {};

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "governance",

            loaded:

                Object.keys(

                    this.governance

                ).length

        };

    }

}

window.LaunchpadGovernance = new LaunchpadGovernance();
