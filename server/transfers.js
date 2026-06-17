"use strict";

/*
==================================================
BXS NETWORK
TRANSFER ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXTransfers extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.wallets = dependencies.wallets;
        this.bridge = dependencies.bridge;
        this.assets = dependencies.assets;

        this.maxTransferAmount = 100000;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(payload) {

        await this.validate(payload);

        const transfer = {

            id: crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                Number(payload.amount),

            sender:
                payload.sender,

            recipient:
                payload.recipient,

            network:
                payload.network || "BXS",

            type:
                payload.type || "INTERNAL",

            fee:
                await this.calculateFee(
                    payload
                ),

            status:
                "PENDING",

            confirmations: 0,

            createdAt:
                Date.now()

        };

        await this.db.transfers.insert(
            transfer
        );

        await this.auditLog(
            "TRANSFER_CREATED",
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

        if (
            payload.amount <= 0
        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        if (
            payload.amount >
            this.maxTransferAmount
        ) {

            throw new Error(
                "Transfer limit exceeded"
            );

        }

        if (
            !this.wallets.validateAddress(
                payload.sender
            )
        ) {

            throw new Error(
                "Invalid sender"
            );

        }

        if (
            !this.wallets.validateAddress(
                payload.recipient
            )
        ) {

            throw new Error(
                "Invalid recipient"
            );

        }

        return true;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(id) {

        const transfer =
            await this.get(id);

        if (!transfer) {

            throw new Error(
                "Transfer not found"
            );

        }

        await this.db.transfers.update(

            { id },

            {
                status:
                    "PROCESSING"
            }

        );

        await this.db.wallet_balances.debit({

            address:
                transfer.sender,

            asset:
                transfer.asset,

            amount:
                transfer.amount

        });

        await this.db.wallet_balances.credit({

            address:
                transfer.recipient,

            asset:
                transfer.asset,

            amount:
                transfer.amount

        });

        await this.db.transfers.update(

            { id },

            {
                status:
                    "COMPLETED",

                completedAt:
                    Date.now()
            }

        );

        await this.auditLog(
            "TRANSFER_COMPLETED",
            transfer
        );

        return true;

    }

    /*
    ==========================================
    CROSS CHAIN
    ==========================================
    */

    async crossChain(payload) {

        const transfer =
            await this.create({

                ...payload,

                type:
                    "CROSS_CHAIN"

            });

        await this.bridge.transfer({

            asset:
                payload.asset,

            amount:
                payload.amount,

            sender:
                payload.sender,

            recipient:
                payload.recipient,

            destinationChain:
                payload.destinationChain

        });

        await this.auditLog(
            "TRANSFER_CROSS_CHAIN",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    BATCH
    ==========================================
    */

    async batch(items = []) {

        const results = [];

        for (const item of items) {

            const transfer =
                await this.create(item);

            results.push(
                transfer
            );

        }

        await this.auditLog(
            "TRANSFER_BATCH",
            {
                count:
                    results.length
            }
        );

        return results;

    }

    /*
    ==========================================
    FEES
    ==========================================
    */

    async calculateFee(payload) {

        const rate = 0.001;

        return (

            Number(payload.amount) *

            rate

        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async updateStatus(
        id,
        status
    ) {

        await this.db.transfers.update(

            { id },

            { status }

        );

        await this.auditLog(
            "TRANSFER_STATUS_UPDATED",
            {
                id,
                status
            }
        );

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return this.db.transfers.findOne(
            { id }
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.db.transfers.findMany();

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.db.transfers.findMany({

            $or: [

                {
                    sender:
                        address
                },

                {
                    recipient:
                        address
                }

            ]

        });

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recovery(id) {

        const transfer =
            await this.get(id);

        await this.auditLog(
            "TRANSFER_RECOVERY",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const transfers =
            await this.list();

        return {

            totalTransfers:
                transfers.length,

            pending:

                transfers.filter(

                    t =>
                        t.status ===
                        "PENDING"

                ).length,

            completed:

                transfers.filter(

                    t =>
                        t.status ===
                        "COMPLETED"

                ).length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const stats =
            await this.statistics();

        return {

            online: true,

            transfers:
                stats.totalTransfers,

            timestamp:
                Date.now()

        };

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
                "TRANSFER",

            action,

            severity:
                "MEDIUM",

            metadata

        });

    }

}

module.exports = BXTransfers;
