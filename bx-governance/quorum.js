"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE QUORUM
Version: 3.0.0
====================================================
*/

class GovernanceQuorum {

    constructor() {

        this.quorum =
            {};

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.quorum =

            await GovernanceAPI.request(

                "GET",

                "/quorum"

            );

        return this.quorum;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/quorum/${id}`

        );

    }

    /*
    ==========================================
    CALCULATE
    ==========================================
    */

    async calculate(id) {

        return GovernanceAPI.request(

            "POST",

            `/quorum/${id}/calculate`

        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    async validate(id) {

        return GovernanceAPI.request(

            "GET",

            `/quorum/${id}/validate`

        );

    }

    /*
    ==========================================
    REQUIREMENT
    ==========================================
    */

    async requirement(id) {

        return GovernanceAPI.request(

            "GET",

            `/quorum/${id}/requirement`

        );

    }

    /*
    ==========================================
    PARTICIPATION
    ==========================================
    */

    async participation(id) {

        return GovernanceAPI.request(

            "GET",

            `/quorum/${id}/participation`

        );

    }

    /*
    ==========================================
    PROGRESS
    ==========================================
    */

    async progress(id) {

        return GovernanceAPI.request(

            "GET",

            `/quorum/${id}/progress`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history() {

        return GovernanceAPI.request(

            "GET",

            "/quorum/history"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return GovernanceAPI.request(

            "GET",

            "/quorum/statistics"

        );

    }

    /*
    ==========================================
    RESET
    ==========================================
    */

    reset() {

        this.quorum =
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

                "quorum",

            loaded:

                Object.keys(

                    this.quorum

                ).length

        };

    }

}

window.GovernanceQuorum = new GovernanceQuorum();
