"use strict";

/*
====================================================
BXS NETWORK
BRIDGE BASE ADAPTER
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class Adapter extends EventEmitter {

    constructor(options = {}) {

        super();

        this.id =
            options.id ||
            "adapter";

        this.name =
            options.name ||
            "Generic Adapter";

        this.chainId =
            options.chainId ||
            0;

        this.rpc =
            options.rpc ||
            null;

        this.explorer =
            options.explorer ||
            null;

        this.connected =
            false;

        this.startedAt =
            null;

        this.metrics = {

            requests: 0,

            broadcasts: 0,

            transfers: 0,

            deposits: 0,

            withdrawals: 0,

            failures: 0

        };

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect() {

        this.connected = true;

        this.startedAt = Date.now();

        this.emit("connected");

        return true;

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect() {

        this.connected = false;

        this.emit("disconnected");

        return true;

    }

    /*
    ==========================================
    PING
    ==========================================
    */

    async ping() {

        return this.connected;

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {

        return 0;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance() {

        return "0";

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer() {

        this.metrics.transfers++;

        throw new Error(
            "TRANSFER_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit() {

        this.metrics.deposits++;

        throw new Error(
            "DEPOSIT_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw() {

        this.metrics.withdrawals++;

        throw new Error(
            "WITHDRAW_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast() {

        this.metrics.broadcasts++;

        throw new Error(
            "BROADCAST_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send() {

        throw new Error(
            "SEND_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    RECEIVE
    ==========================================
    */

    async receive() {

        throw new Error(
            "RECEIVE_NOT_IMPLEMENTED"
        );

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction() {

        return null;

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block() {

        return null;

    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt() {

        return null;

    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token() {

        return null;

    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft() {

        return null;

    }

    /*
    ==========================================
    GAS
    ==========================================
    */

    async estimateFee() {

        return "0";

    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof() {

        return null;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online:
                this.connected,

            adapter:
                this.name,

            chainId:
                this.chainId,

            rpc:
                this.rpc,

            uptime:

                this.connected

                    ? Date.now() - this.startedAt

                    : 0,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            ...this.metrics

        };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            id:
                this.id,

            name:
                this.name,

            connected:
                this.connected,

            rpc:
                this.rpc,

            explorer:
                this.explorer

        };

    }

}

module.exports = Adapter;
