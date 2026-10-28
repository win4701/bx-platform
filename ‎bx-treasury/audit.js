
"use strict";

/*
====================================================
BXS NETWORK
AUDIT ENGINE
Version: 3.1.0
====================================================

Features:
- SHA-256 hash chain
- Immutable-style log snapshots
- Chain integrity verification
- Validated imports
- Safe event notifications
- Bounded storage with fail-closed behavior

IMPORTANT:
- Storage is in-memory only.
- Logs are lost on process restart unless exported.
- This is not yet a durable financial audit system.
====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class AuditEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.logs = [];

        this.config = options.config || {};

        const configuredMax =
            this.config?.AUDIT?.MAX_LOGS ?? 100000;

        if (
            !Number.isSafeInteger(Number(configuredMax)) ||
            Number(configuredMax) < 1
        ) {
            throw new Error("Invalid AUDIT.MAX_LOGS configuration");
        }

        this.maxLogs = Number(configuredMax);

        this.storageMode = "IN_MEMORY_ONLY";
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
                // Listener errors must not invalidate an audit record.
            }
        }
    }

    _hashable(entry) {
        return {
            id: entry.id,
            type: entry.type,
            actor: entry.actor,
            target: entry.target,
            amount: entry.amount,
            metadata: entry.metadata,
            timestamp: entry.timestamp,
            previousHash: entry.previousHash
        };
    }

    _validateEntry(entry, index, previousHash) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            throw new Error(`Invalid audit entry at index ${index}`);
        }

        if (
            typeof entry.id !== "string" ||
            !entry.id ||
            typeof entry.type !== "string" ||
            typeof entry.actor !== "string" ||
            !Number.isSafeInteger(entry.timestamp) ||
            entry.timestamp < 0 ||
            typeof entry.previousHash !== "string" ||
            typeof entry.hash !== "string"
        ) {
            throw new Error(`Malformed audit entry at index ${index}`);
        }

        if (entry.previousHash !== previousHash) {
            throw new Error(`Broken audit chain at index ${index}`);
        }

        const expectedHash = this.hash(
            this._hashable(entry)
        );

        if (expectedHash !== entry.hash) {
            throw new Error(`Invalid audit hash at index ${index}`);
        }

        return true;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(payload) {
        return crypto
            .createHash("sha256")
            .update(JSON.stringify(payload))
            .digest("hex");
    }

    /*
    ==========================================
    RECORD
    ==========================================
    */

    async record(event = {}) {
        if (
            !event ||
            typeof event !== "object" ||
            Array.isArray(event)
        ) {
            throw new Error("Invalid audit event");
        }

        /*
         * Never delete old entries from a hash chain.
         * Doing so would break verification.
         *
         * Fail closed when the configured capacity is reached.
         */

        if (this.logs.length >= this.maxLogs) {
            throw new Error("Audit log capacity reached");
        }

        const previousHash =
            this.logs.length > 0
                ? this.logs[this.logs.length - 1].hash
                : "GENESIS";

        const entry = {
            id: crypto.randomUUID(),

            type: String(event.type || "UNKNOWN"),

            actor: String(event.actor || "SYSTEM"),

            target: event.target ?? null,

            amount: event.amount ?? null,

            metadata: this._clone(event.metadata ?? {}),

            timestamp: event.timestamp ?? Date.now(),

            previousHash
        };

        if (
            !Number.isSafeInteger(entry.timestamp) ||
            entry.timestamp < 0
        ) {
            throw new Error("Invalid audit timestamp");
        }

        entry.hash = this.hash(
            this._hashable(entry)
        );

        this.logs.push(entry);

        const snapshot = this._clone(entry);

        this._emitSafe(
            "audit.recorded",
            snapshot
        );

        return snapshot;
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(logId) {
        const entry = this.logs.find(
            log => log.id === logId
        );

        return entry
            ? this._clone(entry)
            : null;
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(filters = {}) {
        if (
            !filters ||
            typeof filters !== "object" ||
            Array.isArray(filters)
        ) {
            throw new Error("Invalid audit search filters");
        }

        return this.logs
            .filter(log => {
                if (
                    filters.type &&
                    log.type !== filters.type
                ) {
                    return false;
                }

                if (
                    filters.actor &&
                    log.actor !== filters.actor
                ) {
                    return false;
                }

                if (
                    filters.target &&
                    log.target !== filters.target
                ) {
                    return false;
                }

                return true;
            })
            .map(log => this._clone(log));
    }

    /*
    ==========================================
    RECENT
    ==========================================
    */

    recent(limit = 100) {
        const safeLimit = Number(limit);

        if (
            !Number.isSafeInteger(safeLimit) ||
            safeLimit < 0
        ) {
            throw new Error("Invalid audit recent limit");
        }

        return this.logs
            .slice(-safeLimit)
            .reverse()
            .map(log => this._clone(log));
    }

    /*
    ==========================================
    VERIFY CHAIN
    ==========================================
    */

    verify() {
        let previousHash = "GENESIS";

        const seenIds = new Set();

        for (let i = 0; i < this.logs.length; i++) {
            const current = this.logs[i];

            try {
                this._validateEntry(
                    current,
                    i,
                    previousHash
                );
            } catch (error) {
                return false;
            }

            if (seenIds.has(current.id)) {
                return false;
            }

            seenIds.add(current.id);

            previousHash = current.hash;
        }

        return true;
    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export() {
        if (!this.verify()) {
            throw new Error("Cannot export an invalid audit chain");
        }

        return JSON.stringify(
            this.logs,
            null,
            2
        );
    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(payload) {
        let imported;

        try {
            imported = JSON.parse(payload);
        } catch (error) {
            throw new Error("Invalid audit JSON payload");
        }

        if (!Array.isArray(imported)) {
            throw new Error("Invalid audit file: expected an array");
        }

        if (imported.length > this.maxLogs) {
            throw new Error("Imported audit log exceeds configured capacity");
        }

        /*
         * Validate the complete imported chain before replacing
         * the existing records.
         */

        let previousHash = "GENESIS";

        const seenIds = new Set();

        for (let i = 0; i < imported.length; i++) {
            const entry = imported[i];

            this._validateEntry(
                entry,
                i,
                previousHash
            );

            if (seenIds.has(entry.id)) {
                throw new Error(`Duplicate audit ID at index ${i}`);
            }

            seenIds.add(entry.id);

            previousHash = entry.hash;
        }

        this.logs = this._clone(imported);

        this._emitSafe(
            "audit.imported",
            {
                count: this.logs.length,
                timestamp: Date.now()
            }
        );

        return true;
    }

    /*
    ==========================================
    REPORT
    ==========================================
    */

    report() {
        const grouped = {};

        for (const log of this.logs) {
            grouped[log.type] =
                (grouped[log.type] || 0) + 1;
        }

        return {
            totalLogs: this.logs.length,

            verified: this.verify(),

            capacity: this.maxLogs,

            remainingCapacity:
                this.maxLogs - this.logs.length,

            events: grouped,

            generatedAt: Date.now()
        };
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        return {
            logs: this.logs.length,

            verified: this.verify(),

            latest:
                this.logs.length > 0
                    ? this.logs[this.logs.length - 1].timestamp
                    : null,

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
        const verified = this.verify();

        return {
            online: true,

            verified,

            logs: this.logs.length,

            capacity: this.maxLogs,

            storageMode: this.storageMode,

            durable: false,

            timestamp: Date.now()
        };
    }
}

module.exports = AuditEngine;
