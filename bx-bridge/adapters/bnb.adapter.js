"use strict";

/*
==================================================
BXS NETWORK
BNB SMART CHAIN ADAPTER
Version: 5.0.0
==================================================
*/

const { ethers } = require("ethers");

class BNBAdapter {

    constructor(config = {}) {

        this.rpcUrl =
            config.rpcUrl;

        this.provider =
            new ethers.JsonRpcProvider(
                this.rpcUrl
            );

        this.chainName =
            "BNB";

        this.chainId =
            56;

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

            name:
                this.chainName,

            chainId:
                Number(
                    network.chainId
                )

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
    ADDRESS INFO
    ==========================================
    */

    async address(
        address
    ) {

        const balance =

            await this.getBalance(
                address
            );

        const nonce =

            await this.provider
                .getTransactionCount(
                    address
                );

        return {

            address,

            balance,

            nonce

        };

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
    GAS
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
    TOKEN BALANCE
    ==========================================
    */

    async tokenBalance(
        tokenContract,
        wallet
    ) {

        const abi = [

            "function balanceOf(address owner) view returns (uint256)",

            "function decimals() view returns (uint8)"

        ];

        const contract =

            new ethers.Contract(

                tokenContract,

                abi,

                this.provider

            );

        const balance =

            await contract.balanceOf(
                wallet
            );

        const decimals =

            await contract.decimals();

        return ethers.formatUnits(
            balance,
            decimals
        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        try {

            return this.provider.send(

                "txpool_status",

                []

            );

        }

        catch {

            return null;

        }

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
                    "BNB",

                chainId:
                    this.chainId,

                blockHeight,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "BNB",

                error:
                    error.message

            };

        }

    }

}

module.exports = BNBAdapter;
