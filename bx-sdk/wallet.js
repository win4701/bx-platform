"use strict";

/*
====================================================
BXS NETWORK
SDK WALLET
Version: 4.2.0
====================================================
*/

class Wallet {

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

            "/wallet/create",

            data

        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(data = {}) {

        return this.sdk.client.post(

            "/wallet/import",

            data

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export(data = {}) {

        return this.sdk.client.post(

            "/wallet/export",

            data

        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        return this.sdk.client.get(

            `/wallet/${encodeURIComponent(String(address))}/balance`

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    async transactions(address) {

        return this.sdk.client.get(

            `/wallet/${encodeURIComponent(String(address))}/transactions`

        );

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send(data = {}) {

        return this.sdk.client.post(

            "/wallet/send",

            data

        );

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    async sign(data = {}) {

        return this.sdk.client.post(

            "/wallet/sign",

            data

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        return this.sdk.client.post(

            "/wallet/verify",

            data

        );

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    async tokens(address) {

        return this.sdk.client.get(

            `/wallet/${encodeURIComponent(String(address))}/tokens`

        );

    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nfts(address) {

        return this.sdk.client.get(

            `/wallet/${encodeURIComponent(String(address))}/nfts`

        );

    }

    /*
    ==========================================
    STAKING
    ==========================================
    */

    async staking(address) {

        return this.sdk.client.get(

            `/wallet/${encodeURIComponent(String(address))}/staking`

        );

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recover(data = {}) {

        return this.sdk.client.post(

            "/wallet/recover",

            data

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/wallet/health"

        );

    }

}

module.exports =
    Wallet;
