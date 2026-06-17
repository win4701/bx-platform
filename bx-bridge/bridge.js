"use strict";

/*
==================================================
BXS NETWORK
BRIDGE CORE
Version: 5.0.0
==================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class BXBridge extends EventEmitter {

    constructor(options = {}) {

        super();

        this.storage =
            options.storage;

        this.config =
            options.config;

        this.adapters =
            options.adapters || {};

    }

    /*
    ==========================================
    CREATE TRANSFER
    ==========================================
    */

    async createTransfer(payload) {

        this.validate(payload);

        const transfer = {

            id:
                crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                Number(payload.amount),

            sourceChain:
                payload.sourceChain,

            destinationChain:
                payload.destinationChain,

            sender:
                payload.sender,

            recipient:
                payload.recipient,

            fee:
                this.calculateFee(
                    payload.amount
                ),

            confirmations:
                0,

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        await this.storage.saveTransfer(
            transfer
        );

        this.emit(
            "transfer.created",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    PROCESS TRANSFER
    ==========================================
    */

    async processTransfer(id) {

        const transfer =

            await this.storage
                .getTransfer(id);

        if (!transfer) {

            throw new Error(
                "Transfer not found"
            );

        }

        const adapter =

            this.getAdapter(

                transfer.destinationChain

            );

        if (!adapter) {

            throw new Error(
                "Adapter not found"
            );

        }

        transfer.status =
            "PROCESSING";

        await this.storage
            .updateTransfer(
                transfer.id,
                transfer
            );

        const result =

            await adapter.transfer({

                asset:
                    transfer.asset,

                amount:
                    transfer.amount,

                recipient:
                    transfer.recipient

            });

        transfer.status =
            "COMPLETED";

        transfer.txHash =
            result.txHash;

        transfer.completedAt =
            Date.now();

        await this.storage
            .updateTransfer(
                transfer.id,
                transfer
            );

        this.emit(
            "transfer.completed",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validate(payload) {

        if (

            !payload.asset

        ) {

            throw new Error(
                "Asset required"
            );

        }

        if (

            !payload.amount ||

            payload.amount <= 0

        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        if (

            !payload.sender ||

            !payload.recipient

        ) {

            throw new Error(
                "Address required"
            );

        }

        if (

            payload.sourceChain ===

            payload.destinationChain

        ) {

            throw new Error(
                "Invalid route"
            );

        }

        return true;

    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    async updateConfirmations(
        id,
        count
    ) {

        const transfer =

            await this.storage
                .getTransfer(id);

        if (!transfer) {

            return false;

        }

        transfer.confirmations =
            count;

        const required =

            this.requiredConfirmations(

                transfer.destinationChain

            );

        if (

            count >= required

        ) {

            transfer.status =
                "CONFIRMED";
        }

        await this.storage
            .updateTransfer(
                id,
                transfer
            );

        return transfer;

    }

    /*
    ==========================================
    FEES
    ==========================================
    */

    calculateFee(amount) {

        const rate =

            this.config.FEES
                .DEFAULT;

        return (
            Number(amount) * rate
        );

    }

    /*
    ==========================================
    REQUIRED CONFIRMATIONS
    ==========================================
    */

    requiredConfirmations(
        chain
    ) {

        return (

            this.config
                .CONFIRMATIONS[
                    chain
                ] || 0

        );

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recoverTransfer(id) {

        const transfer =

            await this.storage
                .getTransfer(id);

        if (!transfer) {

            return null;

        }

        if (

            transfer.status !==
            "FAILED"

        ) {

            return transfer;

        }

        return this.processTransfer(
            id
        );

    }

    /*
    ==========================================
    TRANSFER STATUS
    ==========================================
    */

    async status(id) {

        return this.storage
            .getTransfer(id);

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    async pending() {

        return this.storage
            .pendingTransfers();

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    async failed() {

        return this.storage
            .failedTransfers();

    }

    /*
    ==========================================
    ADAPTER
    ==========================================
    */

    getAdapter(chain) {

        return this.adapters[
            chain
        ];

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const result = {};

        for (

            const chain of

            Object.keys(
                this.adapters
            )

        ) {

            try {

                result[chain] =

                    await this.adapters[
                        chain
                    ].health();

            }

            catch {

                result[chain] = {
                    online: false
                };

            }

        }

        return {

            online: true,

            adapters:
                result,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    async metrics() {

        return {

            pending:

                (
                    await this.pending()
                ).length,

            failed:

                (
                    await this.failed()
                ).length

        };

    }

}

module.exports = BXBridge;
