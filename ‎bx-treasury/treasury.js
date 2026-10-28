"use strict";

/*
====================================================
BXS NETWORK
TREASURY ENGINE
Version: 3.0.0
====================================================

Treasury orchestration engine.

Security principles:
- Fail-closed operation.
- Dependency validation.
- Audit before and after sensitive operations.
- In-process operation locking.
- Emergency lock.
- Withdrawal approval verification.
- No silent recovery after uncertain settlement.

IMPORTANT:
This orchestration layer does not itself provide:
- Durable transactional storage.
- Distributed locking.
- Blockchain settlement finality.
- Private-key custody.
- Independent audit guarantees.

Production custody requires these capabilities
in the underlying engines and infrastructure.
*/

const EventEmitter = require("events");

class TreasuryEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        const required = [
            "state",
            "vault",
            "reserve",
            "multisig",
            "withdrawals",
            "audit"
        ];

        for (const name of required) {

            if (!options[name]) {

                throw new TypeError(
                    `Treasury dependency required: ${name}`
                );

            }

        }

        this.state = options.state;
        this.vault = options.vault;
        this.reserve = options.reserve;
        this.multisig = options.multisig;
        this.withdrawals = options.withdrawals;
        this.audit = options.audit;

        this.config = options.config || {};

        this.running = false;
        this.emergencyLocked = false;

        this.storageMode = "UNVERIFIED";

        this.operations = new Set();

        this.createdAt = Date.now();

        this._validateDependencies();

    }

    /*
    ==========================================
    DEPENDENCY VALIDATION
    ==========================================
    */

    _validateDependencies() {

        const methods = {

            state: [
                "totalBalance",
                "allocate",
                "statistics"
            ],

            vault: [
                "balance",
                "createVault",
                "freeze",
                "unfreeze",
                "list",
                "statistics"
            ],

            reserve: [
                "allocate",
                "release",
                "balance",
                "statistics"
            ],

            multisig: [
                "approve",
                "ready",
                "statistics"
            ],

            withdrawals: [
                "request",
                "execute",
                "statistics"
            ],

            audit: [
                "record",
                "search"
            ]

        };

        for (const [dependency, names] of Object.entries(methods)) {

            for (const name of names) {

                if (
                    typeof this[dependency][name] !== "function"
                ) {

                    throw new TypeError(
                        `Invalid dependency: ${dependency}.${name}()`
                    );

                }

            }

        }

    }

    /*
    ==========================================
    SECURITY GUARDS
    ==========================================
    */

    _assertRunning() {

        if (!this.running) {

            throw new Error(
                "Treasury is not running"
            );

        }

    }

    _assertOperational() {

        this._assertRunning();

        if (this.emergencyLocked) {

            throw new Error(
                "Treasury is emergency locked"
            );

        }

    }

    _assertUnlocked() {

        if (this.emergencyLocked) {

            throw new Error(
                "Treasury is emergency locked"
            );

        }

    }

    /*
    ==========================================
    OPERATION LOCK
    ==========================================
    */

    async _exclusive(key, operation) {

        if (this.operations.has(key)) {

            throw new Error(
                "Conflicting Treasury operation"
            );

        }

        this.operations.add(key);

        try {

            return await operation();

        } finally {

            this.operations.delete(key);

        }

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async _audit(event) {

        try {

            return await this.audit.record({

                actor: "SYSTEM",

                ...event,

                timestamp: Date.now()

            });

        } catch (error) {

            /*
            An audit failure during a financial operation
            makes the operation state uncertain.
            Lock Treasury rather than continue.
            */

            this.emergencyLocked = true;

            this.emit(
                "treasury.audit.failure",
                {
                    message: error.message
                }
            );

            throw new Error(
                "Treasury audit failure: operations locked"
            );

        }

    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    async start() {

        if (this.running) {

            return true;

        }

        if (this.emergencyLocked) {

            throw new Error(
                "Treasury cannot start while emergency locked"
            );

        }

        await this._audit({

            type: "TREASURY_STARTED",

            metadata: {
                version: "3.0.0"
            }

        });

        this.running = true;

        this.emit(
            "treasury.started"
        );

        return true;

    }

    async stop() {

        if (!this.running) {

            return true;

        }

        await this._audit({

            type: "TREASURY_STOPPED"

        });

        this.running = false;

        this.emit(
            "treasury.stopped"
        );

        return true;

    }

    /*
    ==========================================
    BALANCES
    ==========================================
    */

    async totalBalance() {

        this._assertRunning();

        return this.state.totalBalance();

    }

    async vaultBalance(vaultId) {

        this._assertRunning();

        return this.vault.balance(
            vaultId
        );

    }

    /*
    ==========================================
    ALLOCATIONS
    ==========================================
    */

    async allocate(
        allocation,
        amount,
        metadata = {}
    ) {

        this._assertOperational();

        return this._exclusive(
            `allocation:${allocation}`,
            async () => {

                await this._audit({

                    type: "TREASURY_ALLOCATION_REQUESTED",

                    allocation,

                    amount: String(amount),

                    metadata

                });

                const result = await this.state.allocate(

                    allocation,

                    amount,

                    metadata

                );

                await this._audit({

                    type: "TREASURY_ALLOCATION_COMPLETED",

                    allocation,

                    amount: String(amount)

                });

                this.emit(
                    "treasury.allocation",
                    {
                        allocation,
                        amount: String(amount)
                    }
                );

                return result;

            }
        );

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    async createReserve(
        name,
        amount
    ) {

        this._assertOperational();

        return this._exclusive(
            `reserve:${name}`,
            async () => {

                await this._audit({

                    type: "RESERVE_ALLOCATION_REQUESTED",

                    name,

                    amount: String(amount)

                });

                const result = await this.reserve.allocate(

                    name,

                    amount

                );

                await this._audit({

                    type: "RESERVE_ALLOCATION_COMPLETED",

                    name,

                    amount: String(amount)

                });

                return result;

            }
        );

    }

    async releaseReserve(
        name,
        amount
    ) {

        this._assertOperational();

        return this._exclusive(
            `reserve:${name}`,
            async () => {

                await this._audit({

                    type: "RESERVE_RELEASE_REQUESTED",

                    name,

                    amount: String(amount)

                });

                const result = await this.reserve.release(

                    name,

                    amount

                );

                await this._audit({

                    type: "RESERVE_RELEASE_COMPLETED",

                    name,

                    amount: String(amount)

                });

                return result;

            }
        );

    }

    async reserveBalance(name) {

        this._assertRunning();

        return this.reserve.balance(
            name
        );

    }

    /*
    ==========================================
    WITHDRAWAL REQUEST
    ==========================================
    */

    async requestWithdrawal(payload) {

        this._assertOperational();

        if (
            !payload ||
            typeof payload !== "object" ||
            Array.isArray(payload)
        ) {

            throw new TypeError(
                "Invalid withdrawal payload"
            );

        }

        const vaultId = payload.vaultId;

        if (
            typeof vaultId !== "string" ||
            !vaultId.trim()
        ) {

            throw new TypeError(
                "Withdrawal vaultId is required"
            );

        }

        return this._exclusive(
            `withdrawal:${vaultId}`,
            async () => {

                await this._audit({

                    type: "WITHDRAWAL_REQUESTED",

                    vaultId,

                    amount: String(payload.amount)

                });

                const request = await this.withdrawals.request(
                    payload
                );

                if (
                    !request ||
                    !request.id
                ) {

                    this.emergencyLocked = true;

                    throw new Error(
                        "Withdrawal engine returned an invalid request"
                    );

                }

                await this._audit({

                    type: "WITHDRAWAL_CREATED",

                    requestId: request.id,

                    vaultId,

                    amount: String(request.amount)

                });

                this.emit(
                    "treasury.withdrawal.requested",
                    request
                );

                return request;

            }
        );

    }

    /*
    ==========================================
    MULTISIG APPROVAL
    ==========================================
    */

    async approveWithdrawal(
        requestId,
        signer
    ) {

        this._assertOperational();

        if (
            typeof requestId !== "string" ||
            !requestId.trim()
        ) {

            throw new TypeError(
                "Invalid withdrawal request ID"
            );

        }

        if (
            typeof signer !== "string" ||
            !signer.trim()
        ) {

            throw new TypeError(
                "Invalid signer"
            );

        }

        return this._exclusive(
            `approval:${requestId}:${signer}`,
            async () => {

                await this._audit({

                    type: "WITHDRAWAL_APPROVAL_REQUESTED",

                    requestId,

                    actor: signer

                });

                const result = await this.multisig.approve(

                    requestId,

                    signer

                );

                await this._audit({

                    type: "WITHDRAWAL_APPROVED",

                    requestId,

                    actor: signer

                });

                this.emit(
                    "treasury.withdrawal.approved",
                    {
                        requestId,
                        signer
                    }
                );

                return result;

            }
        );

    }

    /*
    ==========================================
    WITHDRAWAL EXECUTION
    ==========================================
    */

    async executeWithdrawal(requestId) {

        this._assertOperational();

        if (
            typeof requestId !== "string" ||
            !requestId.trim()
        ) {

            throw new TypeError(
                "Invalid withdrawal request ID"
            );

        }

        return this._exclusive(
            `execution:${requestId}`,
            async () => {

                const ready = await this.multisig.ready(
                    requestId
                );

                if (!ready) {

                    throw new Error(
                        "Multisig threshold not reached"
                    );

                }

                await this._audit({

                    type: "WITHDRAWAL_EXECUTION_REQUESTED",

                    requestId

                });

                let result;

                try {

                    result = await this.withdrawals.execute(
                        requestId
                    );

                } catch (error) {

                    await this._audit({

                        type: "WITHDRAWAL_EXECUTION_FAILED",

                        requestId,

                        metadata: {
                            message: error.message
                        }

                    });

                    throw error;

                }

                try {

                    await this._audit({

                        type: "WITHDRAWAL_EXECUTED",

                        requestId

                    });

                } catch (error) {

                    /*
                    Settlement may already have happened.
                    Do not retry automatically.
                    */

                    this.emergencyLocked = true;

                    this.emit(
                        "treasury.settlement.uncertain",
                        {
                            requestId
                        }
                    );

                    throw new Error(
                        "Withdrawal result is uncertain: settlement may have completed but audit failed"
                    );

                }

                this.emit(
                    "treasury.withdrawal.executed",
                    {
                        requestId,
                        result
                    }
                );

                return result;

            }
        );

    }

    /*
    ==========================================
    VAULTS
    ==========================================
    */

    async createVault(vault) {

        this._assertOperational();

        const result = await this.vault.createVault(
            vault
        );

        await this._audit({

            type: "TREASURY_VAULT_CREATED",

            vaultId: result.id

        });

        return result;

    }

    async freezeVault(vaultId) {

        this._assertRunning();

        const result = await this.vault.freeze(
            vaultId
        );

        if (!result) {

            throw new Error(
                "Vault not found"
            );

        }

        await this._audit({

            type: "TREASURY_VAULT_FROZEN",

            vaultId

        });

        return result;

    }

    async unfreezeVault(vaultId) {

        this._assertOperational();

        const result = await this.vault.unfreeze(
            vaultId
        );

        if (!result) {

            throw new Error(
                "Vault not found"
            );

        }

        await this._audit({

            type: "TREASURY_VAULT_UNFROZEN",

            vaultId

        });

        return result;

    }

    /*
    ==========================================
    EMERGENCY LOCK
    ==========================================
    */

    async emergencyLock(reason = "Emergency lock") {

        this._assertRunning();

        /*
        Lock first, before attempting any other action.
        */

        this.emergencyLocked = true;

        const failures = [];

        const vaults = this.vault.list();

        for (const vault of vaults) {

            try {

                await this.vault.freeze(
                    vault.id
                );

            } catch (error) {

                failures.push({

                    vaultId: vault.id,

                    message: error.message

                });

            }

        }

        await this.audit.record({

            type: "TREASURY_EMERGENCY_LOCK",

            actor: "SYSTEM",

            metadata: {

                reason,

                failures

            },

            timestamp: Date.now()

        });

        this.emit(
            "treasury.locked",
            {
                reason,
                failures
            }
        );

        if (failures.length) {

            throw new Error(
                "Emergency lock partially failed"
            );

        }

        return true;

    }

    /*
    ==========================================
    AUDIT TRAIL
    ==========================================
    */

    async auditTrail(filters = {}) {

        this._assertRunning();

        return this.audit.search(
            filters
        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            online: this.running,

            emergencyLocked: this.emergencyLocked,

            storageMode: this.storageMode,

            custodyReady: false,

            balance: await this.state.totalBalance(),

            reserves: this.reserve.statistics(),

            vaults: this.vault.statistics(),

            withdrawals: this.withdrawals.statistics(),

            timestamp: Date.now()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            treasury: this.state.statistics(),

            reserves: this.reserve.statistics(),

            vaults: this.vault.statistics(),

            withdrawals: this.withdrawals.statistics(),

            multisig: this.multisig.statistics(),

            audit: typeof this.audit.statistics === "function"
                ? this.audit.statistics()
                : null,

            status: {

                running: this.running,

                emergencyLocked: this.emergencyLocked,

                custodyReady: false

            }

        };

    }

}

module.exports = TreasuryEngine;
