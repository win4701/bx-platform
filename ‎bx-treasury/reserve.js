
"use strict";

/*
====================================================
BXS NETWORK
RESERVE ENGINE
Version: 4.2.0
====================================================

Reserve management engine.

Security:
- Integer-only financial amounts.
- BigInt arithmetic.
- No negative balances.
- Duplicate reserve protection.
- Atomic in-process reserve transfers.
- Locked reserve protection.
- Maximum reserve balance.
- Deeply immutable public snapshots.
- Safe metadata validation.
- Version tracking.
- Operation identifiers.
- Safe event notification.

IMPORTANT:
This implementation uses in-memory storage.
It is NOT a production custody ledger.

Real-money deployment requires:
- Durable transactional database.
- Distributed locking.
- Idempotency persistence.
- Independent audit records.
- Reconciliation with actual assets.
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class ReserveEngine extends EventEmitter {
    constructor(options = {}) {
        super();

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Reserve options must be an object"
            );
        }

        this.reserves = new Map();
        this.config = options.config || {};

        this.createdAt = Date.now();
        this.updatedAt = this.createdAt;

        this.operationSequence = 0;
        this.storageMode = "IN_MEMORY_ONLY";
        this.version = "4.2.0";
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateId(id) {
        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            throw new TypeError(
                "Reserve ID is required"
            );
        }

        return id.trim();
    }

    _normalizeAmount(amount, allowZero = true) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new TypeError(
                "Amount must be an integer"
            );
        }

        if (
            typeof amount === "number" &&
            !Number.isSafeInteger(amount)
        ) {
            throw new TypeError(
                "Unsafe number: use integer string or BigInt"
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
            throw new RangeError(
                "Amount must be greater than zero"
            );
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
            throw new RangeError(
                "Metadata exceeds maximum nesting depth"
            );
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
                throw new TypeError(
                    "Metadata numbers must be finite"
                );
            }

            return value;
        }

        if (typeof value !== "object") {
            throw new TypeError(
                "Metadata contains an unsupported value"
            );
        }

        if (seen.has(value)) {
            throw new TypeError(
                "Metadata cannot contain circular references"
            );
        }

        seen.add(value);

        try {
            if (Array.isArray(value)) {
                return value.map(item =>
                    this._cloneMetadataValue(
                        item,
                        depth + 1,
                        seen
                    )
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
        if (
            metadata === undefined ||
            metadata === null
        ) {
            return Object.create(null);
        }

        if (
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new TypeError(
                "Metadata must be an object"
            );
        }

        return this._cloneMetadataValue(metadata);
    }

    _deepFreeze(value) {
        if (
            !value ||
            typeof value !== "object" ||
            Object.isFrozen(value)
        ) {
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

    _getReserve(reserveId) {
        const id = this._validateId(reserveId);
        const reserve = this.reserves.get(id);

        if (!reserve) {
            throw new Error("Reserve not found");
        }

        return reserve;
    }

    _assertUnlocked(reserve) {
        if (reserve.locked) {
            throw new Error("Reserve locked");
        }
    }

    _touch(reserve) {
        const now = Date.now();

        reserve.updatedAt = now;
        reserve.version += 1;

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
                    super.emit("reserve.listener.error", {
                        event,
                        message: error instanceof Error
                            ? error.message
                            : String(error)
                    });
                } catch (_) {
                    // Never reverse a committed operation.
                }
            }
        }
    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    _snapshot(reserve) {
        return this._deepFreeze({
            id: reserve.id,
            balance: reserve.balance,
            locked: reserve.locked,
            metadata: this._cloneMetadataValue(
                reserve.metadata
            ),
            maxBalance: reserve.maxBalance,
            createdAt: reserve.createdAt,
            updatedAt: reserve.updatedAt,
            version: reserve.version
        });
    }

    /*
    ==========================================
    ALLOCATE RESERVE
    ==========================================
    */

    allocate(reserveId, amount, metadata = {}) {
        const id = this._validateId(reserveId);

        if (this.reserves.has(id)) {
            throw new Error("Reserve already exists");
        }

        const value = this._normalizeAmount(amount);
        const details = this._validateMetadata(metadata);

        const maxBalance = this._normalizeAmount(
            details.maxBalance === undefined
                ? "0"
                : details.maxBalance
        );

        if (
            maxBalance !== 0n &&
            value > maxBalance
        ) {
            throw new RangeError(
                "Initial reserve balance exceeds maximum balance"
            );
        }

        const now = Date.now();

        const reserve = {
            id,
            balance: value.toString(),

            // New reserves remain locked until explicitly unlocked.
            locked: true,

            metadata: details,
            maxBalance: maxBalance.toString(),

            createdAt: now,
            updatedAt: now,
            version: 1
        };

        this.reserves.set(id, reserve);
        this.updatedAt = now;

        this._emitSafe("reserve.created", {
            reserveId: id,
            balance: reserve.balance
        });

        return this._snapshot(reserve);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(reserveId) {
        const id = this._validateId(reserveId);
        const reserve = this.reserves.get(id);

        return reserve
            ? this._snapshot(reserve)
            : null;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(reserveId) {
        return this.reserves.has(
            this._validateId(reserveId)
        );
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(reserveId) {
        const reserve = this.reserves.get(
            this._validateId(reserveId)
        );

        return reserve
            ? reserve.balance
            : "0";
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    deposit(reserveId, amount, metadata = {}) {
        const reserve = this._getReserve(reserveId);

        this._assertUnlocked(reserve);

        const value = this._normalizeAmount(
            amount,
            false
        );

        const details = this._validateMetadata(metadata);

        const current = BigInt(reserve.balance);
        const next = current + value;

        if (
            reserve.maxBalance !== "0" &&
            next > BigInt(reserve.maxBalance)
        ) {
            throw new RangeError(
                "Deposit exceeds maximum reserve balance"
            );
        }

        const operationId = this._createOperationId();

        reserve.balance = next.toString();
        this._touch(reserve);

        this._emitSafe("reserve.deposit", {
            operationId,
            reserveId: reserve.id,
            amount: value.toString(),
            balance: reserve.balance,
            metadata: details
        });

        return reserve.balance;
    }

    /*
    ==========================================
    RELEASE FUNDS
    ==========================================
    */

    release(reserveId, amount, metadata = {}) {
        const reserve = this._getReserve(reserveId);

        this._assertUnlocked(reserve);

        const value = this._normalizeAmount(
            amount,
            false
        );

        const details = this._validateMetadata(metadata);
        const current = BigInt(reserve.balance);

        if (value > current) {
            throw new Error(
                "Insufficient reserve balance"
            );
        }

        const next = current - value;
        const operationId = this._createOperationId();

        reserve.balance = next.toString();
        this._touch(reserve);

        this._emitSafe("reserve.release", {
            operationId,
            reserveId: reserve.id,
            amount: value.toString(),
            balance: reserve.balance,
            metadata: details
        });

        return reserve.balance;
    }

    /*
    ==========================================
    LOCK
    ==========================================
    */

    lock(reserveId) {
        const reserve = this.reserves.get(
            this._validateId(reserveId)
        );

        if (!reserve) {
            return false;
        }

        if (reserve.locked) {
            return true;
        }

        reserve.locked = true;
        this._touch(reserve);

        this._emitSafe("reserve.locked", {
            reserveId: reserve.id
        });

        return true;
    }

    /*
    ==========================================
    UNLOCK
    ==========================================
    */

    unlock(reserveId) {
        const reserve = this.reserves.get(
            this._validateId(reserveId)
        );

        if (!reserve) {
            return false;
        }

        if (!reserve.locked) {
            return true;
        }

        reserve.locked = false;
        this._touch(reserve);

        this._emitSafe("reserve.unlocked", {
            reserveId: reserve.id
        });

        return true;
    }

    /*
    ==========================================
    INTERNAL TRANSFER
    ==========================================
    Atomic only within one Node.js process.
    */

    transfer(fromReserve, toReserve, amount, metadata = {}) {
        const fromId = this._validateId(fromReserve);
        const toId = this._validateId(toReserve);

        if (fromId === toId) {
            throw new Error(
                "Source and destination reserves must be different"
            );
        }

        const source = this._getReserve(fromId);
        const destination = this._getReserve(toId);

        this._assertUnlocked(source);
        this._assertUnlocked(destination);

        const value = this._normalizeAmount(
            amount,
            false
        );

        const details = this._validateMetadata(metadata);

        const sourceBalance = BigInt(source.balance);
        const destinationBalance = BigInt(destination.balance);

        if (value > sourceBalance) {
            throw new Error(
                "Insufficient source reserve balance"
            );
        }

        const sourceNext = sourceBalance - value;
        const destinationNext = destinationBalance + value;

        if (
            destination.maxBalance !== "0" &&
            destinationNext > BigInt(destination.maxBalance)
        ) {
            throw new RangeError(
                "Destination reserve maximum balance exceeded"
            );
        }

        const operationId = this._createOperationId();

        // Both sides are validated before either balance is changed.
        source.balance = sourceNext.toString();
        destination.balance = destinationNext.toString();

        this._touch(source);
        this._touch(destination);

        this._emitSafe("reserve.transfer", {
            operationId,
            fromReserve: fromId,
            toReserve: toId,
            amount: value.toString(),
            fromBalance: source.balance,
            toBalance: destination.balance,
            metadata: details
        });

        return {
            success: true,
            operationId,
            fromReserve: fromId,
            toReserve: toId,
            amount: value.toString(),
            fromBalance: source.balance,
            toBalance: destination.balance
        };
    }

    /*
    ==========================================
    TOTAL RESERVES
    ==========================================
    */

    totalBalance() {
        let total = 0n;

        for (const reserve of this.reserves.values()) {
            total += BigInt(reserve.balance);
        }

        return total.toString();
    }

    /*
    ==========================================
    RESERVE RATIO
    ==========================================
    Returns percentage, not a fraction.
    ==========================================
    */

    reserveRatio(reserveId, treasuryBalance) {
        const reserve = this.reserves.get(
            this._validateId(reserveId)
        );

        if (!reserve) {
            return 0;
        }

        const reserveBalance = BigInt(reserve.balance);

        const treasury = this._normalizeAmount(
            treasuryBalance
        );

        if (treasury === 0n) {
            return 0;
        }

        const basisPoints =
            reserveBalance * 10000n / treasury;

        return Number(basisPoints) / 100;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(
            this.reserves.values(),
            reserve => this._snapshot(reserve)
        );
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        let locked = 0;
        let unlocked = 0;
        let total = 0n;

        for (const reserve of this.reserves.values()) {
            total += BigInt(reserve.balance);

            if (reserve.locked) {
                locked += 1;
            } else {
                unlocked += 1;
            }
        }

        return {
            reserves: this.reserves.size,
            totalBalance: total.toString(),
            locked,
            unlocked,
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
            reserves: this.reserves.size,
            balance: this.totalBalance(),
            storageMode: this.storageMode,
            durable: false,
            timestamp: Date.now()
        };
    }
}

module.exports = ReserveEngine;
