"use strict";

/*
====================================================
BXS NETWORK
SDK ACCOUNT
Version: 3.0.0
====================================================
*/

class Account {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return this.sdk.client.post(

            "/accounts/create",

            data

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(address) {

        return this.sdk.client.get(

            `/accounts/${address}`

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(address, data = {}) {

        return this.sdk.client.put(

            `/accounts/${address}`,

            data

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(address) {

        return this.sdk.client.delete(

            `/accounts/${address}`

        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        return this.sdk.client.get(

            `/accounts/${address}/balance`

        );

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    async nonce(address) {

        return this.sdk.client.get(

            `/accounts/${address}/nonce`

        );

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens(address) {

        return this.sdk.client.get(

            `/accounts/${address}/tokens`

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(address) {

        return this.sdk.client.get(

            `/accounts/${address}/transactions`

        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(address) {

        return this.sdk.client.get(

            `/accounts/${address}/exists`

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/accounts/health"

        );

    }

}

module.exports = Account;
