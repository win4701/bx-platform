
"use strict";

/*
====================================================
BXS NETWORK
VAULT ENGINE
Version: 3.1.0
====================================================

Secure in-process vault management engine.

Features:
- Integer-only amounts using BigInt.
- No negative balances.
- Maximum balance enforcement.
- Atomic in-process transfers.
- Frozen vault protection.
- Deeply immutable public snapshots.
- Safe JSON metadata validation.
- Operation identifiers.
- Version tracking.
- Safe event notification.

IMPORTANT:
This version uses in-memory storage.
It is not a production custody ledger.

Real-money deployment requires:
- Durable database transactions.
- Distributed locking.
- Idempotency protection.
- Reconciliation.
- Verified settlement.
- Recovery procedures.
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class VaultEngine extends EventEmitter {
    constructor(options = {}) {
        super();

        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("Vault options must be an object");
        }

        this.vaults = new Map();
        this.config = options.config || {};

        this.createdAt = Date.now();
        this.updatedAt = this.createdAt;

        this.operationSequence = 0;
        this.storageMode = "IN_MEMORY_ONLY";
        this.version = "3.1.0";
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateId(id, label = "Vault ID") {
        if (typeof id !== "string" || !id.trim()) {
            throw new TypeError(`${label} is required`);
        }

        return id.trim();
    }

    _normalizeAmount(amount, allowZero = true) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new TypeError("Amount must be an integer");
        }

        if (
            typeof amount === "number" &&
            !Number.isSafeInteger(amount)
        ) {
            throw new TypeError(
                "Unsafe number: use an integer string or BigInt"
            );
        }

        const value = String(amount);

        if (!/^(0|[1-9][0-9]*)$/.test(value)) {
            throw new TypeError(
                "Invalid amount: expected non-negative integer base units"
            );
        }

        const parsed = BigInt(value);

        if (!allowZero && parsed === 0n) {
            throw new RangeError("Amount must be greater than zero");
        }

        return parsed;
    }

    /*
    ==========================================
    SAFE METADATA
    ==========================================
    */

    _cloneMetadataValue(value, depth = 0, seen = new WeakSet()) {
        if (depth > 20) {
            throw new RangeError("Metadata exceeds maximum nesting depth");
        }

        if (
            value === null ||
            typeof value === "string" ||
            typeof value === "boolean"
        ) {
            return value;
        }

        if (typeof value === "number") {
            if (!Number.isFinite(value)) {
                throw new TypeError("Metadata numbers must be finite");
            }

            return value;
        }

        if (typeof value !== "object") {
            throw new TypeError("Metadata contains an unsupported value");
        }

        if (seen.has(value)) {
            throw new TypeError("Metadata cannot contain circular references");
        }

        seen.add(value);

        try {
            if (Array.isArray(value)) {
                return value.map(item =>
                    this._cloneMetadataValue(item, depth + 1, seen)
                );
            }

            const prototype = Object.getPrototypeOf(value);

            if (
                prototype !== Object.prototype &&
                prototype !== null
            ) {
                throw new TypeError(
                    "Metadata must contain only plain objects and arrays"
                );
            }

            const result = Object.create(null);

            for (const key of Object.keys(value)) {
                if (
                    key === "__proto__" ||
                    key === "prototype" ||
                    key === "constructor"
                ) {
                    throw new TypeError(
                        `Unsafe metadata property: ${key}`
                    );
                }

                result[key] = this._cloneMetadataValue(
                    value[key],
                    depth + 1,
                    seen
                );
            }

            return result;
        } finally {
            seen.delete(value);
        }
    }

    _validateMetadata(metadata) {
        if (metadata === undefined || metadata === null) {
            return Object.create(null);
        }

        if (
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new TypeError("Metadata must be an object");
        }

        return this._cloneMetadataValue(metadata);
    }

    _deepFreeze(value) {
        if (!value || typeof value !== "object" || Object.isFrozen(value)) {
            return value;
        }

        for (const key of Object.keys(value)) {
            this._deepFreeze(value[key]);
        }

        return Object.freeze(value);
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    _getVault(vaultId) {
        const id = this._validateId(vaultId);
        const vault = this.vaults.get(id);

        if (!vault) {
            throw new Error("Vault not found");
        }

        return vault;
    }

    _assertActive(vault) {
        if (vault.frozen) {
            throw new Error("Vault is frozen");
        }
    }

    _touch(vault) {
        const now = Date.now();

        vault.updatedAt = now;
        vault.version += 1;

        this.updatedAt = now;
    }

    _createOperationId() {
        return crypto.randomUUID();
    }

    /*
    ==========================================
    SAFE EVENT EMISSION
    ==========================================
    */

    _emitSafe(event, payload) {
        this.operationSequence += 1;

        const eventData = this._deepFreeze({
            ...payload,
            sequence: this.operationSequence,
            timestamp: Date.now()
        });

        for (const listener of this.rawListeners(event)) {
            try {
                listener.call(this, eventData);
            } catch (error) {
                try {
                    super.emit("vault.listener.error", {
                        event,
                        message: error instanceof Error
                            ? error.message
                            : String(error)
                    });
                } catch (_) {
                    // Listener errors must never reverse committed operations.
                }
            }
        }
    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    _snapshot(vault) {
        return this._deepFreeze({
            id: vault.id,
            name: vault.name,
            type: vault.type,
            balance: vault.balance,
            frozen: vault.frozen,
            freezeReason: vault.freezeReason,
            maxBalance: vault.maxBalance,
            metadata: this._cloneMetadataValue(vault.metadata),
            createdAt: vault.createdAt,
            updatedAt: vault.updatedAt,
            version: vault.version
        });
    }

    /*
    ==========================================
    CREATE VAULT
    ==========================================
    */

    createVault(vault = {}) {
        if (
            !vault ||
            typeof vault !== "object" ||
            Array.isArray(vault)
        ) {
            throw new TypeError(
                "Vault configuration must be an object"
            );
        }

        const id = this._validateId(vault.id);

        if (this.vaults.has(id)) {
            throw new Error("Vault already exists");
        }

        const balance = this._normalizeAmount(
            vault.balance === undefined ? "0" : vault.balance
        );

        const maxBalance = this._normalizeAmount(
            vault.maxBalance === undefined ? "0" : vault.maxBalance
        );

        if (maxBalance !== 0n && balance > maxBalance) {
            throw new RangeError(
                "Initial balance exceeds maximum balance"
            );
        }

        const metadata = this._validateMetadata(vault.metadata);
        const now = Date.now();

        const record = {
            id,

            name:
                typeof vault.name === "string" && vault.name.trim()
                    ? vault.name.trim()
                    : id,

            type:
                typeof vault.type === "string" && vault.type.trim()
                    ? vault.type.trim()
                    : "MAIN",

            balance: balance.toString(),

            frozen: Boolean(vault.frozen),

            freezeReason: vault.frozen
                ? "Initially frozen"
                : null,

            maxBalance: maxBalance.toString(),

            metadata,

            createdAt: now,
            updatedAt: now,
            version: 1
        };

        this.vaults.set(id, record);
        this.updatedAt = now;

        this._emitSafe("vault.created", {
            vaultId: id,
            balance: record.balance
        });

        return this._snapshot(record);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(vaultId) {
        const id = this._validateId(vaultId);
        const vault = this.vaults.get(id);

        return vault ? this._snapshot(vault) : null;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(vaultId) {
        return this.vaults.has(
            this._validateId(vaultId)
        );
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    deposit(vaultId, amount, metadata = {}) {
        const vault = this._getVault(vaultId);

        this._assertActive(vault);

        const value = this._normalizeAmount(amount, false);
        const details = this._validateMetadata(metadata);

        const current = BigInt(vault.balance);
        const next = current + value;

        if (
            vault.maxBalance !== "0" &&
            next > BigInt(vault.maxBalance)
        ) {
            throw new RangeError(
                "Deposit exceeds maximum vault balance"
            );
        }

        const operationId = this._createOperationId();

        vault.balance = next.toString();
        this._touch(vault);

        this._emitSafe("vault.deposit", {
            operationId,
            vaultId: vault.id,
            amount: value.toString(),
            balance: vault.balance,
            metadata: details
        });

        return vault.balance;
    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    withdraw(vaultId, amount, metadata = {}) {
        const vault = this._getVault(vaultId);

        this._assertActive(vault);

        const value = this._normalizeAmount(amount, false);
        const details = this._validateMetadata(metadata);

        const current = BigInt(vault.balance);

        if (value > current) {
            throw new Error("Insufficient vault balance");
        }

        const next = current - value;
        const operationId = this._createOperationId();

        vault.balance = next.toString();
        this._touch(vault);

        this._emitSafe("vault.withdraw", {
            operationId,
            vaultId: vault.id,
            amount: value.toString(),
            balance: vault.balance,
            metadata: details
        });

        return vault.balance;
    }

    /*
    ==========================================
    INTERNAL TRANSFER
    ==========================================
    Atomic only within this Node.js process.
    */

    transfer(fromVault, toVault, amount, metadata = {}) {
        const fromId = this._validateId(
            fromVault,
            "Source vault ID"
        );

        const toId = this._validateId(
            toVault,
            "Destination vault ID"
        );

        if (fromId === toId) {
            throw new Error(
                "Source and destination must be different"
            );
        }

        const source = this._getVault(fromId);
        const destination = this._getVault(toId);

        this._assertActive(source);
        this._assertActive(destination);

        const value = this._normalizeAmount(amount, false);
        const details = this._validateMetadata(metadata);

        const sourceBalance = BigInt(source.balance);
        const destinationBalance = BigInt(destination.balance);

        if (value > sourceBalance) {
            throw new Error(
                "Insufficient source vault balance"
            );
        }

        const sourceNext = sourceBalance - value;
        const destinationNext = destinationBalance + value;

        if (
            destination.maxBalance !== "0" &&
            destinationNext > BigInt(destination.maxBalance)
        ) {
            throw new RangeError(
                "Destination vault maximum balance exceeded"
            );
        }

        const operationId = this._createOperationId();

        // Commit after all validations have passed.
        source.balance = sourceNext.toString();
        destination.balance = destinationNext.toString();

        this._touch(source);
        this._touch(destination);

        this._emitSafe("vault.transfer", {
            operationId,
            fromVault: fromId,
            toVault: toId,
            amount: value.toString(),
            fromBalance: source.balance,
            toBalance: destination.balance,
            metadata: details
        });

        return {
            success: true,
            operationId,
            fromVault: fromId,
            toVault: toId,
            amount: value.toString(),
            fromBalance: source.balance,
            toBalance: destination.balance
        };
    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    freeze(vaultId, reason = "Administrative freeze") {
        const vault = this.vaults.get(
            this._validateId(vaultId)
        );

        if (!vault) {
            return false;
        }

        if (typeof reason !== "string") {
            throw new TypeError(
                "Freeze reason must be a string"
            );
        }

        if (vault.frozen) {
            return true;
        }

        const normalizedReason = reason.trim() ||
            "Administrative freeze";

        vault.frozen = true;
        vault.freezeReason = normalizedReason;

        this._touch(vault);

        this._emitSafe("vault.frozen", {
            vaultId: vault.id,
            reason: normalizedReason
        });

        return true;
    }

    /*
    ==========================================
    UNFREEZE
    ==========================================
    */

    unfreeze(vaultId, reason = "Administrative unfreeze") {
        const vault = this.vaults.get(
            this._validateId(vaultId)
        );

        if (!vault) {
            return false;
        }

        if (typeof reason !== "string") {
            throw new TypeError(
                "Unfreeze reason must be a string"
            );
        }

        if (!vault.frozen) {
            return true;
        }

        const normalizedReason = reason.trim() ||
            "Administrative unfreeze";

        vault.frozen = false;
        vault.freezeReason = null;

        this._touch(vault);

        this._emitSafe("vault.unfrozen", {
            vaultId: vault.id,
            reason: normalizedReason
        });

        return true;
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(vaultId) {
        const vault = this.vaults.get(
            this._validateId(vaultId)
        );

        return vault ? vault.balance : "0";
    }

    /*
    ==========================================
    TOTAL BALANCE
    ==========================================
    */

    totalBalance() {
        let total = 0n;

        for (const vault of this.vaults.values()) {
            total += BigInt(vault.balance);
        }

        return total.toString();
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(
            this.vaults.values(),
            vault => this._snapshot(vault)
        );
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        let frozen = 0;
        let active = 0;
        let total = 0n;

        for (const vault of this.vaults.values()) {
            total += BigInt(vault.balance);

            if (vault.frozen) {
                frozen += 1;
            } else {
                active += 1;
            }
        }

        return {
            vaults: this.vaults.size,
            active,
            frozen,
            totalBalance: total.toString(),
            storageMode: this.storageMode,
            updatedAt: this.updatedAt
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
            version: this.version,
            vaults: this.vaults.size,
            balance: this.totalBalance(),
            storageMode: this.storageMode,
            durable: false,
            timestamp: Date.now()
        };
    }
}

module.exports = VaultEngine;
