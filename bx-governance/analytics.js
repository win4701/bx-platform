"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE ANALYTICS
Version: 3.0.0
====================================================
*/

class GovernanceAnalytics {

    constructor() {

        this.analytics =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.analytics =

            await GovernanceAPI.analytics();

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

        return this.analytics

            .overview ||

            {};

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    proposals() {

        return this.analytics

            .proposals ||

            [];

    }

    /*
    ==========================================
    VOTING
    ==========================================
    */

    voting() {

        return this.analytics

            .voting ||

            {};

    }

    /*
    ==========================================
    PARTICIPATION
    ==========================================
    */

    participation() {

        return this.analytics

            .participation ||

            {};

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    treasury() {

        return this.analytics

            .treasury ||

            {};

    }

    /*
    ==========================================
    MEMBERS
    ==========================================
    */

    members() {

        return this.analytics

            .members ||

            [];

    }

    /*
    ==========================================
    DELEGATES
    ==========================================
    */

    delegates() {

        return this.analytics

            .delegates ||

            [];

    }

    /*
    ==========================================
    EXECUTIONS
    ==========================================
    */

    executions() {

        return this.analytics

            .executions ||

            [];

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return GovernanceAPI.request(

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

        this.analytics =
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

                "analytics",

            loaded:

                Object.keys(

                    this.analytics

                ).length

        };

    }

}

window.GovernanceAnalytics = new GovernanceAnalytics();
