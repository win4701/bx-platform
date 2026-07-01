"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY TRANSACTION
Version: 3.0.0
====================================================
*/

class GovernanceTreasuryTransaction {

    constructor() {

        this.transactions =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.transactions =

            await GovernanceAPI.request(

                "GET",

                "/treasury/transactions"

            );

        return this.transactions;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/treasury/transactions/${id}`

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

            "/treasury/transactions",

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

            `/treasury/transactions/${id}`,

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

            `/treasury/transactions/${id}`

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

            `/treasury/transactions/${id}/approve`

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

            `/treasury/transactions/${id}/reject`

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

            `/treasury/transactions/${id}/execute`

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

            "/treasury/transactions/history"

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

            "/treasury/transactions/statistics"

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.transactions.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "treasury.transaction",

            transactions:

                this.count()

        };

    }

}

window.GovernanceTreasuryTransaction = new GovernanceTreasuryTransaction();
