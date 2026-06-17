"use strict";

/*
==================================================
BXS NETWORK
ETHEREUM ADAPTER
Version: 5.0.0
==================================================
*/

const { ethers } = require("ethers");

class ETHAdapter {

    constructor(config = {}) {

        this.rpcUrl =
            config.rpcUrl;

        this.provider =
            new ethers.JsonRpcProvider(
                this.rpcUrl
            );

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async network() {

        const network =

            await this.provider
                .getNetwork();

        return {

            chainId:
                Number(
                    network.chainId
                ),

            name:
                network.name

        };

    }

    /*
    ==========================================
    BLOCK HEIGHT
    ==========================================
    */

    async blockHeight() {

        return this.provider
            .getBlockNumber();

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async getBalance(
        address
    ) {

        const balance =

            await this.provider
                .getBalance(
                    address
                );

        return ethers.formatEther(
            balance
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

        return this.provider
            .getTransaction(
                txHash
            );

    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async getReceipt(
        txHash
    ) {

        return this.provider
            .getTransactionReceipt(
                txHash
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

        const receipt =

            await this.getReceipt(
                txHash
            );

        if (!receipt) {

            return 0;

        }

        const currentBlock =

            await this.blockHeight();

        return (

            currentBlock -

            receipt.blockNumber

        ) + 1;

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(
        rawTransaction
    ) {

        const tx =

            await this.provider
                .broadcastTransaction(
                    rawTransaction
                );

        return tx.hash;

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
    GAS PRICE
    ==========================================
    */

    async gasPrice() {

        const feeData =

            await this.provider
                .getFeeData();

        return {

            gasPrice:
                feeData.gasPrice
                    ?.toString(),

            maxFeePerGas:
                feeData.maxFeePerGas
                    ?.toString(),

            maxPriorityFeePerGas:
                feeData
                    .maxPriorityFeePerGas
                    ?.toString()

        };

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(
        number
    ) {

        return this.provider
            .getBlock(
                number
            );

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    async address(
        address
    ) {

        const balance =

            await this.getBalance(
                address
            );

        const txCount =

            await this.provider
                .getTransactionCount(
                    address
                );

        return {

            address,

            balance,

            nonce:
                txCount

        };

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        return this.provider.send(

            "txpool_status",

            []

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

            const network =

                await this.network();

            return {

                online: true,

                network:
                    "ETH",

                chainId:
                    network.chainId,

                blockHeight,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "ETH",

                error:
                    error.message

            };

        }

    }

}

module.exports =
    ETHAdapter;
