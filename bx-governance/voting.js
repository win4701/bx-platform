"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE VOTING
Version: 3.0.0
====================================================
*/

class GovernanceVoting {

    constructor() {

        this.votes =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.votes =

            await GovernanceAPI.request(

                "GET",

                "/votes"

            );

        return this.votes;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/votes/${id}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return GovernanceAPI.request(

            "POST",

            "/votes",

            data

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        return GovernanceAPI.request(

            "PUT",

            `/votes/${id}`,

            data

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return GovernanceAPI.request(

            "DELETE",

            `/votes/${id}`

        );

    }

    /*
    ==========================================
    CAST
    ==========================================
    */

    async cast(id, data = {}) {

        return GovernanceAPI.request(

            "POST",

            `/votes/${id}/cast`,

            data

        );

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    async approve(id) {

        return GovernanceAPI.request(

            "POST",

            `/votes/${id}/approve`

        );

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    async reject(id) {

        return GovernanceAPI.request(

            "POST",

            `/votes/${id}/reject`

        );

    }

    /*
    ==========================================
    ABSTAIN
    ==========================================
    */

    async abstain(id) {

        return GovernanceAPI.request(

            "POST",

            `/votes/${id}/abstain`

        );

    }

    /*
    ==========================================
    RESULTS
    ==========================================
    */

    async results(id) {

        return GovernanceAPI.request(

            "GET",

            `/votes/${id}/results`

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

            "/votes/history"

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

            "/votes/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.votes.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "voting",

            votes:

                this.count()

        };

    }

}

window.GovernanceVoting = new GovernanceVoting();
