"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD SALE
Version: 3.0.0
====================================================
*/

class LaunchpadSale {

    constructor() {

        this.sales =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.sales =

            await LaunchpadAPI.request(

                "GET",

                "/sales"

            );

        return this.sales;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/sales/${id}`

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

            "/sales",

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

            `/sales/${id}`,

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

            `/sales/${id}`

        );

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start(id) {

        return LaunchpadAPI.request(

            "POST",

            `/sales/${id}/start`

        );

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop(id) {

        return LaunchpadAPI.request(

            "POST",

            `/sales/${id}/stop`

        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    async active() {

        return LaunchpadAPI.request(

            "GET",

            "/sales/active"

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

            "/sales/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.sales.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "sale",

            sales:

                this.count()

        };

    }

}

window.LaunchpadSale = new LaunchpadSale();
