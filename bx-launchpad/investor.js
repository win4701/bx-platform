"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INVESTOR
Version: 3.0.0
====================================================
*/

class LaunchpadInvestor {

    constructor() {

        this.investors =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.investors =

            await LaunchpadAPI.request(

                "GET",

                "/investors"

            );

        return this.investors;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/investors/${id}`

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

            "/investors",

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

            `/investors/${id}`,

            data

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return LaunchpadAPI.request(

            "DELETE",

            `/investors/${id}`

        );

    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    async portfolio(id) {

        return LaunchpadAPI.request(

            "GET",

            `/investors/${id}/portfolio`

        );

    }

    /*
    ==========================================
    INVESTMENTS
    ==========================================
    */

    async investments(id) {

        return LaunchpadAPI.request(

            "GET",

            `/investors/${id}/investments`

        );

    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    async activity(id) {

        return LaunchpadAPI.request(

            "GET",

            `/investors/${id}/activity`

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.investors.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "investor",

            investors:

                this.count()

        };

    }

}

window.LaunchpadInvestor = new LaunchpadInvestor();
