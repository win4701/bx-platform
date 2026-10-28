"use strict";

/*
====================================================
BXS NETWORK
WITHDRAWALS ENGINE
Version: 3.1.0
====================================================

Responsibilities:
- Validate withdrawal requests.
- Link each withdrawal to a Multisig proposal.
- Use the Multisig proposal ID as the withdrawal ID.
- Enforce approval and timelock requirements.
- Enforce daily withdrawal limits at execution time.
- Audit executed withdrawals.
- Prevent duplicate execution inside one process.

IMPORTANT:
- This engine is in-memory only.
- It is NOT production custody infrastructure.
- It does NOT provide durable storage or distributed locking.
====================================================
*/

const EventEmitter = require("events");

class WithdrawalsEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.requests = new Map();

        this.vault = options.vault || null;
        this.multisig = options.multisig || null;
        this.audit = options.audit || null;

        this.config = options.config || {};

        this.dailyWithdrawals = new Map();

        this.executionLock = Promise.resolve();

        this.auditDegraded = false;

        this.storageMode = "IN_MEMORY_ONLY";

        this.started = false;
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    _clone(value) {
        if (value === null || value === undefined) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _emitSafe(event, payload) {
        for (const listener of this.rawListeners(event)) {
            try {
                listener.call(this, payload);
            } catch (error) {
                // Listener failures must not undo financial state.
            }
        }
    }

    _getTreasuryConfig(key, fallback) {
        const value = this.config?.TREASURY?.[key];

        return value === undefined || value === null
            ? fallback
            : value;
    }

    _getDailyLimit() {
        const value = String(
            this._getTreasuryConfig(
                "DAILY_WITHDRAW_LIMIT",
                "100000000000000"
            )
        );

        if (!/^\d+$/.test(value)) {
            throw new Error("Invalid daily withdrawal limit configuration");
        }

        return BigInt(value);
    }

    _getHighRiskAmount() {
        const value = String(
            this._getTreasuryConfig(
                "HIGH_RISK_AMOUNT",
                "10000000000000"
            )
        );

        if (!/^\d+$/.test(value)) {
            throw new Error("Invalid high-risk amount configuration");
        }

        return BigInt(value);
    }

    _getTimelock() {
        const value = Number(
            this._getTreasuryConfig(
                "TIMELOCK",
                86400000
            )
        );

        if (!Number.isSafeInteger(value) || value < 0) {
            throw new Error("Invalid withdrawal timelock configuration");
        }

        return value;
    }

    _getUtcDay(timestamp = Date.now()) {
        return new Date(timestamp).toISOString().slice(0, 10);
    }

    _getDailyWithdrawn(day = this._getUtcDay()) {
        return this.dailyWithdrawals.get(day) || 0n;
    }

    _recordDailyWithdrawal(amount, timestamp = Date.now()) {
        const day = this._getUtcDay(timestamp);

        const current = this._getDailyWithdrawn(day);

        this.dailyWithdrawals.set(
            day,
            current + BigInt(amount)
        );
    }

    async _exclusive(task) {
        const previous = this.executionLock;

        let release;

        this.executionLock = new Promise(resolve => {
            release = resolve;
        });

        await previous;

        try {
            return await task();
        } finally {
            release();
        }
    }

    _requireDependencies() {
        if (!this.vault || typeof this.vault.balance !== "function") {
            throw new Error("Withdrawals vault dependency is unavailable");
        }

        if (typeof this.vault.withdraw !== "function") {
            throw new Error("Vault withdraw method is unavailable");
        }

        if (
            !this.multisig ||
            typeof this.multisig.createProposal !== "function" ||
            typeof this.multisig.ready !== "function"
        ) {
            throw new Error("Withdrawals Multisig dependency is unavailable");
        }
    }

    /*
    ==========================================
    START / STOP
    ==========================================
    */

    start() {
        this._requireDependencies();

        this.started = true;

        return this.health();
    }

    stop() {
        this.started = false;

        return true;
    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(payload = {}) {
        this._requireDependencies();

        const normalized = {
            vaultId: payload.vaultId,
            recipient: payload.recipient,
            amount: String(payload.amount ?? ""),
            reason: String(payload.reason || ""),
            priority: String(payload.priority || "NORMAL").toUpperCase(),
            metadata: this._clone(payload.metadata || {})
        };

        await this.validate(normalized);

        const riskScore = this.riskScore(normalized);

        const now = Date.now();

        const executionAt = now + this._getTimelock();

        /*
         * The Multisig proposal ID becomes the withdrawal ID.
         * This is required by treasury.js, which calls:
         *
         * multisig.approve(requestId, signer)
         * multisig.ready(requestId)
         */

        const proposal = this.multisig.createProposal({
            type: "WITHDRAWAL",
            action: "WITHDRAW",
            amount: normalized.amount,
            target: normalized.recipient,

            metadata: {
                vaultId: normalized.vaultId,
                recipient: normalized.recipient,
                reason: normalized.reason,
                priority: normalized.priority,
                riskScore,
                executionAt,
                withdrawalMetadata: normalized.metadata
            }
        });

        if (!proposal || !proposal.id) {
            throw new Error("Multisig proposal creation failed");
        }

        if (this.requests.has(proposal.id)) {
            throw new Error("Duplicate withdrawal proposal ID");
        }

        const request = {
            id: proposal.id,

            vaultId: normalized.vaultId,
            recipient: normalized.recipient,
            amount: normalized.amount,

            reason: normalized.reason,
            priority: normalized.priority,

            status: "PENDING",

            riskScore,

            executionAt,

            metadata: normalized.metadata,

            createdAt: now,
            updatedAt: now,

            executedAt: null,
            cancelledAt: null,

            cancelReason: null
        };

        this.requests.set(
            request.id,
            request
        );

        this._emitSafe(
            "withdrawal.requested",
            this._clone(request)
        );

        return this._clone(request);
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(request) {
        this._requireDependencies();

        if (!request || !request.vaultId) {
            throw new Error("Vault required");
        }

        if (
            typeof request.recipient !== "string" ||
            !request.recipient.trim()
        ) {
            throw new Error("Recipient required");
        }

        if (!/^\d+$/.test(String(request.amount))) {
            throw new Error("Invalid withdrawal amount");
        }

        const amount = BigInt(request.amount);

        if (amount <= 0n) {
            throw new Error("Withdrawal amount must be positive");
        }

        if (
            request.priority !== "NORMAL" &&
            request.priority !== "HIGH"
        ) {
            throw new Error("Invalid withdrawal priority");
        }

        const balance = BigInt(
            this.vault.balance(request.vaultId)
        );

        if (amount > balance) {
            throw new Error("Insufficient vault balance");
        }

        const dailyLimit = this._getDailyLimit();

        if (amount > dailyLimit) {
            throw new Error("Daily withdrawal limit exceeded");
        }

        return true;
    }

    /*
    ==========================================
    RISK SCORE
    ==========================================
    */

    riskScore(request) {
        let score = 0;

        const amount = BigInt(request.amount);

        if (amount >= this._getHighRiskAmount()) {
            score += 50;
        }

        if (request.priority === "HIGH") {
            score += 20;
        }

        return score;
    }

    /*
    ==========================================
    APPROVAL COMPATIBILITY
    ==========================================
    */

    approve(requestId, signer) {
        const request = this.get(requestId);

        if (!request || request.status !== "PENDING") {
            return false;
        }

        if (
            !this.multisig ||
            typeof this.multisig.approve !== "function"
        ) {
            throw new Error("Multisig approval method unavailable");
        }

        return this.multisig.approve(
            requestId,
            signer
        );
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(requestId) {
        const request = this.requests.get(requestId);

        return request
            ? this._clone(request)
            : null;
    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(requestId) {
        return this._exclusive(async () => {
            this._requireDependencies();

            const request = this.requests.get(requestId);

            if (!request) {
                throw new Error("Withdrawal request not found");
            }

            if (request.status !== "PENDING") {
                throw new Error("Withdrawal request is not pending");
            }

            /*
             * Fail closed if the Multisig threshold is not reached.
             */

            if (!this.multisig.ready(requestId)) {
                throw new Error("Multisig approval threshold not reached");
            }

            if (Date.now() < request.executionAt) {
                throw new Error("Withdrawal timelock is active");
            }

            /*
             * Recheck vault balance immediately before execution.
             */

            const balance = BigInt(
                this.vault.balance(request.vaultId)
            );

            const amount = BigInt(request.amount);

            if (amount > balance) {
                throw new Error("Insufficient vault balance at execution");
            }

            /*
             * Enforce the actual UTC daily total at execution time.
             * This avoids treating the per-request check as the daily check.
             */

            const day = this._getUtcDay();

            const dailyWithdrawn = this._getDailyWithdrawn(day);

            if (dailyWithdrawn + amount > this._getDailyLimit()) {
                throw new Error("Daily withdrawal limit exceeded");
            }

            /*
             * Withdraw from the vault.
             */

            await this.vault.withdraw(
                request.vaultId,
                request.amount
            );

            const executedAt = Date.now();

            request.status = "EXECUTED";
            request.executedAt = executedAt;
            request.updatedAt = executedAt;

            this._recordDailyWithdrawal(
                amount,
                executedAt
            );

            /*
             * Audit after recording execution.
             * If audit fails, execution remains recorded to prevent
             * an unsafe duplicate withdrawal attempt.
             */

            if (this.audit && typeof this.audit.record === "function") {
                try {
                    await this.audit.record({
                        type: "WITHDRAWAL_EXECUTED",
                        requestId: request.id,
                        vaultId: request.vaultId,
                        amount: request.amount,
                        recipient: request.recipient,
                        timestamp: executedAt
                    });
                } catch (error) {
                    this.auditDegraded = true;

                    this._emitSafe(
                        "withdrawal.audit_failed",
                        {
                            requestId: request.id,
                            message: error.message
                        }
                    );

                    throw new Error(
                        "Withdrawal executed, but audit recording failed"
                    );
                }
            } else {
                this.auditDegraded = true;
            }

            this._emitSafe(
                "withdrawal.executed",
                this._clone(request)
            );

            return this._clone(request);
        });
    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    cancel(requestId, reason = "") {
        const request = this.requests.get(requestId);

        if (!request) {
            return false;
        }

        if (request.status !== "PENDING") {
            throw new Error("Only pending withdrawals can be cancelled");
        }

        if (
            this.multisig &&
            typeof this.multisig.cancel === "function"
        ) {
            this.multisig.cancel(requestId);
        }

        const now = Date.now();

        request.status = "CANCELLED";
        request.cancelReason = String(reason);
        request.cancelledAt = now;
        request.updatedAt = now;

        this._emitSafe(
            "withdrawal.cancelled",
            this._clone(request)
        );

        return true;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(
            this.requests.values(),
            request => this._clone(request)
        );
    }

    pending() {
        return this.list().filter(
            request => request.status === "PENDING"
        );
    }

    executed() {
        return this.list().filter(
            request => request.status === "EXECUTED"
        );
    }

    cancelled() {
        return this.list().filter(
            request => request.status === "CANCELLED"
        );
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        let totalWithdrawn = 0n;

        for (const request of this.executed()) {
            totalWithdrawn += BigInt(request.amount);
        }

        return {
            requests: this.requests.size,

            pending: this.pending().length,

            executed: this.executed().length,

            cancelled: this.cancelled().length,

            totalWithdrawn: totalWithdrawn.toString(),

            dailyWithdrawn: this._getDailyWithdrawn().toString(),

            dailyLimit: this._getDailyLimit().toString()
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        const dependenciesReady = Boolean(
            this.vault &&
            typeof this.vault.balance === "function" &&
            typeof this.vault.withdraw === "function" &&
            this.multisig &&
            typeof this.multisig.ready === "function"
        );

        return {
            online: this.started,

            dependenciesReady,

            storageMode: this.storageMode,

            durable: false,

            auditDegraded: this.auditDegraded,

            requests: this.requests.size,

            pending: this.pending().length,

            timestamp: Date.now()
        };
    }
}

module.exports = WithdrawalsEngine;
