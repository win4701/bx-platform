"use strict";

/*
==================================================
BXS NETWORK
BITCOIN ADAPTER
Version: 5.0.0
==================================================
*/

const axios = require("axios");

class BTCAdapter {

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
    NETWORK INFO
    ==========================================
    */

    async networkInfo() {

        return this.rpc(
            "getnetworkinfo"
        );

    }

    /*
    ==========================================
    BLOCK COUNT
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
         * في Mainnet حقيقية
         * التوقيع يتم خارج
         * Adapter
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
    ADDRESS INFO
    ==========================================
    */

    async address(
        address
    ) {

        return this.rpc(

            "getaddressinfo",

            [
                address
            ]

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
                    "BTC",

                blockHeight,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "BTC",

                error:
                    error.message

            };

        }

    }

}

module.exports = BTCAdapter;
