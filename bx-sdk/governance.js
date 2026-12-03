"use strict";

/*
====================================================
BXS NETWORK
SDK GOVERNANCE
Version: 4.2.0
====================================================
*/

class Governance {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    async proposals() {

        return this.sdk.client.get(

            "/governance/proposals"

        );

    }

    /*
    ==========================================
    PROPOSAL
    ==========================================
    */

    async proposal(id) {

        return this.sdk.client.get(

            `/governance/proposals/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return this.sdk.client.post(

            "/governance/proposals",

            data

        );

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(data = {}) {

        return this.sdk.client.post(

            "/governance/vote",

            data

        );

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id) {

        return this.sdk.client.delete(

            `/governance/proposals/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(id) {

        return this.sdk.client.post(

            `/governance/proposals/${encodeURIComponent(String(id))}/execute`

        );

    }

    /*
    ==========================================
    VOTES
    ==========================================
    */

    async votes(id) {

        return this.sdk.client.get(

            `/governance/proposals/${encodeURIComponent(String(id))}/votes`

        );

    }

    /*
    ==========================================
    PARAMETERS
    ==========================================
    */

    async parameters() {

        return this.sdk.client.get(

            "/governance/parameters"

        );

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasury() {

        return this.sdk.client.get(

            "/governance/treasury"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/governance/statistics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/governance/health"

        );

    }

}

module.exports = Governance;
