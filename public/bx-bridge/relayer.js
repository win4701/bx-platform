
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE RELAYER ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Relayer {

    constructor(options = {}) {
        this.adapters = options.adapters;
        this.messages = options.messages;
        this.validators = options.validators;
        this.storage = options.storage;
        this.cache = options.cache;
        this.config = options.config || {};

        this.running = false;
        this.initialized = false;
        this.initializing = null;

        this.queue = [];
        this.history = new Map();

        this.processing = false;
        this.processPromise = null;
        this.activeRelays = new Map();

        this.storageKey = "bridge.relayer";
        this.cacheKey = "bridge.relayer";

        this.maxRetries = this.config.MAX_RETRIES ?? 3;
        this.maxQueueSize = this.config.MAX_QUEUE_SIZE ?? 10000;

        this.metrics = {
            queued: 0,
            relayed: 0,
            succeeded: 0,
            failed: 0,
            retries: 0
        };

        this.idempotencyKeys = new Map();
    }

    /*
    ==========================================
    HELPERS
    ==========================================
    */

    clone(value) {
        if (value === undefined || value === null) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    createError(code, message = code) {
        const error = new Error(message);
        error.code = code;
        return error;
    }

    requireRunning() {
        if (!this.running) {
            throw this.createError("RELAYER_OFFLINE");
        }
    }

    validateMessage(message) {
        if (
            !message ||
            typeof message !== "object" ||
            Array.isArray(message)
        ) {
            throw this.createError("INVALID_RELAY_MESSAGE");
        }

        if (
            typeof message.destination !== "string" ||
            !message.destination.trim()
        ) {
            throw this.createError("INVALID_RELAY_DESTINATION");
        }

        return this.clone(message);
    }

    getAdapter(destination) {
        if (typeof this.adapters?.get !== "function") {
            throw this.createError("ADAPTER_REGISTRY_UNAVAILABLE");
        }

        const adapter = this.adapters.get(destination);

        if (!adapter) {
            throw this.createError("DESTINATION_ADAPTER_NOT_FOUND");
        }

        if (typeof adapter.broadcast !== "function") {
            throw this.createError("ADAPTER_BROADCAST_UNAVAILABLE");
        }

        return adapter;
    }

    recalculateMetrics() {
        const records = Array.from(this.history.values());

        this.metrics.queued = this.queue.length;

        this.metrics.relayed = records.filter(
            item => item.status === "SUCCESS"
        ).length;

        this.metrics.succeeded = this.metrics.relayed;

        this.metrics.failed = records.filter(
            item => item.status === "FAILED"
        ).length;
    }

    /*
    ==========================================
    INITIALIZATION
    ==========================================
    */

    async initialize() {
        if (this.initialized) {
            return this.statistics();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = this._initialize();

        try {
            return await this.initializing;
        } finally {
            this.initializing = null;
        }
    }

    async _initialize() {
        let stored = null;

        if (this.storage) {
            if (typeof this.storage.get !== "function") {
                throw this.createError("INVALID_RELAYER_STORAGE");
            }

            stored = await this.storage.get(this.storageKey);
        }

        let history = [];
        let queue = [];

        // Backward compatibility with V3 array storage.
        if (Array.isArray(stored)) {
            history = stored;
        } else if (stored && typeof stored === "object") {
            history = stored.history || [];
            queue = stored.queue || [];
        }

        if (!Array.isArray(history) || !Array.isArray(queue)) {
            throw this.createError("INVALID_STORED_RELAYER_DATA");
        }

        const restoredHistory = new Map();
        const restoredKeys = new Map();

        for (const item of history) {
            if (
                !item ||
                typeof item.id !== "string" ||
                !item.id
            ) {
                throw this.createError("INVALID_STORED_RELAY");
            }

            if (restoredHistory.has(item.id)) {
                throw this.createError("DUPLICATE_STORED_RELAY");
            }

            const relay = this.clone(item);

            // Interrupted PROCESSING relays need reconciliation.
            if (relay.status === "PROCESSING") {
                relay.status = "PENDING_RECONCILIATION";
                relay.recoveredAt = Date.now();
            }

            restoredHistory.set(relay.id, relay);

            if (relay.idempotencyKey) {
                restoredKeys.set(relay.idempotencyKey, relay.id);
            }
        }

        const restoredQueue = [];

        for (const item of queue) {
            if (
                !item ||
                typeof item.id !== "string" ||
                !item.destination
            ) {
                throw this.createError("INVALID_STORED_QUEUE_ITEM");
            }

            const queued = this.clone(item);

            if (queued.status === "PROCESSING") {
                queued.status = "PENDING";
            }

            restoredQueue.push(queued);
        }

        this.history = restoredHistory;
        this.queue = restoredQueue;
        this.idempotencyKeys = restoredKeys;

        this.recalculateMetrics();

        this.initialized = true;

        await this.warmCache();

        return this.statistics();
    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {
        if (this.running) {
            return true;
        }

        await this.initialize();

        this.running = true;

        return true;
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {
        this.running = false;

        // Wait for the current queue processor to finish
        // its current relay before returning.
        if (this.processPromise) {
            await this.processPromise;
        }

        await this.persist();

        return true;
    }

    /*
    ==========================================
    RELAY
    ==========================================
    */

    async relay(message) {
        this.requireRunning();

        const data = this.validateMessage(message);
        const adapter = this.getAdapter(data.destination);

        const idempotencyKey = data.idempotencyKey
            ? String(data.idempotencyKey).trim()
            : null;

        if (idempotencyKey) {
            const existingId = this.idempotencyKeys.get(idempotencyKey);

            if (existingId) {
                const existing = this.history.get(existingId);

                if (existing) {
                    return this.clone(existing);
                }
            }
        }

        const relay = {
            ...data,

            id: crypto.randomUUID(),

            status: "PROCESSING",

            attempts: data.attempts || 0,

            createdAt: Date.now(),
            updatedAt: Date.now(),

            txHash: null,
            error: null
        };

        delete relay.queuedAt;

        this.history.set(relay.id, relay);

        if (idempotencyKey) {
            this.idempotencyKeys.set(idempotencyKey, relay.id);
        }

        try {
            await this.persist();
        } catch (error) {
            this.history.delete(relay.id);

            if (idempotencyKey) {
                this.idempotencyKeys.delete(idempotencyKey);
            }

            throw error;
        }

        try {
            const txHash = await adapter.broadcast(
                this.clone(relay)
            );

            if (
                txHash === undefined ||
                txHash === null ||
                txHash === false
            ) {
                throw this.createError("RELAY_BROADCAST_FAILED");
            }

            relay.txHash = this.clone(txHash);
            relay.status = "SUCCESS";
            relay.completedAt = Date.now();
            relay.updatedAt = Date.now();

            await this.persist();

            this.metrics.relayed++;
            this.metrics.succeeded++;

            return this.clone(relay);

        } catch (error) {
            relay.status = "FAILED";
            relay.error = error.message;
            relay.failedAt = Date.now();
            relay.updatedAt = Date.now();

            try {
                await this.persist();
            } catch (persistenceError) {
                error.persistenceError = persistenceError.message;
                error.relayId = relay.id;
            }

            this.metrics.failed++;

            return this.clone(relay);
        }
    }

    /*
    ==========================================
    QUEUE
    ==========================================
    */

    enqueue(message) {
        const data = this.validateMessage(message);

        if (this.queue.length >= this.maxQueueSize) {
            throw this.createError("RELAYER_QUEUE_FULL");
        }

        const idempotencyKey = data.idempotencyKey
            ? String(data.idempotencyKey).trim()
            : null;

        if (idempotencyKey) {
            const existingId = this.idempotencyKeys.get(idempotencyKey);

            if (existingId) {
                const existing = this.history.get(existingId);

                if (existing) {
                    return this.clone(existing);
                }
            }

            const queued = this.queue.find(
                item => item.idempotencyKey === idempotencyKey
            );

            if (queued) {
                return this.clone(queued);
            }
        }

        const item = {
            ...data,

            id: crypto.randomUUID(),

            status: "PENDING",

            attempts: 0,

            queuedAt: Date.now()
        };

        this.queue.push(item);

        this.metrics.queued++;

        // The original API is synchronous.
        // Callers requiring durability should await persist().
        return this.clone(item);
    }

    /*
    ==========================================
    PROCESS QUEUE
    ==========================================
    */

    async process() {
        if (this.processPromise) {
            return this.processPromise;
        }

        this.processPromise = this._process();

        try {
            return await this.processPromise;
        } finally {
            this.processPromise = null;
            this.processing = false;
        }
    }

    async _process() {
        this.requireRunning();

        this.processing = true;

        while (this.running && this.queue.length > 0) {
            const item = this.queue.shift();

            item.status = "PROCESSING";
            item.startedAt = Date.now();

            this.activeRelays.set(item.id, item);

            try {
                const result = await this.relay(item);

                const historyRecord = this.history.get(result.id);

                if (historyRecord) {
                    historyRecord.queueId = item.id;
                }

                if (result.status === "FAILED") {
                    const attempts = (item.attempts || 0) + 1;

                    if (attempts <= this.maxRetries) {
                        item.attempts = attempts;
                        item.status = "PENDING";
                        item.lastError = result.error;
                        item.retryAt = Date.now();

                        this.queue.push(item);

                        this.metrics.retries++;
                    }
                }

            } catch (error) {
                item.status = "FAILED";
                item.error = error.message;
                item.failedAt = Date.now();

                this.metrics.failed++;
            } finally {
                this.activeRelays.delete(item.id);

                await this.persist();
            }
        }

        return true;
    }

    /*
    ==========================================
    RETRY
    ==========================================
    */

    async retry(id) {
        this.requireRunning();

        const relay = this.history.get(id);

        if (!relay) {
            return null;
        }

        if (relay.status !== "FAILED") {
            throw this.createError("RELAY_NOT_RETRYABLE");
        }

        const retryMessage = this.clone(relay);

        // Never reuse the old relay identifier.
        delete retryMessage.id;
        delete retryMessage.txHash;
        delete retryMessage.error;
        delete retryMessage.completedAt;
        delete retryMessage.failedAt;
        delete retryMessage.updatedAt;
        delete retryMessage.createdAt;
        delete retryMessage.status;

        retryMessage.attempts = (relay.attempts || 0) + 1;

        this.metrics.retries++;

        return this.relay(retryMessage);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {
        return this.clone(this.history.get(id) || null);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(this.history.values())
            .map(item => this.clone(item));
    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {
        return this.queue.map(item => this.clone(item));
    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {
        return Array.from(this.activeRelays.values())
            .map(item => this.clone(item));
    }

    /*
    ==========================================
    SUCCESSFUL
    ==========================================
    */

    successful() {
        return this.list().filter(
            relay => relay.status === "SUCCESS"
        );
    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {
        return this.list().filter(
            relay => relay.status === "FAILED"
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        const query = String(keyword ?? "").toLowerCase().trim();

        if (!query) {
            return [];
        }

        return this.list().filter(relay =>
            relay.id.toLowerCase().includes(query) ||
            String(relay.txHash ?? "").toLowerCase().includes(query) ||
            String(relay.destination ?? "").toLowerCase().includes(query) ||
            String(relay.source ?? "").toLowerCase().includes(query)
        );
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {
        const data = {
            history: this.list(),
            queue: this.queue.map(item => this.clone(item))
        };

        if (this.storage) {
            if (typeof this.storage.set !== "function") {
                throw this.createError("INVALID_RELAYER_STORAGE");
            }

            await this.storage.set(this.storageKey, data);
        }

        if (this.cache && typeof this.cache.set === "function") {
            await this.cache.set(this.cacheKey, data);
        }

        return true;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw this.createError("INVALID_RELAYER_CACHE");
        }

        await this.cache.set(this.cacheKey, {
            history: this.list(),
            queue: this.pending()
        });

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        const records = this.list();

        return {
            queued: this.queue.length,

            relayed: records.filter(
                item => item.status === "SUCCESS"
            ).length,

            succeeded: records.filter(
                item => item.status === "SUCCESS"
            ).length,

            failed: records.filter(
                item => item.status === "FAILED"
            ).length,

            retries: this.metrics.retries,

            pending: this.queue.length,

            active: this.activeRelays.size,

            processing: this.processing
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: this.running,

            initialized: this.initialized,

            service: "bridge-relayer",

            version: "4.2.0",

            pending: this.queue.length,

            history: this.history.size,

            active: this.activeRelays.size,

            statistics: this.statistics(),

            timestamp: Date.now()
        };
    }

}

module.exports = Relayer;
