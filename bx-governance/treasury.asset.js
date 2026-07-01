"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY ASSET
Version: 3.0.0
====================================================
*/

class GovernanceTreasuryAsset {

    constructor() {

        this.assets =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.assets =

            await GovernanceAPI.request(

                "GET",

                "/treasury/assets"

            );

        return this.assets;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/treasury/assets/${id}`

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

            "/treasury/assets",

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

            `/treasury/assets/${id}`,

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

            `/treasury/assets/${id}`

        );

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(id, data = {}) {

        return GovernanceAPI.request(

            "POST",

            `/treasury/assets/${id}/deposit`,

            data

        );

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(id, data = {}) {

        return GovernanceAPI.request(

            "POST",

            `/treasury/assets/${id}/withdraw`,

            data

        );

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(id, data = {}) {

        return GovernanceAPI.request(

            "POST",

            `/treasury/assets/${id}/transfer`,

            data

        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(id) {

        return GovernanceAPI.request(

            "GET",

            `/treasury/assets/${id}/balance`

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

            "/treasury/assets/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.assets.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "treasury.asset",

            assets:

                this.count()

        };

    }

}

window.GovernanceTreasuryAsset = new GovernanceTreasuryAsset();
