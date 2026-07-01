"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE EXECUTION
Version: 3.0.0
====================================================
*/

class GovernanceExecution {

    constructor() {

        this.executions =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.executions =

            await GovernanceAPI.request(

                "GET",

                "/executions"

            );

        return this.executions;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/executions/${id}`

        );

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(id) {

        return GovernanceAPI.request(

            "POST",

            `/executions/${id}/execute`

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        return GovernanceAPI.request(

            "POST",

            `/executions/${id}/cancel`

        );

    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {

        return GovernanceAPI.request(

            "POST",

            `/executions/${id}/retry`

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

            "/executions/history"

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        return GovernanceAPI.request(

            "GET",

            "/executions/pending"

        );

    }

    /*
    ==========================================
    COMPLETED
    ==========================================
    */

    async completed() {

        return GovernanceAPI.request(

            "GET",

            "/executions/completed"

        );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    async failed() {

        return GovernanceAPI.request(

            "GET",

            "/executions/failed"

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

            "/executions/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.executions.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "execution",

            executions:

                this.count()

        };

    }

}

window.GovernanceExecution = new GovernanceExecution();
