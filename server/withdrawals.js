"use strict";

/*
==================================================
BXS NETWORK
WITHDRAWAL ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXWithdrawals extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.wallets = dependencies.wallets;
        this.bridge = dependencies.bridge;

        this.dailyLimit = 50000;
        this.maxSingleWithdrawal = 10000;

    }

    /*
    ==========================================
    CREATE WITHDRAWAL
    ==========================================
    */

    async create(payload) {

        await this.validate(payload);

        const withdrawal = {

            id: crypto.randomUUID(),

            userId:
                payload.userId,

            address:
                payload.address,

            asset:
                payload.asset,

            amount:
                Number(payload.amount),

            network:
                payload.network,

            fee:
                await this.calculateFee(
                    payload
                ),

            status:
                "PENDING",

            approvals:
                0,

            confirmations:
                0,

            riskScore:
                await this.riskScore(
                    payload
                ),

            createdAt:
                Date.now()

        };

        await this.db.withdrawals.insert(
            withdrawal
        );

        await this.auditLog(
            "WITHDRAWAL_CREATED",
            withdrawal
        );

        return withdrawal;

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(payload) {

        if (
            !payload.amount ||
            payload.amount <= 0
        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        if (
            payload.amount >
            this.maxSingleWithdrawal
        ) {

            throw new Error(
                "Withdrawal limit exceeded"
            );

        }

        if (
            !this.wallets.validateAddress(
                payload.address
            )
        ) {

            throw new Error(
                "Invalid destination"
            );

        }

        return true;

    }

    /*
    ==========================================
    APPROVAL
    ==========================================
    */

    async approve(id, adminId) {

        const withdrawal =
            await this.get(id);

        if (!withdrawal) {

            throw new Error(
                "Withdrawal not found"
            );

        }

        withdrawal.approvals += 1;

        await this.db.withdrawals.update(

            { id },

            {
                approvals:
                    withdrawal.approvals
            }

        );

        await this.auditLog(
            "WITHDRAWAL_APPROVED",
            {
                id,
                adminId
            }
        );

        return true;

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    async reject(id, reason) {

        await this.db.withdrawals.update(

            { id },

            {
                status:
                    "REJECTED",

                rejectedReason:
                    reason
            }

        );

        await this.auditLog(
            "WITHDRAWAL_REJECTED",
            {
                id,
                reason
            }
        );

        return true;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(id) {

        const withdrawal =
            await this.get(id);

        if (!withdrawal) {

            throw new Error(
                "Withdrawal not found"
            );

        }

        await this.db.withdrawals.update(

            { id },

            {
                status:
                    "PROCESSING"
            }

        );

        const bridgeTx =

            await this.bridge.transfer({

                asset:
                    withdrawal.asset,

                amount:
                    withdrawal.amount,

                recipient:
                    withdrawal.address,

                destinationChain:
                    withdrawal.network

            });

        await this.db.withdrawals.update(

            { id },

            {
                status:
                    "COMPLETED",

                bridgeTxId:
                    bridgeTx.id,

                completedAt:
                    Date.now()
            }

        );

        await this.auditLog(
            "WITHDRAWAL_COMPLETED",
            {
                id,
                bridgeTxId:
                    bridgeTx.id
            }
        );

        return true;

    }

    /*
    ==========================================
    FEES
    ==========================================
    */

    async calculateFee(payload) {

        const percentage =
            0.005;

        return (

            Number(payload.amount) *

            percentage

        );

    }

    /*
    ==========================================
    RISK SCORE
    ==========================================
    */

    async riskScore(payload) {

        let score = 0;

        if (
            payload.amount > 1000
        ) {

            score += 10;
        }

        if (
            payload.amount > 5000
        ) {

            score += 20;
        }

        return score;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return this.db.withdrawals.findOne(
            { id }
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.db.withdrawals.findMany();

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(userId) {

        return this.db.withdrawals.findMany(
            { userId }
        );

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recovery(id) {

        const withdrawal =
            await this.get(id);

        await this.auditLog(
            "WITHDRAWAL_RECOVERY",
            withdrawal
        );

        return withdrawal;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const withdrawals =
            await this.list();

        return {

            totalWithdrawals:
                withdrawals.length,

            pending:

                withdrawals.filter(

                    w =>
                        w.status ===
                        "PENDING"

                ).length,

            completed:

                withdrawals.filter(

                    w =>
                        w.status ===
                        "COMPLETED"

                ).length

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
                "WITHDRAWAL",

            action,

            severity:
                "HIGH",

            metadata

        });

    }

}

module.exports =
    BXWithdrawals;
