"use strict";

/*
====================================================
BXS NETWORK
SDK CHAIN
Version: 3.0.0
====================================================
*/

class Chain {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    NETWORK INFO
    ==========================================
    */

    async info() {

        return this.sdk.client.get(

            "/chain"

        );

    }

    /*
    ==========================================
    CURRENT BLOCK
    ==========================================
    */

    async latest() {

        return this.sdk.client.get(

            "/chain/latest"

        );

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(height) {

        return this.sdk.client.get(

            `/chain/block/${height}`

        );

    }

    /*
    ==========================================
    BLOCK HASH
    ==========================================
    */

    async hash(hash) {

        return this.sdk.client.get(

            `/chain/hash/${hash}`

        );

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(hash) {

        return this.sdk.client.get(

            `/chain/transaction/${hash}`

        );

    }

    /*
    ==========================================
    ACCOUNT
    ==========================================
    */

    async account(address) {

        return this.sdk.client.get(

            `/chain/account/${address}`

        );

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validators() {

        return this.sdk.client.get(

            "/chain/validators"

        );

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async mempool() {

        return this.sdk.client.get(

            "/chain/mempool"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/chain/statistics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/chain/health"

        );

    }

}

module.exports = Chain;
