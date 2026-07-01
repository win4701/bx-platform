"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE DELEGATE
Version: 3.0.0
====================================================
*/

class GovernanceDelegate {

    constructor() {

        this.delegates =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.delegates =

            await GovernanceAPI.delegates();

        return this.delegates;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/delegates/${id}`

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

            "/delegates",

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

            `/delegates/${id}`,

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

            `/delegates/${id}`

        );

    }

    /*
    ==========================================
    ASSIGN
    ==========================================
    */

    async assign(id, member) {

        return GovernanceAPI.request(

            "POST",

            `/delegates/${id}/assign`,

            member

        );

    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    async revoke(id) {

        return GovernanceAPI.request(

            "POST",

            `/delegates/${id}/revoke`

        );

    }

    /*
    ==========================================
    MEMBERS
    ==========================================
    */

    async members(id) {

        return GovernanceAPI.request(

            "GET",

            `/delegates/${id}/members`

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

            "/delegates/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.delegates.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "delegate",

            delegates:

                this.count()

        };

    }

}

window.GovernanceDelegate = new GovernanceDelegate();
