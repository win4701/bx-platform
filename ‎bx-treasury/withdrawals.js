
"use strict";

/*
====================================================
BXS NETWORK
WITHDRAWALS ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Validate withdrawal requests.
- Link withdrawals to Multisig proposals.
- Use Multisig proposal ID as withdrawal ID.
- Enforce approval and timelock requirements.
- Enforce daily withdrawal limits.
- Support optional persistent storage.
- Support audit logging.
- Prevent duplicate execution within one process.
- Expose health and statistics.

IMPORTANT:
- In-memory mode is not durable.
- Persistence support depends on the supplied adapter.
- This engine does not provide distributed locking.
- This engine does not verify cryptographic signatures.
- Vault and persistence operations are not automatically
  one atomic transaction.
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

const DEFAULTS = Object.freeze({
    DAILY_WITHDRAW_LIMIT: "100000000000000",
    HIGH_RISK_AMOUNT: "10000000000000",
    TIMELOCK: 86400000,
    PRIORITY: "NORMAL",
    CURRENCY: "BXS",
    MAX_REASON_LENGTH: 500,
    MAX_RECIPIENT_LENGTH: 256
});

const STATUS = Object.freeze({
    PENDING: "PENDING",
    EXECUTING: "EXECUTING",
    EXECUTED: "EXECUTED",
    CANCELLED: "CANCELLED",
    FAILED: "FAILED"
});

class WithdrawalError extends Error {
    constructor(message, code = "WITHDRAWAL_ERROR", details = null) {
        super(message);

        this.name = "WithdrawalError";
        this.code = code;
        this.details = details;

        Error.captureStackTrace?.(this, WithdrawalError);
    }
}

class WithdrawalsEngine extends EventEmitter {
    constructor(options = {}) {
        super();

        this.requests = new Map();
        this.dailyWithdrawals = new Map();

        this.vault = options.vault || null;
        this.multisig = options.multisig || null;
        this.audit = options.audit || null;
        this.persistence = options.persistence || null;
        this.validators = options.validators || null;

        this.config = options.config || {};

        this.executionLock = Promise.resolve();

        this.auditDegraded = false;
        this.persistenceDegraded = false;

        this.storageMode = this.persistence
            ? "PERSISTENCE_ADAPTER"
            : "IN_MEMORY_ONLY";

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
            } catch (_) {
                // Event listeners must not alter financial state.
            }
        }
    }

    _error(message, code, details) {
        return new WithdrawalError(message, code, details);
    }

    _getTreasuryConfig(key, fallback) {
        const treasuryConfig = this.config?.TREASURY || {};

        const value = treasuryConfig[key];

        return value === undefined || value === null
            ? fallback
            : value;
    }

    _getModuleConfig(key, fallback) {
        const value = this.config?.withdrawals?.[key];

        return value === undefined || value === null
            ? fallback
            : value;
    }

    _getDailyLimit() {
        const value = String(
            this._getTreasuryConfig(
                "DAILY_WITHDRAW_LIMIT",
                this._getModuleConfig(
                    "dailyLimit",
                    DEFAULTS.DAILY_WITHDRAW_LIMIT
                )
            )
        );

        if (!/^\d+$/.test(value)) {
            throw this._error(
                "Invalid daily withdrawal limit configuration",
                "INVALID_CONFIGURATION"
            );
        }

        return BigInt(value);
    }

    _getHighRiskAmount() {
        const value = String(
            this._getTreasuryConfig(
                "HIGH_RISK_AMOUNT",
                this._getModuleConfig(
                    "highRiskAmount",
                    DEFAULTS.HIGH_RISK_AMOUNT
                )
            )
        );

        if (!/^\d+$/.test(value)) {
            throw this._error(
                "Invalid high-risk amount configuration",
                "INVALID_CONFIGURATION"
            );
        }

        return BigInt(value);
    }

    _getTimelock() {
        const value = Number(
            this._getTreasuryConfig(
                "TIMELOCK",
                this._getModuleConfig(
                    "timelockMs",
                    DEFAULTS.TIMELOCK
                )
            )
        );

        if (!Number.isSafeInteger(value) || value < 0) {
            throw this._error(
                "Invalid withdrawal timelock configuration",
                "INVALID_CONFIGURATION"
            );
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
        if (
            !this.vault ||
            typeof this.vault.balance !== "function" ||
            typeof this.vault.withdraw !== "function"
        ) {
            throw this._error(
                "Withdrawals vault dependency is unavailable",
                "VAULT_UNAVAILABLE"
            );
        }

        if (
            !this.multisig ||
            typeof this.multisig.createProposal !== "function" ||
            typeof this.multisig.ready !== "function"
        ) {
            throw this._error(
                "Withdrawals Multisig dependency is unavailable",
                "MULTISIG_UNAVAILABLE"
            );
        }
    }

    _requireRunning() {
        if (!this.started) {
            throw this._error(
                "Withdrawals engine is not running",
                "ENGINE_NOT_RUNNING"
            );
        }
    }

    _validateAmount(amount) {
        const value = String(amount ?? "");

        if (!/^(0|[1-9]\d*)$/.test(value)) {
            throw this._error(
                "Invalid withdrawal amount",
                "INVALID_AMOUNT"
            );
        }

        if (BigInt(value) <= 0n) {
            throw this._error(
                "Withdrawal amount must be positive",
                "INVALID_AMOUNT"
            );
        }

        if (
            this.validators &&
            typeof this.validators.validateAmount === "function"
        ) {
            this.validators.validateAmount(value);
        }

        return value;
    }

    _validateIdentifier(value, fieldName) {
        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.length > 128
        ) {
            throw this._error(
                `${fieldName} is invalid`,
                "INVALID_IDENTIFIER"
            );
        }

        if (
            this.validators &&
            typeof this.validators.validateIdentifier === "function"
        ) {
            this.validators.validateIdentifier(value);
        }

        return value;
    }

    _validateRecipient(value) {
        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.length > DEFAULTS.MAX_RECIPIENT_LENGTH
        ) {
            throw this._error(
                "Invalid withdrawal recipient",
                "INVALID_RECIPIENT"
            );
        }

        if (
            this.validators &&
            typeof this.validators.validateAddress === "function"
        ) {
            this.validators.validateAddress(value);
        }

        return value.trim();
    }

    _validateMetadata(metadata) {
        if (
            metadata === null ||
            metadata === undefined
        ) {
            return {};
        }

        if (
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw this._error(
                "Withdrawal metadata must be an object",
                "INVALID_METADATA"
            );
        }

        if (
            this.validators &&
            typeof this.validators.validateMetadata === "function"
        ) {
            this.validators.validateMetadata(metadata);
        }

        try {
            const serialized = JSON.stringify(metadata);

            if (
                typeof serialized !== "string" ||
                Buffer.byteLength(serialized, "utf8") > 16384
            ) {
                throw new Error("Metadata too large");
            }

            return JSON.parse(serialized);
        } catch (error) {
            throw this._error(
                "Invalid withdrawal metadata",
                "INVALID_METADATA",
                { message: error.message }
            );
        }
    }

    _normalizeRequest(payload = {}) {
        const vaultId = this._validateIdentifier(
            payload.vaultId,
            "vaultId"
        );

        const recipient = this._validateRecipient(
            payload.recipient
        );

        const amount = this._validateAmount(
            payload.amount
        );

        const priority = String(
            payload.priority || DEFAULTS.PRIORITY
        ).toUpperCase();

        if (!["NORMAL", "HIGH"].includes(priority)) {
            throw this._error(
                "Invalid withdrawal priority",
                "INVALID_PRIORITY"
            );
        }

        const reason = String(payload.reason || "");

        if (reason.length > DEFAULTS.MAX_REASON_LENGTH) {
            throw this._error(
                "Withdrawal reason is too long",
                "INVALID_REASON"
            );
        }

        return {
            vaultId,
            recipient,
            amount,
            reason,
            priority,
            metadata: this._validateMetadata(payload.metadata)
        };
    }

    async _persistCreate(request) {
        if (!this.persistence) {
            return false;
        }

        if (
            typeof this.persistence.createWithdrawal !== "function"
        ) {
            throw this._error(
                "Persistence adapter does not support createWithdrawal()",
                "PERSISTENCE_METHOD_MISSING"
            );
        }

        try {
            await this.persistence.createWithdrawal(
                this._clone(request)
            );

            return true;
        } catch (error) {
            this.persistenceDegraded = true;

            throw this._error(
                "Failed to persist withdrawal request",
                "PERSISTENCE_CREATE_FAILED",
                { message: error.message }
            );
        }
    }

    async _persistUpdate(requestId, updates) {
        if (!this.persistence) {
            return false;
        }

        if (
            typeof this.persistence.updateWithdrawal !== "function"
        ) {
            throw this._error(
                "Persistence adapter does not support updateWithdrawal()",
                "PERSISTENCE_METHOD_MISSING"
            );
        }

        try {
            await this.persistence.updateWithdrawal(
                requestId,
                this._clone(updates)
            );

            return true;
        } catch (error) {
            this.persistenceDegraded = true;

            throw this._error(
                "Failed to update persisted withdrawal",
                "PERSISTENCE_UPDATE_FAILED",
                { message: error.message }
            );
        }
    }

    async _persistGet(requestId) {
        if (!this.persistence) {
            return null;
        }

        if (
            typeof this.persistence.getWithdrawal !== "function"
        ) {
            throw this._error(
                "Persistence adapter does not support getWithdrawal()",
                "PERSISTENCE_METHOD_MISSING"
            );
        }

        try {
            return await this.persistence.getWithdrawal(requestId);
        } catch (error) {
            this.persistenceDegraded = true;

            throw this._error(
                "Failed to load persisted withdrawal",
                "PERSISTENCE_READ_FAILED",
                { message: error.message }
            );
        }
    }

    async _recordAudit(event) {
        if (!this.audit) {
            this.auditDegraded = true;

            throw this._error(
                "Audit service is unavailable",
                "AUDIT_UNAVAILABLE"
            );
        }

        const recordMethod =
            typeof this.audit.record === "function"
                ? this.audit.record.bind(this.audit)
                : typeof this.audit.appendAudit === "function"
                    ? this.audit.appendAudit.bind(this.audit)
                    : null;

        if (!recordMethod) {
            this.auditDegraded = true;

            throw this._error(
                "Audit service does not expose a supported method",
                "AUDIT_METHOD_MISSING"
            );
        }

        try {
            await recordMethod(event);

            this.auditDegraded = false;
        } catch (error) {
            this.auditDegraded = true;

            throw this._error(
                "Audit recording failed",
                "AUDIT_RECORD_FAILED",
                { message: error.message }
            );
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

        const result = this.health();

        this._emitSafe("withdrawals.started", result);

        return result;
    }

    stop() {
        this.started = false;

        this._emitSafe("withdrawals.stopped", {
            timestamp: Date.now()
        });

        return true;
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(payload = {}) {
        this._requireDependencies();

        const request = this._normalizeRequest(payload);

        const amount = BigInt(request.amount);

        const balance = BigInt(
            this.vault.balance(request.vaultId)
        );

        if (amount > balance) {
            throw this._error(
                "Insufficient vault balance",
                "INSUFFICIENT_BALANCE"
            );
        }

        if (amount > this._getDailyLimit()) {
            throw this._error(
                "Withdrawal amount exceeds the daily limit",
                "DAILY_LIMIT_EXCEEDED"
            );
        }

        return true;
    }

    /*
    ==========================================
    RISK SCORE
    ==========================================
    */

    riskScore(request) {
        const amount = BigInt(request.amount);

        let score = 0;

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
    REQUEST
    ==========================================
    */

    async request(payload = {}) {
        this._requireRunning();
        this._requireDependencies();

        const normalized = this._normalizeRequest(payload);

        await this.validate(normalized);

        const now = Date.now();

        const executionAt = now + this._getTimelock();

        if (!Number.isSafeInteger(executionAt)) {
            throw this._error(
                "Invalid withdrawal execution timestamp",
                "INVALID_TIMELOCK"
            );
        }

        const riskScore = this.riskScore(normalized);

        /*
         * Multisig proposal ID is the withdrawal ID.
         */

        const proposal = await this.multisig.createProposal({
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
            throw this._error(
                "Multisig proposal creation failed",
                "PROPOSAL_CREATION_FAILED"
            );
        }

        if (this.requests.has(proposal.id)) {
            throw this._error(
                "Duplicate withdrawal proposal ID",
                "DUPLICATE_REQUEST"
            );
        }

        const request = {
            id: proposal.id,

            vaultId: normalized.vaultId,
            recipient: normalized.recipient,
            amount: normalized.amount,

            reason: normalized.reason,
            priority: normalized.priority,

            currency: this._getModuleConfig(
                "currency",
                DEFAULTS.CURRENCY
            ),

            status: STATUS.PENDING,

            riskScore,
            executionAt,

            metadata: normalized.metadata,

            createdAt: now,
            updatedAt: now,

            executedAt: null,
            cancelledAt: null,

            cancelReason: null,
            failureReason: null
        };

        /*
         * Persist before exposing the request in memory.
         */

        try {
            await this._persistCreate(request);
        } catch (error) {
            /*
             * Best-effort compensation.
             * A failed cancellation must be investigated manually.
             */

            if (
                this.multisig &&
                typeof this.multisig.cancel === "function"
            ) {
                try {
                    await this.multisig.cancel(proposal.id);
                } catch (_) {
                    this._emitSafe(
                        "withdrawal.compensation_failed",
                        { requestId: proposal.id }
                    );
                }
            }

            throw error;
        }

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
    APPROVAL
    ==========================================
    */

    approve(requestId, signer) {
        this._requireRunning();

        const request = this.requests.get(requestId);

        if (!request || request.status !== STATUS.PENDING) {
            return false;
        }

        if (
            !this.multisig ||
            typeof this.multisig.approve !== "function"
        ) {
            throw this._error(
                "Multisig approval method unavailable",
                "MULTISIG_METHOD_MISSING"
            );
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

    async getAsync(requestId) {
        const inMemory = this.get(requestId);

        if (inMemory) {
            return inMemory;
        }

        const persisted = await this._persistGet(requestId);

        return persisted
            ? this._clone(persisted)
            : null;
    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(requestId) {
        this._requireRunning();

        return this._exclusive(async () => {
            this._requireDependencies();

            const request = this.requests.get(requestId);

            if (!request) {
                const persisted = await this._persistGet(requestId);

                if (persisted) {
                    throw this._error(
                        "Withdrawal exists in persistence but is not loaded into memory. Recovery is required before execution.",
                        "WITHDRAWAL_RECOVERY_REQUIRED"
                    );
                }

                throw this._error(
                    "Withdrawal request not found",
                    "WITHDRAWAL_NOT_FOUND"
                );
            }

            if (request.status !== STATUS.PENDING) {
                throw this._error(
                    "Withdrawal request is not pending",
                    "INVALID_WITHDRAWAL_STATUS"
                );
            }

            if (!this.multisig.ready(requestId)) {
                throw this._error(
                    "Multisig approval threshold not reached",
                    "APPROVALS_REQUIRED"
                );
            }

            const now = Date.now();

            if (now < request.executionAt) {
                throw this._error(
                    "Withdrawal timelock is active",
                    "TIMELOCK_ACTIVE"
                );
            }

            const amount = BigInt(request.amount);

            const balance = BigInt(
                this.vault.balance(request.vaultId)
            );

            if (amount > balance) {
                throw this._error(
                    "Insufficient vault balance at execution",
                    "INSUFFICIENT_BALANCE"
                );
            }

            const day = this._getUtcDay(now);

            const dailyWithdrawn = this._getDailyWithdrawn(day);

            if (
                dailyWithdrawn + amount >
                this._getDailyLimit()
            ) {
                throw this._error(
                    "Daily withdrawal limit exceeded",
                    "DAILY_LIMIT_EXCEEDED"
                );
            }

            /*
             * Persist EXECUTING before touching the vault.
             * If the process stops during execution, recovery
             * must reconcile the vault before retrying.
             */

            const executingAt = Date.now();

            request.status = STATUS.EXECUTING;
            request.updatedAt = executingAt;

            try {
                await this._persistUpdate(
                    requestId,
                    {
                        status: STATUS.EXECUTING,
                        updatedAt: executingAt
                    }
                );
            } catch (error) {
                request.status = STATUS.PENDING;

                throw error;
            }

            /*
             * Withdraw from vault.
             *
             * This operation is not automatically atomic with
             * persistence or audit. Use an idempotent vault
             * operation adapter for financial production use.
             */

            try {
                await this.vault.withdraw(
                    request.vaultId,
                    request.amount
                );
            } catch (error) {
                request.status = STATUS.FAILED;
                request.failureReason = error.message;
                request.updatedAt = Date.now();

                try {
                    await this._persistUpdate(
                        requestId,
                        {
                            status: STATUS.FAILED,
                            failureReason: request.failureReason,
                            updatedAt: request.updatedAt
                        }
                    );
                } catch (_) {
                    this.persistenceDegraded = true;
                }

                this._emitSafe(
                    "withdrawal.execution_failed",
                    {
                        requestId,
                        message: error.message
                    }
                );

                throw this._error(
                    "Vault withdrawal failed",
                    "VAULT_WITHDRAW_FAILED",
                    { message: error.message }
                );
            }

            /*
             * Once the vault has been debited, never return
             * the request to PENDING automatically.
             */

            const executedAt = Date.now();

            request.status = STATUS.EXECUTED;
            request.executedAt = executedAt;
            request.updatedAt = executedAt;

            this._recordDailyWithdrawal(
                amount,
                executedAt
            );

            try {
                await this._persistUpdate(
                    requestId,
                    {
                        status: STATUS.EXECUTED,
                        executedAt,
                        updatedAt: executedAt
                    }
                );
            } catch (error) {
                this.persistenceDegraded = true;

                this._emitSafe(
                    "withdrawal.persistence_failed",
                    {
                        requestId,
                        status: STATUS.EXECUTED,
                        message: error.message
                    }
                );

                /*
                 * Keep EXECUTED in memory.
                 * Do not retry the vault withdrawal.
                 */
            }

            /*
             * Audit after the financial state change.
             */

            try {
                await this._recordAudit({
                    type: "WITHDRAWAL_EXECUTED",
                    action: "WITHDRAWAL_EXECUTED",

                    requestId: request.id,
                    vaultId: request.vaultId,

                    amount: request.amount,
                    currency: request.currency,

                    recipient: request.recipient,

                    timestamp: executedAt
                });
            } catch (error) {
                this.auditDegraded = true;

                this._emitSafe(
                    "withdrawal.audit_failed",
                    {
                        requestId: request.id,
                        status: STATUS.EXECUTED,
                        message: error.message
                    }
                );

                throw this._error(
                    "Withdrawal executed, but audit recording failed. Do not retry this withdrawal.",
                    "EXECUTED_AUDIT_FAILED",
                    {
                        requestId: request.id,
                        executedAt
                    }
                );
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

    async cancel(requestId, reason = "") {
        this._requireRunning();

        return this._exclusive(async () => {
            const request = this.requests.get(requestId);

            if (!request) {
                return false;
            }

            if (request.status !== STATUS.PENDING) {
                throw this._error(
                    "Only pending withdrawals can be cancelled",
                    "INVALID_WITHDRAWAL_STATUS"
                );
            }

            /*
             * Cancel the Multisig proposal first.
             * Do not change local status if cancellation fails.
             */

            if (
                this.multisig &&
                typeof this.multisig.cancel === "function"
            ) {
                const result = await this.multisig.cancel(requestId);

                if (result === false) {
                    throw this._error(
                        "Multisig proposal cancellation failed",
                        "MULTISIG_CANCEL_FAILED"
                    );
                }
            }

            const now = Date.now();

            const updates = {
                status: STATUS.CANCELLED,
                cancelReason: String(reason).slice(
                    0,
                    DEFAULTS.MAX_REASON_LENGTH
                ),
                cancelledAt: now,
                updatedAt: now
            };

            await this._persistUpdate(
                requestId,
                updates
            );

            Object.assign(request, updates);

            this._emitSafe(
                "withdrawal.cancelled",
                this._clone(request)
            );

            return true;
        });
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list(options = {}) {
        let requests = Array.from(
            this.requests.values(),
            request => this._clone(request)
        );

        if (options.status) {
            requests = requests.filter(
                request => request.status === options.status
            );
        }

        if (options.vaultId) {
            requests = requests.filter(
                request => request.vaultId === options.vaultId
            );
        }

        requests.sort(
            (a, b) => b.createdAt - a.createdAt
        );

        const offset = Math.max(
            0,
            Number(options.offset) || 0
        );

        const limit = Math.min(
            1000,
            Math.max(1, Number(options.limit) || 100)
        );

        return requests.slice(
            offset,
            offset + limit
        );
    }

    pending() {
        return this.list({
            status: STATUS.PENDING,
            limit: 1000
        });
    }

    executing() {
        return this.list({
            status: STATUS.EXECUTING,
            limit: 1000
        });
    }

    executed() {
        return this.list({
            status: STATUS.EXECUTED,
            limit: 1000
        });
    }

    cancelled() {
        return this.list({
            status: STATUS.CANCELLED,
            limit: 1000
        });
    }

    failed() {
        return this.list({
            status: STATUS.FAILED,
            limit: 1000
        });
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
            executing: this.executing().length,
            executed: this.executed().length,
            cancelled: this.cancelled().length,
            failed: this.failed().length,

            totalWithdrawn: totalWithdrawn.toString(),

            dailyWithdrawn:
                this._getDailyWithdrawn().toString(),

            dailyLimit:
                this._getDailyLimit().toString(),

            storageMode: this.storageMode,

            durable: false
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

        const persistenceReady = Boolean(
            this.persistence &&
            typeof this.persistence.createWithdrawal === "function" &&
            typeof this.persistence.getWithdrawal === "function" &&
            typeof this.persistence.updateWithdrawal === "function"
        );

        return {
            online: this.started,

            dependenciesReady,

            storageMode: this.storageMode,

            persistenceConfigured: Boolean(this.persistence),
            persistenceReady,
            persistenceDegraded: this.persistenceDegraded,

            durable: false,

            auditConfigured: Boolean(this.audit),
            auditDegraded: this.auditDegraded,

            requests: this.requests.size,
            pending: this.pending().length,
            executing: this.executing().length,

            timestamp: Date.now()
        };
    }
}

WithdrawalsEngine.VERSION = "4.2.0";
WithdrawalsEngine.STATUS = STATUS;
WithdrawalsEngine.WithdrawalError = WithdrawalError;

module.exports = WithdrawalsEngine;
