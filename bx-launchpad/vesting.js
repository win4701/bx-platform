"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD VESTING
Version: 3.0.0
====================================================
*/

class LaunchpadVesting {

    constructor() {

        this.vestings =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.vestings =

            await LaunchpadAPI.request(

                "GET",

                "/vestings"

            );

        return this.vestings;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/vestings/${id}`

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

            "/vestings",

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

            `/vestings/${id}`,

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

            `/vestings/${id}`

        );

    }

    /*
    ==========================================
    RELEASE
    ==========================================
    */

    async release(id) {

        return LaunchpadAPI.request(

            "POST",

            `/vestings/${id}/release`

        );

    }

    /*
    ==========================================
    SCHEDULE
    ==========================================
    */

    async schedule(id) {

        return LaunchpadAPI.request(

            "GET",

            `/vestings/${id}/schedule`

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

            `/vestings/${id}/beneficiaries`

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

            "/vestings/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.vestings.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "vesting",

            vestings:

                this.count()

        };

    }

}

window.LaunchpadVesting = new LaunchpadVesting();
