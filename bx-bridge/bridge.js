"use strict";

/*
==================================================
BXS NETWORK
BRIDGE CORE ENGINE
Version: 4.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXBridgeCore extends EventEmitter {

    constructor(options = {}) {

        super();

        this.adapters = options.adapters || {};

        this.validator =
            options.validator;

        this.liquidity =
            options.liquidity;

        this.recovery =
            options.recovery;

        this.fees =
            options.fees;

        this.queue =
            options.queue;

        this.security =
            options.security;

        this.monitoring =
            options.monitoring;

        this.audit =
            options.audit;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(payload) {

        await this.validate(payload);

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

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        transfer.fee =
            await this.fees.calculate(
                transfer
            );

        await this.queue.enqueue(
            transfer
        );

        await this.auditLog(
            "BRIDGE_TRANSFER_CREATED",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    PROCESS
    ==========================================
    */

    async process(transfer) {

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

        await this.auditLog(
            "BRIDGE_TRANSFER_PROCESSING",
            transfer
        );

        const result =
            await adapter.transfer(
                transfer
            );

        transfer.status =
            "COMPLETED";

        transfer.txHash =
            result.txHash;

        transfer.completedAt =
            Date.now();

        await this.auditLog(
            "BRIDGE_TRANSFER_COMPLETED",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(payload) {

        await this.validator
            .validateTransfer(
                payload
            );

        await this.security
            .validateTransfer(
                payload
            );

        await this.liquidity
            .verifyLiquidity(
                payload.asset,
                payload.amount
            );

        return true;

    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    async confirmations(
        chain,
        txHash
    ) {

        const adapter =
            this.getAdapter(
                chain
            );

        return adapter.confirmations(
            txHash
        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status(
        chain,
        txHash
    ) {

        const adapter =
            this.getAdapter(
                chain
            );

        return adapter.status(
            txHash
        );

    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {

        const transfer =
            await this.recovery
                .getTransfer(id);

        return this.process(
            transfer
        );

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recover(id) {

        return this.recovery
            .recoverTransfer(
                id
            );

    }

    /*
    ==========================================
    ROUTER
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

        const health = {};

        for (

            const chain of

            Object.keys(
                this.adapters
            )

        ) {

            health[chain] =

                await this.adapters[
                    chain
                ].health();

        }

        return health;

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    async metrics() {

        return this.monitoring
            .metrics();

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "BRIDGE",

            action,

            severity:
                "HIGH",

            metadata

        });

    }

}

module.exports =
    BXBridgeCore;
