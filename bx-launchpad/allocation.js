"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD ALLOCATION
Version: 3.0.0
====================================================
*/

class LaunchpadAllocation {

    constructor() {

        this.allocations =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.allocations =

            await LaunchpadAPI.request(

                "GET",

                "/allocations"

            );

        return this.allocations;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/allocations/${id}`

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

            "/allocations",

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

            `/allocations/${id}`,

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

            `/allocations/${id}`

        );

    }

    /*
    ==========================================
    DISTRIBUTE
    ==========================================
    */

    async distribute(id) {

        return LaunchpadAPI.request(

            "POST",

            `/allocations/${id}/distribute`

        );

    }

    /*
    ==========================================
    BENEFICIARIES
    ==========================================
    */

    async beneficiaries(id) {

        return LaunchpadAPI.request(

            "GET",

            `/allocations/${id}/beneficiaries`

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

            "/allocations/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.allocations.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "allocation",

            allocations:

                this.count()

        };

    }

}

window.LaunchpadAllocation = new LaunchpadAllocation();
