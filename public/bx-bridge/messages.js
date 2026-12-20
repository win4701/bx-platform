
"use strict";

/*
========================================================
BXS NETWORK
BRIDGE MESSAGES ENGINE
Version: 4.2.0
========================================================

Module:
    bx-bridge/messages.js

Responsibilities:
    - Message creation and delivery
    - Source transaction verification
    - Source finality verification
    - Validator attestation verification
    - Replay protection
    - Idempotency
    - Persistent message recovery
    - Destination settlement tracking
    - Retry and failure management
    - Audit and statistics

Dependencies:
    adapters
    validators
    storage
    cache
    config

Security:
    Message hash is NOT a digital signature.
    Proof verification must be provided externally.
    Finality must be verified by the source adapter.
    Settlement must be independently confirmed.

========================================================
*/

const crypto = require("crypto");

/*
========================================================
CONSTANTS
========================================================
*/

const VERSION = "4.2.0";

const STATUS = Object.freeze({

    PENDING: "PENDING",

    SOURCE_DETECTED: "SOURCE_DETECTED",

    CONFIRMING: "CONFIRMING",

    SOURCE_FINALIZED: "SOURCE_FINALIZED",

    PROOF_VERIFIED: "PROOF_VERIFIED",

    VALIDATOR_APPROVED: "VALIDATOR_APPROVED",

    READY: "READY",

    EXECUTING: "EXECUTING",

    COMPLETED: "COMPLETED",

    SENT: "SENT",

    RECEIVED: "RECEIVED",

    DELIVERED: "DELIVERED",

    RETRYING: "RETRYING",

    FAILED: "FAILED",

    REJECTED: "REJECTED",

    EXPIRED: "EXPIRED",

    CANCELLED: "CANCELLED"

});

const TERMINAL_STATUSES = new Set([
    STATUS.COMPLETED,
    STATUS.REJECTED,
    STATUS.EXPIRED,
    STATUS.CANCELLED
]);

const ALLOWED_TRANSITIONS = Object.freeze({

    PENDING: [
        "SOURCE_DETECTED",
        "RECEIVED",
        "SENT",
        "REJECTED",
        "FAILED",
        "EXPIRED",
        "CANCELLED"
    ],

    SOURCE_DETECTED: [
        "CONFIRMING",
        "REJECTED",
        "FAILED"
    ],

    CONFIRMING: [
        "SOURCE_FINALIZED",
        "REJECTED",
        "FAILED",
        "EXPIRED"
    ],

    SOURCE_FINALIZED: [
        "PROOF_VERIFIED",
        "REJECTED",
        "FAILED"
    ],

    PROOF_VERIFIED: [
        "VALIDATOR_APPROVED",
        "REJECTED",
        "FAILED"
    ],

    VALIDATOR_APPROVED: [
        "READY",
        "REJECTED",
        "FAILED"
    ],

    READY: [
        "EXECUTING",
        "REJECTED",
        "FAILED"
    ],

    EXECUTING: [
        "COMPLETED",
        "FAILED"
    ],

    SENT: [
        "DELIVERED",
        "FAILED",
        "RETRYING"
    ],

    RECEIVED: [
        "DELIVERED",
        "FAILED",
        "REJECTED"
    ],

    DELIVERED: [],

    RETRYING: [
        "SENT",
        "FAILED"
    ],

    FAILED: [
        "RETRYING"
    ],

    COMPLETED: [],

    REJECTED: [],

    EXPIRED: [],

    CANCELLED: []

});

const STORAGE_KEY = "bridge.messages";

const NONCE_PREFIX = "bridge:nonce:";

const MESSAGE_PREFIX = "bridge:message:";

const IDEMPOTENCY_PREFIX = "bridge:idempotency:";

/*
========================================================
HELPERS
========================================================
*/

function clone(value) {

    if (value === undefined) {
        return undefined;
    }

    return JSON.parse(
        JSON.stringify(value)
    );

}

function stableStringify(value) {

    if (value === null) {
        return "null";
    }

    if (typeof value !== "object") {

        if (typeof value === "bigint") {
            throw new Error("BIGINT_NOT_SUPPORTED_IN_JSON_PAYLOAD");
        }

        if (
            typeof value === "number" &&
            !Number.isFinite(value)
        ) {
            throw new Error("INVALID_NUMBER_IN_PAYLOAD");
        }

        const result = JSON.stringify(value);

        if (result === undefined) {
            throw new Error("UNSUPPORTED_PAYLOAD_VALUE");
        }

        return result;

    }

    if (Array.isArray(value)) {

        return "[" +
            value.map(stableStringify).join(",") +
            "]";

    }

    const keys = Object.keys(value).sort();

    return "{" +
        keys.map(key =>
            JSON.stringify(key) +
            ":" +
            stableStringify(value[key])
        ).join(",") +
        "}";

}

function createError(code, message = code) {

    const error = new Error(message);

    error.code = code;

    return error;

}

function requiredString(value, field) {

    if (
        typeof value !== "string" ||
        value.trim() === ""
    ) {

        throw createError(
            `INVALID_${field.toUpperCase()}`
        );

    }

    return value.trim();

}

/*
========================================================
BRIDGE MESSAGES
========================================================
*/

class BridgeMessages {

    constructor(options = {}) {

        this.adapters = options.adapters;

        this.validators = options.validators;

        this.storage = options.storage;

        this.cache = options.cache;

        this.config = options.config || {};

        /*
        ----------------------------------------
        VERIFICATION SERVICES
        ----------------------------------------
        */

        this.proofVerifier =
            options.proofVerifier;

        this.finalityVerifier =
            options.finalityVerifier;

        this.attestationVerifier =
            options.attestationVerifier;

        this.settlement =
            options.settlement;

        this.signatureVerifier =
            options.signatureVerifier;

        /*
        ----------------------------------------
        STATE
        ----------------------------------------
        */

        this.messages = new Map();

        this.nonces = new Set();

        this.idempotencyKeys = new Map();

        this.processing = new Set();

        this.metrics = {

            sent: 0,

            received: 0,

            delivered: 0,

            settled: 0,

            failed: 0,

            rejected: 0,

            replayBlocked: 0,

            proofVerified: 0,

            finalized: 0,

            validatorApproved: 0,

            retries: 0

        };

        this.initialized = false;

        this.paused = false;

        this._locks = new Map();

    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _config(section, key, fallback) {

        const modern =
            this.config[section];

        if (
            modern &&
            modern[key] !== undefined
        ) {
            return modern[key];
        }

        const legacySection =
            section === "messages"
                ? this.config.MESSAGES
                : section === "security"
                    ? this.config.SECURITY
                    : section === "retry"
                        ? this.config.RETRY
                        : null;

        if (
            legacySection &&
            legacySection[key] !== undefined
        ) {
            return legacySection[key];
        }

        return fallback;

    }

    _assertOperational() {

        if (this.paused) {

            throw createError(
                "BRIDGE_PAUSED"
            );

        }

        if (
            this.config.enabled === false ||
            this.config.ENABLED === false
        ) {

            throw createError(
                "BRIDGE_DISABLED"
            );

        }

        if (
            this.config.security?.emergencyPause === true ||
            this.config.SECURITY?.EMERGENCY_PAUSE === true
        ) {

            throw createError(
                "BRIDGE_EMERGENCY_PAUSE"
            );

        }

    }

    /*
    ==========================================
    INITIALIZE / RECOVERY
    ==========================================
    */

    async initialize() {

        if (this.initialized) {
            return this.health();
        }

        if (this.storage?.get) {

            const saved =
                await this.storage.get(STORAGE_KEY);

            if (Array.isArray(saved)) {

                for (const message of saved) {

                    if (
                        !message ||
                        typeof message.id !== "string"
                    ) {
                        continue;
                    }

                    this.messages.set(
                        message.id,
                        message
                    );

                    if (message.nonce) {
                        this.nonces.add(message.nonce);
                    }

                    if (message.idempotencyKey) {

                        this.idempotencyKeys.set(
                            message.idempotencyKey,
                            message.id
                        );

                    }

                }

            }

        }

        this.initialized = true;

        await this.warmCache();

        return this.health();

    }

    async _ensureInitialized() {

        if (!this.initialized) {
            await this.initialize();
        }

    }

    /*
    ==========================================
    LOCK
    ==========================================
    */

    async _withLock(key, callback) {

        const previous =
            this._locks.get(key) ||
            Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this._locks.set(
            key,
            current
        );

        await previous;

        try {

            return await callback();

        } finally {

            release();

            if (
                this._locks.get(key) === current
            ) {
                this._locks.delete(key);
            }

        }

    }

    /*
    ==========================================
    MESSAGE HASH
    ==========================================
    */

    hash(message) {

        if (
            !message ||
            typeof message !== "object"
        ) {

            throw createError(
                "INVALID_MESSAGE"
            );

        }

        const copy = { ...message };

        delete copy.hash;

        delete copy.signature;

        delete copy.receivedAt;

        delete copy.sentAt;

        delete copy.deliveredAt;

        delete copy.updatedAt;

        delete copy.status;

        delete copy.attempts;

        delete copy.history;

        delete copy.error;

        delete copy.reason;

        delete copy.settlement;

        delete copy.validation;

        delete copy.finality;

        return crypto
            .createHash("sha256")
            .update(stableStringify(copy))
            .digest("hex");

    }

    verify(message) {

        if (
            !message ||
            typeof message.hash !== "string"
        ) {
            return false;
        }

        try {

            const expected =
                this.hash(message);

            const actual =
                Buffer.from(message.hash, "hex");

            const expectedBuffer =
                Buffer.from(expected, "hex");

            return (
                actual.length === expectedBuffer.length &&
                crypto.timingSafeEqual(
                    actual,
                    expectedBuffer
                )
            );

        } catch {

            return false;

        }

    }

    /*
    ==========================================
    MESSAGE CREATION
    ==========================================
    */

    create(data = {}) {

        const source =
            requiredString(
                data.source,
                "source"
            );

        const destination =
            requiredString(
                data.destination,
                "destination"
            );

        if (source === destination) {

            throw createError(
                "SAME_SOURCE_AND_DESTINATION"
            );

        }

        const nonce =
            crypto.randomBytes(32).toString("hex");

        const message = {

            id: crypto.randomUUID(),

            version: VERSION,

            nonce,

            source,

            destination,

            type: data.type || "TRANSFER",

            payload: clone(data.payload || {}),

            sourceTransaction:
                data.sourceTransaction || null,

            sourceEventIndex:
                data.sourceEventIndex ?? null,

            sourceBlockHash:
                data.sourceBlockHash || null,

            status: STATUS.PENDING,

            attempts: 0,

            createdAt: Date.now(),

            updatedAt: Date.now(),

            history: []

        };

        if (
            typeof message.payload !== "object" ||
            message.payload === null
        ) {

            throw createError(
                "INVALID_MESSAGE_PAYLOAD"
            );

        }

        message.idempotencyKey =
            this.createIdempotencyKey(message);

        message.hash =
            this.hash(message);

        return message;

    }

    /*
    ==========================================
    IDEMPOTENCY KEY
    ==========================================
    */

    createIdempotencyKey(message) {

        const sourceTransaction =
            message.sourceTransaction;

        if (
            !sourceTransaction ||
            message.sourceEventIndex === null ||
            message.sourceEventIndex === undefined
        ) {
            return null;
        }

        return crypto
            .createHash("sha256")
            .update(stableStringify({

                source: message.source,

                destination: message.destination,

                sourceTransaction,

                sourceEventIndex:
                    message.sourceEventIndex

            }))
            .digest("hex");

    }

    /*
    ==========================================
    STATUS TRANSITIONS
    ==========================================
    */

    async transition(id, nextStatus, metadata = {}) {

        await this._ensureInitialized();

        const message = this.get(id);

        if (!message) {

            throw createError(
                "MESSAGE_NOT_FOUND"
            );

        }

        const current = message.status;

        const allowed =
            ALLOWED_TRANSITIONS[current] || [];

        if (!allowed.includes(nextStatus)) {

            throw createError(
                "INVALID_STATUS_TRANSITION",
                `${current} -> ${nextStatus}`
            );

        }

        message.status = nextStatus;

        message.updatedAt = Date.now();

        message.history.push({

            from: current,

            to: nextStatus,

            timestamp: Date.now(),

            metadata: clone(metadata)

        });

        await this.persist();

        return message;

    }

    /*
    ==========================================
    PERSISTENCE
    ==========================================
    */

    async persist() {

        const snapshot = this.list();

        if (this.storage?.set) {

            await this.storage.set(
                STORAGE_KEY,
                snapshot
            );

        }

        if (this.cache?.set) {

            await this.cache.set(
                STORAGE_KEY,
                snapshot
            );

        }

        return true;

    }

    async warmCache() {

        if (!this.cache?.set) {
            return false;
        }

        await this.cache.set(
            STORAGE_KEY,
            this.list()
        );

        return true;

    }

    /*
    ==========================================
    ATOMIC CLAIM
    ==========================================
    */

    async _claim(key, value) {

        if (this.storage?.claim) {

            const claimed =
                await this.storage.claim(
                    key,
                    value
                );

            if (!claimed) {

                throw createError(
                    "REPLAY_OR_DUPLICATE_MESSAGE"
                );

            }

            return true;

        }

        if (this.storage?.setIfAbsent) {

            const claimed =
                await this.storage.setIfAbsent(
                    key,
                    value
                );

            if (!claimed) {

                throw createError(
                    "REPLAY_OR_DUPLICATE_MESSAGE"
                );

            }

            return true;

        }

        /*
        Local fallback only.
        Not safe across multiple processes.
        */

        if (this.nonces.has(key)) {

            throw createError(
                "REPLAY_ATTACK"
            );

        }

        this.nonces.add(key);

        return true;

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send(data = {}) {

        await this._ensureInitialized();

        this._assertOperational();

        const message = this.create(data);

        const adapter =
            this.adapters?.get?.(
                message.destination
            );

        if (
            !adapter ||
            typeof adapter.send !== "function"
        ) {

            throw createError(
                "DESTINATION_ADAPTER_NOT_FOUND"
            );

        }

        return this._withLock(
            `send:${message.id}`,
            async () => {

                await this._claim(
                    `${NONCE_PREFIX}${message.nonce}`,
                    message.id
                );

                if (message.idempotencyKey) {

                    if (
                        this.idempotencyKeys.has(
                            message.idempotencyKey
                        )
                    ) {

                        throw createError(
                            "DUPLICATE_SOURCE_EVENT"
                        );

                    }

                    this.idempotencyKeys.set(
                        message.idempotencyKey,
                        message.id
                    );

                }

                this.messages.set(
                    message.id,
                    message
                );

                await this.persist();

                try {

                    const result =
                        await adapter.send(
                            clone(message)
                        );

                    message.status = STATUS.SENT;

                    message.sentAt = Date.now();

                    message.attempts++;

                    message.destinationTransaction =
                        result?.transactionHash || null;

                    message.updatedAt = Date.now();

                    message.hash =
                        this.hash(message);

                    this.metrics.sent++;

                    await this.persist();

                    return clone(message);

                } catch (error) {

                    message.status = STATUS.FAILED;

                    message.error =
                        error.message;

                    message.updatedAt = Date.now();

                    this.metrics.failed++;

                    await this.persist();

                    throw error;

                }

            }
        );

    }

    /*
    ==========================================
    SOURCE PROOF VERIFICATION
    ==========================================
    */

    async verifySource(message, adapter) {

        const verifier =
            this.proofVerifier ||
            adapter?.verifyTransactionProof;

        if (typeof verifier !== "function") {

            throw createError(
                "SOURCE_PROOF_VERIFIER_UNAVAILABLE"
            );

        }

        const result = await verifier.call(
            this.proofVerifier ? this : adapter,
            clone(message)
        );

        if (
            result !== true &&
            result?.valid !== true
        ) {

            throw createError(
                "INVALID_SOURCE_PROOF"
            );

        }

        return result;

    }

    /*
    ==========================================
    FINALITY VERIFICATION
    ==========================================
    */

    async verifyFinality(message, adapter) {

        const verifier =
            this.finalityVerifier ||
            adapter?.verifyFinality;

        if (typeof verifier !== "function") {

            throw createError(
                "FINALITY_VERIFIER_UNAVAILABLE"
            );

        }

        const result = await verifier.call(
            this.finalityVerifier ? this : adapter,
            clone(message)
        );

        if (
            result !== true &&
            result?.finalized !== true
        ) {

            throw createError(
                "SOURCE_NOT_FINALIZED"
            );

        }

        return result;

    }

    /*
    ==========================================
    VALIDATOR ATTESTATIONS
    ==========================================
    */

    async verifyAttestations(message) {

        const verifier =
            this.attestationVerifier;

        if (typeof verifier !== "function") {

            throw createError(
                "ATTESTATION_VERIFIER_UNAVAILABLE"
            );

        }

        const result = await verifier(
            clone(message),
            this.validators
        );

        if (
            result !== true &&
            result?.approved !== true
        ) {

            throw createError(
                "VALIDATOR_APPROVAL_FAILED"
            );

        }

        return result;

    }

    /*
    ==========================================
    RECEIVE
    ==========================================
    */

    async receive(message) {

        await this._ensureInitialized();

        this._assertOperational();

        if (
            !message ||
            typeof message !== "object"
        ) {

            throw createError(
                "INVALID_MESSAGE"
            );

        }

        const incoming = clone(message);

        const id = requiredString(
            incoming.id,
            "message_id"
        );

        const nonce = requiredString(
            incoming.nonce,
            "nonce"
        );

        const source = requiredString(
            incoming.source,
            "source"
        );

        const destination = requiredString(
            incoming.destination,
            "destination"
        );

        if (
            destination !== "bxs" &&
            destination !== "bxs-mainnet"
        ) {

            throw createError(
                "INVALID_DESTINATION_NETWORK"
            );

        }

        if (!this.verify(incoming)) {

            this.metrics.rejected++;

            throw createError(
                "INVALID_MESSAGE_HASH"
            );

        }

        if (this.exists(id)) {

            this.metrics.replayBlocked++;

            throw createError(
                "DUPLICATE_MESSAGE_ID"
            );

        }

        return this._withLock(
            `receive:${id}`,
            async () => {

                if (this.exists(id)) {

                    throw createError(
                        "DUPLICATE_MESSAGE_ID"
                    );

                }

                const adapter =
                    this.adapters?.get?.(source);

                if (!adapter) {

                    throw createError(
                        "SOURCE_ADAPTER_NOT_FOUND"
                    );

                }

                /*
                Verify source transaction.
                */

                const proof =
                    await this.verifySource(
                        incoming,
                        adapter
                    );

                incoming.status =
                    STATUS.SOURCE_DETECTED;

                incoming.validation = {
                    proofVerified: true,
                    proofResult: clone(proof),
                    verifiedAt: Date.now()
                };

                await this.transitionExternal(
                    incoming,
                    STATUS.CONFIRMING
                );

                /*
                Verify source finality.
                */

                const finality =
                    await this.verifyFinality(
                        incoming,
                        adapter
                    );

                incoming.finality = {
                    finalized: true,
                    result: clone(finality),
                    verifiedAt: Date.now()
                };

                await this.transitionExternal(
                    incoming,
                    STATUS.SOURCE_FINALIZED
                );

                /*
                Verify validator attestations.
                */

                await this.verifyAttestations(
                    incoming
                );

                await this.transitionExternal(
                    incoming,
                    STATUS.VALIDATOR_APPROVED
                );

                await this.transitionExternal(
                    incoming,
                    STATUS.READY
                );

                /*
                Claim nonce and source event.
                */

                try {

                    await this._claim(
                        `${NONCE_PREFIX}${nonce}`,
                        id
                    );

                    if (incoming.idempotencyKey) {

                        await this._claim(
                            `${IDEMPOTENCY_PREFIX}${incoming.idempotencyKey}`,
                            id
                        );

                        this.idempotencyKeys.set(
                            incoming.idempotencyKey,
                            id
                        );

                    }

                } catch (error) {

                    this.metrics.replayBlocked++;

                    throw error;

                }

                incoming.receivedAt = Date.now();

                incoming.updatedAt = Date.now();

                this.messages.set(id, incoming);

                this.nonces.add(nonce);

                this.metrics.received++;

                this.metrics.proofVerified++;

                this.metrics.finalized++;

                this.metrics.validatorApproved++;

                await this.persist();

                return clone(incoming);

            }
        );

    }

    /*
    ==========================================
    EXTERNAL TRANSITION
    ==========================================
    */

    async transitionExternal(message, nextStatus) {

        const current = message.status;

        const allowed =
            ALLOWED_TRANSITIONS[current] || [];

        if (!allowed.includes(nextStatus)) {

            throw createError(
                "INVALID_STATUS_TRANSITION",
                `${current} -> ${nextStatus}`
            );

        }

        message.status = nextStatus;

        message.updatedAt = Date.now();

        if (!Array.isArray(message.history)) {
            message.history = [];
        }

        message.history.push({

            from: current,

            to: nextStatus,

            timestamp: Date.now()

        });

    }

    /*
    ==========================================
    SETTLEMENT
    ==========================================
    */

    async settle(id) {

        await this._ensureInitialized();

        this._assertOperational();

        return this._withLock(
            `settle:${id}`,
            async () => {

                const message = this.get(id);

                if (!message) {

                    throw createError(
                        "MESSAGE_NOT_FOUND"
                    );

                }

                if (message.status !== STATUS.READY) {

                    throw createError(
                        "MESSAGE_NOT_READY_FOR_SETTLEMENT"
                    );

                }

                if (
                    typeof this.settlement?.execute !==
                    "function"
                ) {

                    throw createError(
                        "SETTLEMENT_ENGINE_UNAVAILABLE"
                    );

                }

                await this.transition(
                    id,
                    STATUS.EXECUTING
                );

                try {

                    const result =
                        await this.settlement.execute(
                            clone(message)
                        );

                    if (
                        result !== true &&
                        result?.confirmed !== true
                    ) {

                        throw createError(
                            "SETTLEMENT_NOT_CONFIRMED"
                        );

                    }

                    message.settlement = {

                        confirmed: true,

                        transactionHash:
                            result?.transactionHash || null,

                        blockHash:
                            result?.blockHash || null,

                        completedAt: Date.now()

                    };

                    await this.transition(
                        id,
                        STATUS.COMPLETED,
                        {
                            settlementConfirmed: true
                        }
                    );

                    this.metrics.settled++;

                    this.metrics.delivered++;

                    await this.persist();

                    return clone(message);

                } catch (error) {

                    message.error = error.message;

                    await this.transition(
                        id,
                        STATUS.FAILED,
                        {
                            reason: error.code ||
                                "SETTLEMENT_FAILED"
                        }
                    );

                    this.metrics.failed++;

                    await this.persist();

                    throw error;

                }

            }
        );

    }

    /*
    ==========================================
    DELIVER
    ==========================================
    */

    async deliver(id) {

        await this._ensureInitialized();

        const message = this.get(id);

        if (!message) {
            return null;
        }

        /*
        Delivery is transport acknowledgment only.
        It is NOT financial settlement.
        */

        if (
            ![
                STATUS.SENT,
                STATUS.RECEIVED
            ].includes(message.status)
        ) {

            throw createError(
                "MESSAGE_NOT_DELIVERABLE"
            );

        }

        message.status = STATUS.DELIVERED;

        message.deliveredAt = Date.now();

        message.updatedAt = Date.now();

        this.metrics.delivered++;

        await this.persist();

        return clone(message);

    }

    /*
    ==========================================
    FAIL
    ==========================================
    */

    async fail(id, reason) {

        await this._ensureInitialized();

        const message = this.get(id);

        if (!message) {
            return null;
        }

        if (
            TERMINAL_STATUSES.has(
                message.status
            ) ||
            message.status === STATUS.COMPLETED
        ) {

            throw createError(
                "CANNOT_FAIL_TERMINAL_MESSAGE"
            );

        }

        message.status = STATUS.FAILED;

        message.error =
            String(reason || "UNKNOWN_ERROR");

        message.failedAt = Date.now();

        message.updatedAt = Date.now();

        this.metrics.failed++;

        await this.persist();

        return clone(message);

    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {

        await this._ensureInitialized();

        this._assertOperational();

        const message = this.get(id);

        if (!message) {
            return null;
        }

        if (
            ![
                STATUS.FAILED,
                STATUS.RETRYING
            ].includes(message.status)
        ) {

            throw createError(
                "MESSAGE_NOT_RETRYABLE"
            );

        }

        const maxAttempts =
            this.config.retry?.maxAttempts ??
            this.config.RETRY?.MAX_RETRIES ??
            5;

        if (message.attempts >= maxAttempts) {

            throw createError(
                "MAX_RETRIES_EXCEEDED"
            );

        }

        await this.transition(
            id,
            STATUS.RETRYING
        );

        const adapter =
            this.adapters?.get?.(
                message.destination
            );

        if (!adapter?.send) {

            throw createError(
                "DESTINATION_ADAPTER_NOT_FOUND"
            );

        }

        try {

            const result =
                await adapter.send(
                    clone(message)
                );

            message.attempts++;

            message.status = STATUS.SENT;

            message.sentAt = Date.now();

            message.destinationTransaction =
                result?.transactionHash || null;

            message.updatedAt = Date.now();

            this.metrics.retries++;

            await this.persist();

            return clone(message);

        } catch (error) {

            message.status = STATUS.FAILED;

            message.error = error.message;

            message.updatedAt = Date.now();

            await this.persist();

            throw error;

        }

    }

    /*
    ==========================================
    CANCEL
    ==========================================
    */

    async cancel(id, reason = "CANCELLED_BY_OPERATOR") {

        const message = this.get(id);

        if (!message) {
            return null;
        }

        if (
            TERMINAL_STATUSES.has(message.status) ||
            message.status === STATUS.COMPLETED
        ) {

            throw createError(
                "MESSAGE_ALREADY_FINALIZED"
            );

        }

        return this.transition(
            id,
            STATUS.CANCELLED,
            { reason }
        );

    }

    /*
    ==========================================
    REPLAY CHECK
    ==========================================
    */

    replayed(nonce) {

        return this.nonces.has(nonce) ||
            this.list().some(
                message => message.nonce === nonce
            );

    }

    /*
    ==========================================
    QUERY METHODS
    ==========================================
    */

    get(id) {

        return this.messages.get(id) || null;

    }

    exists(id) {

        return this.messages.has(id);

    }

    list() {

        return Array.from(
            this.messages.values()
        );

    }

    pending() {

        return this.list().filter(
            message =>
                [
                    STATUS.PENDING,
                    STATUS.SOURCE_DETECTED,
                    STATUS.CONFIRMING,
                    STATUS.SOURCE_FINALIZED,
                    STATUS.PROOF_VERIFIED,
                    STATUS.VALIDATOR_APPROVED,
                    STATUS.READY,
                    STATUS.EXECUTING
                ].includes(message.status)
        );

    }

    delivered() {

        return this.list().filter(
            message =>
                message.status === STATUS.DELIVERED ||
                message.status === STATUS.COMPLETED
        );

    }

    failed() {

        return this.list().filter(
            message =>
                message.status === STATUS.FAILED
        );

    }

    search(keyword) {

        const query = String(keyword)
            .toLowerCase();

        return this.list().filter(message => {

            return [
                message.id,
                message.source,
                message.destination,
                message.hash,
                message.sourceTransaction,
                message.destinationTransaction
            ].some(value =>
                String(value || "")
                    .toLowerCase()
                    .includes(query)
            );

        });

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    statistics() {

        const messages = this.list();

        const counts = {};

        for (const status of Object.values(STATUS)) {
            counts[status] = messages.filter(
                message => message.status === status
            ).length;
        }

        return {

            total: messages.length,

            statuses: counts,

            sent: this.metrics.sent,

            received: this.metrics.received,

            delivered: this.metrics.delivered,

            settled: this.metrics.settled,

            failed: this.metrics.failed,

            rejected: this.metrics.rejected,

            replayBlocked: this.metrics.replayBlocked,

            proofVerified: this.metrics.proofVerified,

            finalized: this.metrics.finalized,

            validatorApproved:
                this.metrics.validatorApproved,

            retries: this.metrics.retries

        };

    }

    /*
    ==========================================
    PAUSE / RESUME
    ==========================================
    */

    pause() {

        this.paused = true;

        return true;

    }

    resume() {

        if (
            this.config.security?.emergencyPause === true ||
            this.config.SECURITY?.EMERGENCY_PAUSE === true
        ) {

            throw createError(
                "EMERGENCY_PAUSE_ACTIVE"
            );

        }

        this.paused = false;

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: this.initialized,

            service: "bridge-messages",

            version: VERSION,

            paused: this.paused,

            messages: this.messages.size,

            storageAvailable: Boolean(this.storage),

            proofVerifierAvailable:
                typeof this.proofVerifier === "function",

            finalityVerifierAvailable:
                typeof this.finalityVerifier === "function",

            attestationVerifierAvailable:
                typeof this.attestationVerifier === "function",

            settlementAvailable:
                typeof this.settlement?.execute === "function",

            statistics: this.statistics(),

            timestamp: Date.now()

        };

    }

}

/*
========================================================
EXPORT
========================================================
*/

BridgeMessages.STATUS = STATUS;

BridgeMessages.VERSION = VERSION;

module.exports = BridgeMessages;
