"use strict";

/*
====================================================
BXS NETWORK
SDK ACCOUNT
Version: 4.2.0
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

            `/accounts/${encodeURIComponent(String(address))}`

        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(address, data = {}) {

        return this.sdk.client.put(

            `/accounts/${encodeURIComponent(String(address))}`,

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

            `/accounts/${encodeURIComponent(String(address))}`

        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        return this.sdk.client.get(

            `/accounts/${encodeURIComponent(String(address))}/balance`

        );

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    async nonce(address) {

        return this.sdk.client.get(

            `/accounts/${encodeURIComponent(String(address))}/nonce`

        );

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens(address) {

        return this.sdk.client.get(

            `/accounts/${encodeURIComponent(String(address))}/tokens`

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(address) {

        return this.sdk.client.get(

            `/accounts/${encodeURIComponent(String(address))}/transactions`

        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(address) {

        return this.sdk.client.get(

            `/accounts/${encodeURIComponent(String(address))}/exists`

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
