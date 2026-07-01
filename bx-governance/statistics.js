"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE STATISTICS
Version: 3.0.0
====================================================
*/

class GovernanceStatistics {

    constructor() {

        this.statistics =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.statistics =

            await GovernanceAPI.statistics();

        return this.statistics;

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
    GET
    ==========================================
    */

    get(key) {

        return this.statistics[
            key
        ];

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(key, value) {

        this.statistics[
            key
        ] = value;

        return value;

    }

    /*
    ==========================================
    TOTAL PROPOSALS
    ==========================================
    */

    totalProposals() {

        return this.get(

            "proposals"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL MEMBERS
    ==========================================
    */

    totalMembers() {

        return this.get(

            "members"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL DELEGATES
    ==========================================
    */

    totalDelegates() {

        return this.get(

            "delegates"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL VOTES
    ==========================================
    */

    totalVotes() {

        return this.get(

            "votes"

        ) ||

        0;

    }

    /*
    ==========================================
    EXECUTED
    ==========================================
    */

    executed() {

        return this.get(

            "executed"

        ) ||

        0;

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    treasury() {

        return this.get(

            "treasury"

        ) ||

        0;

    }

    /*
    ==========================================
    PARTICIPATION
    ==========================================
    */

    participation() {

        return this.get(

            "participation"

        ) ||

        0;

    }

    /*
    ==========================================
    QUORUM
    ==========================================
    */

    quorum() {

        return this.get(

            "quorum"

        ) ||

        0;

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.statistics =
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

                "statistics",

            loaded:

                Object.keys(

                    this.statistics

                ).length

        };

    }

}

window.GovernanceStatistics = new GovernanceStatistics();
