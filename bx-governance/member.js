"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE MEMBER
Version: 3.0.0
====================================================
*/

class GovernanceMember {

    constructor() {

        this.members =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.members =

            await GovernanceAPI.members();

        return this.members;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/members/${id}`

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

            "/members",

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

            `/members/${id}`,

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

            `/members/${id}`

        );

    }

    /*
    ==========================================
    PROFILE
    ==========================================
    */

    async profile(id) {

        return GovernanceAPI.request(

            "GET",

            `/members/${id}/profile`

        );

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    async proposals(id) {

        return GovernanceAPI.request(

            "GET",

            `/members/${id}/proposals`

        );

    }

    /*
    ==========================================
    VOTES
    ==========================================
    */

    async votes(id) {

        return GovernanceAPI.request(

            "GET",

            `/members/${id}/votes`

        );

    }

    /*
    ==========================================
    DELEGATE
    ==========================================
    */

    async delegate(id, delegate) {

        return GovernanceAPI.request(

            "POST",

            `/members/${id}/delegate`,

            delegate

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

            "/members/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.members.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "member",

            members:

                this.count()

        };

    }

}

window.GovernanceMember = new GovernanceMember();
