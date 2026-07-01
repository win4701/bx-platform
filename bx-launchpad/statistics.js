"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD STATISTICS
Version: 3.0.0
====================================================
*/

class LaunchpadStatistics {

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

            await LaunchpadAPI.statistics();

        return this.statistics;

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
            {};

        return true;

    }

    /*
    ==========================================
    TOTAL PROJECTS
    ==========================================
    */

    totalProjects() {

        return this.get(

            "projects"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL INVESTORS
    ==========================================
    */

    totalInvestors() {

        return this.get(

            "investors"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL INVESTMENTS
    ==========================================
    */

    totalInvestments() {

        return this.get(

            "investments"

        ) ||

        0;

    }

    /*
    ==========================================
    TOTAL RAISED
    ==========================================
    */

    totalRaised() {

        return this.get(

            "raised"

        ) ||

        0;

    }

    /*
    ==========================================
    ACTIVE LAUNCHES
    ==========================================
    */

    activeLaunches() {

        return this.get(

            "active"

        ) ||

        0;

    }

    /*
    ==========================================
    COMPLETED LAUNCHES
    ==========================================
    */

    completedLaunches() {

        return this.get(

            "completed"

        ) ||

        0;

    }

    /*
    ==========================================
    SUCCESS RATE
    ==========================================
    */

    successRate() {

        return this.get(

            "successRate"

        ) ||

        0;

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

window.LaunchpadStatistics = new LaunchpadStatistics();
