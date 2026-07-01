"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD ANALYTICS
Version: 3.0.0
====================================================
*/

class LaunchpadAnalytics {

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

            await LaunchpadAPI.request(

                "GET",

                "/analytics"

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

        return this.analytics

            .overview ||

            {};

    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    performance() {

        return this.analytics

            .performance ||

            {};

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    projects() {

        return this.analytics

            .projects ||

            [];

    }

    /*
    ==========================================
    INVESTORS
    ==========================================
    */

    investors() {

        return this.analytics

            .investors ||

            [];

    }

    /*
    ==========================================
    INVESTMENTS
    ==========================================
    */

    investments() {

        return this.analytics

            .investments ||

            [];

    }

    /*
    ==========================================
    VOLUME
    ==========================================
    */

    volume() {

        return this.analytics

            .volume ||

            {};

    }

    /*
    ==========================================
    SUCCESS RATE
    ==========================================
    */

    successRate() {

        return this.analytics

            .successRate ||

            0;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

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

window.LaunchpadAnalytics = new LaunchpadAnalytics();
