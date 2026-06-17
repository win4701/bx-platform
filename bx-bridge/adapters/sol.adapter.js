"use strict";

/*
==================================================
BXS NETWORK
SOLANA ADAPTER
Version: 5.0.0
==================================================
*/

const {
    Connection,
    PublicKey,
    clusterApiUrl
} = require("@solana/web3.js");

class SOLAdapter {

    constructor(config = {}) {

        this.rpcUrl =
            config.rpcUrl ||
            clusterApiUrl(
                "mainnet-beta"
            );

        this.connection =
            new Connection(
                this.rpcUrl,
                "confirmed"
            );

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async network() {

        const version =

            await this.connection
                .getVersion();

        return {

            network:
                "SOL",

            version

        };

    }

    /*
    ==========================================
    BLOCK HEIGHT
    ==========================================
    */

    async blockHeight() {

        return this.connection
            .getBlockHeight();

    }

    /*
    ==========================================
    SLOT
    ==========================================
    */

    async currentSlot() {

        return this.connection
            .getSlot();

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

            await this.connection
                .getBalance(

                    new PublicKey(
                        address
                    )

                );

        return balance / 1e9;

    }

    /*
    ==========================================
    ADDRESS INFO
    ==========================================
    */

    async address(
        address
    ) {

        const publicKey =

            new PublicKey(
                address
            );

        const balance =

            await this.getBalance(
                address
            );

        const account =

            await this.connection
                .getAccountInfo(
                    publicKey
                );

        return {

            address,

            balance,

            executable:
                account?.executable,

            owner:
                account?.owner
                    ?.toString()

        };

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async getTransaction(
        signature
    ) {

        return this.connection
            .getTransaction(
                signature,

                {

                    maxSupportedTransactionVersion:
                        0

                }

            );

    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    async confirmations(
        signature
    ) {

        const status =

            await this.connection
                .getSignatureStatuses(
                    [signature]
                );

        const value =
            status.value[0];

        if (!value) {

            return 0;

        }

        return (
            value.confirmations || 0
        );

    }

    /*
    ==========================================
    LATEST BLOCKHASH
    ==========================================
    */

    async latestBlockhash() {

        return this.connection
            .getLatestBlockhash();

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(
        signedTransaction
    ) {

        const txHash =

            await this.connection
                .sendRawTransaction(
                    signedTransaction
                );

        return txHash;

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
         * Transaction signing
         * occurs outside adapter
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
    TOKEN BALANCE
    ==========================================
    */

    async tokenBalance(
        tokenAccount
    ) {

        const balance =

            await this.connection
                .getTokenAccountBalance(

                    new PublicKey(
                        tokenAccount
                    )

                );

        return balance.value;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        try {

            const height =

                await this.blockHeight();

            return {

                online: true,

                network:
                    "SOL",

                blockHeight:
                    height,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                network:
                    "SOL",

                error:
                    error.message

            };

        }

    }

}

module.exports =
    SOLAdapter;
