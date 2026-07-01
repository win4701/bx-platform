"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE PROPOSAL
Version: 3.0.0
====================================================
*/

class GovernanceProposal {

    constructor() {

        this.proposals =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.proposals =

            await GovernanceAPI.proposals();

        return this.proposals;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.proposal(

            id

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return GovernanceAPI.create(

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

            `/proposals/${id}`,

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

            `/proposals/${id}`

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

            `/proposals/${id}/execute`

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

            `/proposals/${id}/cancel`

        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    async active() {

        return GovernanceAPI.request(

            "GET",

            "/proposals/active"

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

            "/proposals/completed"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.proposals.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "proposal",

            proposals:

                this.count()

        };

    }

}

window.GovernanceProposal = new GovernanceProposal();
