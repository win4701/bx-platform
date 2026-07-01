"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE API
Version: 3.0.0
====================================================
*/

class GovernanceAPI {

    constructor() {

        this.endpoint =
            "/api/governance";

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(

        method,

        path = "",

        body

    ) {

        const response =

            await fetch(

                this.endpoint + path,

                {

                    method,

                    headers: {

                        "Content-Type":

                            "application/json"

                    },

                    body:

                        body

                            ? JSON.stringify(

                                body

                            )

                            : undefined

                }

            );

        return response.json();

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    proposals() {

        return this.request(

            "GET",

            "/proposals"

        );

    }

    /*
    ==========================================
    PROPOSAL
    ==========================================
    */

    proposal(id) {

        return this.request(

            "GET",

            `/proposals/${id}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    create(data) {

        return this.request(

            "POST",

            "/proposals",

            data

        );

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    vote(id, data) {

        return this.request(

            "POST",

            `/proposals/${id}/vote`,

            data

        );

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    treasury() {

        return this.request(

            "GET",

            "/treasury"

        );

    }

    /*
    ==========================================
    MEMBERS
    ==========================================
    */

    members() {

        return this.request(

            "GET",

            "/members"

        );

    }

    /*
    ==========================================
    DELEGATES
    ==========================================
    */

    delegates() {

        return this.request(

            "GET",

            "/delegates"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return this.request(

            "GET",

            "/statistics"

        );

    }

    /*
    ==========================================
    ANALYTICS
    ==========================================
    */

    analytics() {

        return this.request(

            "GET",

            "/analytics"

        );

    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    activity() {

        return this.request(

            "GET",

            "/activity"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.request(

            "GET",

            "/health"

        );

    }

}

window.GovernanceAPI = new GovernanceAPI();
