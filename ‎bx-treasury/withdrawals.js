"use strict";

/*
====================================================
BXS NETWORK
WITHDRAWALS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class WithdrawalsEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.requests =
            new Map();

        this.vault =
            options.vault;

        this.audit =
            options.audit;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(payload = {}) {

        const request = {

            id:
                crypto.randomUUID(),

            vaultId:
                payload.vaultId,

            recipient:
                payload.recipient,

            amount:
                String(
                    payload.amount
                ),

            reason:
                payload.reason ||
                "",

            priority:
                payload.priority ||
                "NORMAL",

            status:
                "PENDING",

            riskScore:
                0,

            approvals:
                0,

            executionAt:
                null,

            metadata:
                payload.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        await this.validate(
            request
        );

        request.riskScore =
            this.riskScore(
                request
            );

        request.executionAt =

            Date.now() +

            (
                this.config
                    ?.TREASURY
                    ?.TIMELOCK ||

                86400000
            );

        this.requests.set(
            request.id,
            request
        );

        this.emit(
            "withdrawal.requested",
            request
        );

        return request;

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(
        request
    ) {

        if (
            !request.vaultId
        ) {

            throw new Error(
                "Vault required"
            );

        }

        if (
            !request.recipient
        ) {

            throw new Error(
                "Recipient required"
            );

        }

        const amount =
            BigInt(
                request.amount
            );

        if (
            amount <= 0n
        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        const balance =
            BigInt(

                this.vault.balance(
                    request.vaultId
                )

            );

        if (
            amount > balance
        ) {

            throw new Error(
                "Insufficient vault balance"
            );

        }

        const limit = BigInt(

            this.config
                ?.TREASURY
                ?.DAILY_WITHDRAW_LIMIT ||

            "100000000000000"

        );

        if (
            amount > limit
        ) {

            throw new Error(
                "Daily limit exceeded"
            );

        }

        return true;

    }

    /*
    ==========================================
    RISK SCORE
    ==========================================
    */

    riskScore(
        request
    ) {

        let score = 0;

        const amount =
            BigInt(
                request.amount
            );

        const highRisk = BigInt(

            this.config
                ?.TREASURY
                ?.HIGH_RISK_AMOUNT ||

            "10000000000000"

        );

        if (
            amount >= highRisk
        ) {

            score += 50;
        }

        if (
            request.priority ===
            "HIGH"
        ) {

            score += 20;
        }

        return score;

    }

    /*
    ==========================================
    APPROVALS
    ==========================================
    */

    approve(
        requestId
    ) {

        const request =
            this.get(
                requestId
            );

        if (!request) {

            return false;
        }

        request.approvals++;

        request.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        requestId
    ) {

        return this.requests.get(
            requestId
        ) || null;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(
        requestId
    ) {

        const request =
            this.get(
                requestId
            );

        if (!request) {

            throw new Error(
                "Request not found"
            );

        }

        if (
            request.status !==
            "PENDING"
        ) {

            throw new Error(
                "Request closed"
            );

        }

        if (
            Date.now() <
            request.executionAt
        ) {

            throw new Error(
                "Timelock active"
            );

        }

        this.vault.withdraw(

            request.vaultId,

            request.amount

        );

        request.status =
            "EXECUTED";

        request.executedAt =
            Date.now();

        request.updatedAt =
            Date.now();

        if (this.audit) {

            await this.audit.record({

                type:
                    "WITHDRAWAL_EXECUTED",

                requestId,

                amount:
                    request.amount,

                recipient:
                    request.recipient,

                timestamp:
                    Date.now()

            });

        }

        this.emit(
            "withdrawal.executed",
            request
        );

        return request;

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    cancel(
        requestId,
        reason = ""
    ) {

        const request =
            this.get(
                requestId
            );

        if (!request) {

            return false;
        }

        request.status =
            "CANCELLED";

        request.cancelReason =
            reason;

        request.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.requests.values()

        );

    }

    pending() {

        return this.list()

            .filter(

                request =>

                    request.status ===
                    "PENDING"

            );

    }

    executed() {

        return this.list()

            .filter(

                request =>

                    request.status ===
                    "EXECUTED"

            );

    }

    cancelled() {

        return this.list()

            .filter(

                request =>

                    request.status ===
                    "CANCELLED"

            );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        let total = 0n;

        for (

            const request

            of

            this.executed()

        ) {

            total += BigInt(
                request.amount
            );

        }

        return {

            requests:
                this.requests.size,

            pending:
                this.pending().length,

            executed:
                this.executed().length,

            cancelled:
                this.cancelled().length,

            totalWithdrawn:
                total.toString()

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            requests:
                this.requests.size,

            pending:
                this.pending().length,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    WithdrawalsEngine;
