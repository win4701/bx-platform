"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD API
Version: 3.0.0
====================================================
*/

class LaunchpadAPI {

    constructor() {

        this.endpoint =
            "/api/launchpad";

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
    PROJECTS
    ==========================================
    */

    projects() {

        return this.request(

            "GET",

            "/projects"

        );

    }

    /*
    ==========================================
    PROJECT
    ==========================================
    */

    project(id) {

        return this.request(

            "GET",

            `/projects/${id}`

        );

    }

    /*
    ==========================================
    CREATE PROJECT
    ==========================================
    */

    create(data) {

        return this.request(

            "POST",

            "/projects",

            data

        );

    }

    /*
    ==========================================
    INVEST
    ==========================================
    */

    invest(data) {

        return this.request(

            "POST",

            "/invest",

            data

        );

    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    portfolio() {

        return this.request(

            "GET",

            "/portfolio"

        );

    }

    /*
    ==========================================
    LAUNCHES
    ==========================================
    */

    launches() {

        return this.request(

            "GET",

            "/launches"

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

window.LaunchpadAPI = new LaunchpadAPI();
