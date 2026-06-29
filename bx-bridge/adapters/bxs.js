"use strict";

/*
====================================================
BXS NETWORK
BXS BRIDGE ADAPTER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");
const Adapter = require("./adapter");

class BXSAdapter extends Adapter {

    constructor(options = {}) {

        super({

            id: "bxs",

            name: "BXS Network",

            chainId:
                options.chainId || 1001,

            rpc:
                options.rpc ||

                "http://127.0.0.1:8545",

            explorer:
                options.explorer ||

                "http://127.0.0.1:8080"

        });

        this.client =
            options.client;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {

        this.metrics.requests++;

        return await this.client
            ?.height?.()

            || 0;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        this.metrics.requests++;

        return await this.client
            ?.balance?.(address)

            || "0";

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(data) {

        this.metrics.transfers++;

        if (

            this.client?.transfer

        ) {

            return this.client.transfer(
                data
            );

        }

        return {

            hash:

                crypto

                    .randomBytes(32)

                    .toString("hex"),

            status:
                "PENDING"

        };

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(data) {

        this.metrics.deposits++;

        return this.transfer(data);

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(data) {

        this.metrics.withdrawals++;

        return this.transfer(data);

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(transaction) {

        this.metrics.broadcasts++;

        if (

            this.client?.broadcast

        ) {

            return this.client.broadcast(
                transaction
            );

        }

        return crypto

            .randomBytes(32)

            .toString("hex");

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send(message) {

        this.metrics.requests++;

        if (

            this.client?.send

        ) {

            return this.client.send(
                message
            );

        }

        return true;

    }

    /*
    ==========================================
    RECEIVE
    ==========================================
    */

    async receive(message) {

        this.metrics.requests++;

        return {

            accepted: true,

            message

        };

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(hash) {

        this.metrics.requests++;

        return await this.client
            ?.transaction?.(hash)

            ||

            null;

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(height) {

        this.metrics.requests++;

        return await this.client
            ?.block?.(height)

            ||

            null;

    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(hash) {

        this.metrics.requests++;

        return await this.client
            ?.receipt?.(hash)

            ||

            null;

    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token(address) {

        this.metrics.requests++;

        return await this.client
            ?.token?.(address)

            ||

            null;

    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(id) {

        this.metrics.requests++;

        return await this.client
            ?.nft?.(id)

            ||

            null;

    }

    /*
    ==========================================
    ESTIMATE FEE
    ==========================================
    */

    async estimateFee(transaction) {

        this.metrics.requests++;

        return await this.client
            ?.estimateFee?.(
                transaction
            )

            ||

            "0";

    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof(hash) {

        this.metrics.requests++;

        return await this.client
            ?.proof?.(hash)

            ||

            null;

    }

}

module.exports = BXSAdapter;
