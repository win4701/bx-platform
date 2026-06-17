"use strict";

/*
==================================================
BXS NETWORK
TRON ADAPTER
Version: 5.0.0
==================================================
*/

const TronWeb = require("tronweb");

class TRONAdapter {

    constructor(config = {}) {

        this.fullHost =
            config.fullHost;

        this.apiKey =
            config.apiKey;

        this.tronWeb =
            new TronWeb({

                fullHost:
                    this.fullHost,

                headers: {

                    "TRON-PRO-API-KEY":
                        this.apiKey

                }

            });

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async network() {

        const nodeInfo =

            await this.tronWeb
                .trx
                .getNodeInfo();

        return {

            network:
                "TRON",

            block:
                nodeInfo
                    ?.beginSyncNum

        };

    }

    /*
    ==========================================
    BLOCK HEIGHT
    ==========================================
    */

    async blockHeight() {

        const block =

            await this.tronWeb
                .trx
                .getCurrentBlock();

        return (
            block.block_header
                .raw_data
                .number
        );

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

            await this.tronWeb
                .trx
                .getBalance(
                    address
                );

        return balance / 1e6;

    }

    /*
    ==========================================
    ADDRESS INFO
    ==========================================
    */

    async address(
        address
    ) {

        const account =

            await this.tronWeb
                .trx
                .getAccount(
                    address
                );

        return {

            address,

            balance:

                await this.getBalance(
                    address
                ),

            account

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

        return this.tronWeb
            .trx
            .getTransaction(
                txHash
            );

    }

    /*
    ==========================================
    TRANSACTION INFO
    ==========================================
    */

    async getTransactionInfo(
        txHash
    ) {

        return this.tronWeb
            .trx
            .getTransactionInfo(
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

        const txInfo =

            await this
                .getTransactionInfo(
                    txHash
                );

        if (
            !txInfo ||
            !txInfo.blockNumber
        ) {

            return 0;

        }

        const currentBlock =

            await this.blockHeight();

        return (

            currentBlock -

            txInfo.blockNumber

        ) + 1;

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(
        signedTransaction
    ) {

        const result =

            await this.tronWeb
                .trx
                .sendRawTransaction(
                    signedTransaction
                );

        return result.txid;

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
         * Signing happens
         * outside adapter
         */

        const txHash =

            await this.broadcast(

                payload.signedTransaction

            );

        return {

            success: true,

            txHash

        };

    }

    /*
    ==========================================
    TRC20 BALANCE
    ==========================================
    */

    async tokenBalance(
        contractAddress,
        wallet
    ) {

        const contract =

            await this.tronWeb
                .contract()
                .at(
                    contractAddress
                );

        const balance =

            await contract
                .balanceOf(
                    wallet
                )
                .call();

        return balance.toString();

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(
        number
    ) {

        return this.tronWeb
            .trx
            .getBlock(
                number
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
                    "TRON",

                blockHeight,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "TRON",

                error:
                    error.message

            };

        }

    }

}

module.exports =
    TRONAdapter;
