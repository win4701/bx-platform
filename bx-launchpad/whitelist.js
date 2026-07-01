"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD WHITELIST
Version: 3.0.0
====================================================
*/

class LaunchpadWhitelist {

    constructor() {

        this.whitelist =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.whitelist =

            await LaunchpadAPI.request(

                "GET",

                "/whitelist"

            );

        return this.whitelist;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return LaunchpadAPI.request(

            "GET",

            `/whitelist/${id}`

        );

    }

    /*
    ==========================================
    ADD
    ==========================================
    */

    async add(data = {}) {

        return LaunchpadAPI.request(

            "POST",

            "/whitelist",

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

            `/whitelist/${id}`,

            data

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        return LaunchpadAPI.request(

            "DELETE",

            `/whitelist/${id}`

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(address) {

        return LaunchpadAPI.request(

            "GET",

            `/whitelist/verify/${address}`

        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(data = {}) {

        return LaunchpadAPI.request(

            "POST",

            "/whitelist/import",

            data

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return LaunchpadAPI.request(

            "GET",

            "/whitelist/export"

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

            "/whitelist/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.whitelist.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "whitelist",

            entries:

                this.count()

        };

    }

}

window.LaunchpadWhitelist = new LaunchpadWhitelist();
