"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INVESTMENT
Version: 3.0.0
====================================================
*/

class LaunchpadInvestment {

    constructor() {

        this.investments =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.investments =

            await LaunchpadAPI.request(

                "GET",

                "/investments"

            );

        return this.investments;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/investments/${id}`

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

            "/investments",

            data

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        return LaunchpadAPI.request(

            "PUT",

            `/investments/${id}`,

            data

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        return LaunchpadAPI.request(

            "POST",

            `/investments/${id}/cancel`

        );

    }

    /*
    ==========================================
    CLAIM
    ==========================================
    */

    async claim(id) {

        return LaunchpadAPI.request(

            "POST",

            `/investments/${id}/claim`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history() {

        return LaunchpadAPI.request(

            "GET",

            "/investments/history"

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

            "/investments/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.investments.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "investment",

            investments:

                this.count()

        };

    }

}

window.LaunchpadInvestment = new LaunchpadInvestment();
