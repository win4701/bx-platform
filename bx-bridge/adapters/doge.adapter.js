"use strict";

/*
==================================================
BXS NETWORK
DOGECOIN ADAPTER
Version: 5.0.0
==================================================
*/

const axios = require("axios");

class DOGEAdapter {

    constructor(config = {}) {

        this.rpcUrl =
            config.rpcUrl;

        this.rpcUser =
            config.rpcUser;

        this.rpcPassword =
            config.rpcPassword;

        this.timeout =
            config.timeout || 15000;

    }

    /*
    ==========================================
    RPC
    ==========================================
    */

    async rpc(
        method,
        params = []
    ) {

        const response =
            await axios.post(

                this.rpcUrl,

                {
                    jsonrpc: "1.0",
                    id: "bxs",
                    method,
                    params
                },

                {

                    timeout:
                        this.timeout,

                    auth: {

                        username:
                            this.rpcUser,

                        password:
                            this.rpcPassword

                    }

                }

            );

        return response.data.result;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async networkInfo() {

        return this.rpc(
            "getnetworkinfo"
        );

    }

    /*
    ==========================================
    BLOCK HEIGHT
    ==========================================
    */

    async blockHeight() {

        return this.rpc(
            "getblockcount"
        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async getBalance() {

        return this.rpc(
            "getbalance"
        );

    }

    /*
    ==========================================
    ADDRESS INFO
    ==========================================
    */

    async address(
        address
    ) {

        return this.rpc(

            "validateaddress",

            [
                address
            ]

        );

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async getTransaction(
        txHash
    ) {

        return this.rpc(

            "getrawtransaction",

            [
                txHash,
                true
            ]

        );

    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    async confirmations(
        txHash
    ) {

        const tx =

            await this.getTransaction(
                txHash
            );

        return (

            tx.confirmations || 0

        );

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async mempool() {

        return this.rpc(
            "getmempoolinfo"
        );

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(
        rawTransaction
    ) {

        return this.rpc(

            "sendrawtransaction",

            [
                rawTransaction
            ]

        );

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(
        payload
    ) {

        /*
         * Signing happens outside
         * adapter.
         */

        const txHash =

            await this.broadcast(

                payload.rawTransaction

            );

        return {

            success: true,

            txHash

        };

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(
        hash
    ) {

        return this.rpc(

            "getblock",

            [
                hash
            ]

        );

    }

    /*
    ==========================================
    CHAIN INFO
    ==========================================
    */

    async chainInfo() {

        return this.rpc(
            "getblockchaininfo"
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        try {

            const blockHeight =

                await this.blockHeight();

            return {

                online: true,

                network:
                    "DOGE",

                blockHeight,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "DOGE",

                error:
                    error.message

            };

        }

    }

}

module.exports =
    DOGEAdapter;
