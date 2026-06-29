"use strict";

/*
====================================================
BXS NETWORK
BRIDGE MESSAGES ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class BridgeMessages {

    constructor(options = {}) {

        this.adapters =
            options.adapters;

        this.validators =
            options.validators;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.messages =
            new Map();

        this.metrics = {

            sent: 0,

            received: 0,

            delivered: 0,

            failed: 0,

            replayBlocked: 0

        };

    }

    /*
    ==========================================
    SEND
    ==========================================
    */

    async send(data = {}) {

        const adapter =

            this.adapters
                ?.get(data.destination);

        if (!adapter) {

            throw new Error(
                "DESTINATION_ADAPTER_NOT_FOUND"
            );

        }

        const message = {

            id:
                crypto.randomUUID(),

            nonce:

                crypto.randomBytes(8)
                    .toString("hex"),

            source:
                data.source,

            destination:
                data.destination,

            type:
                data.type ||

                "TRANSFER",

            payload:
                data.payload ||

                {},

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        message.hash =
            this.hash(message);

        await adapter.send?.(
            message
        );

        message.status =
            "SENT";

        message.sentAt =
            Date.now();

        this.messages.set(

            message.id,

            message

        );

        this.metrics.sent++;

        await this.persist();

        return message;

    }

    /*
    ==========================================
    RECEIVE
    ==========================================
    */

    async receive(message) {

        if (

            this.replayed(
                message.nonce
            )

        ) {

            this.metrics.replayBlocked++;

            throw new Error(
                "REPLAY_ATTACK"
            );

        }

        if (

            !this.verify(
                message
            )

        ) {

            this.metrics.failed++;

            throw new Error(
                "INVALID_MESSAGE"
            );

        }

        message.status =
            "RECEIVED";

        message.receivedAt =
            Date.now();

        this.messages.set(

            message.id,

            message

        );

        this.metrics.received++;

        await this.persist();

        return message;

    }

    /*
    ==========================================
    DELIVER
    ==========================================
    */

    async deliver(id) {

        const message =
            this.get(id);

        if (!message) {

            return null;

        }

        message.status =
            "DELIVERED";

        message.deliveredAt =
            Date.now();

        this.metrics.delivered++;

        await this.persist();

        return message;

    }

    /*
    ==========================================
    FAIL
    ==========================================
    */

    async fail(

        id,

        reason

    ) {

        const message =
            this.get(id);

        if (!message) {

            return null;

        }

        message.status =
            "FAILED";

        message.reason =
            reason;

        message.failedAt =
            Date.now();

        this.metrics.failed++;

        await this.persist();

        return message;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(message) {

        return (

            message.hash ===

            this.hash({

                ...message,

                hash: undefined

            })

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(message) {

        const copy = {

            ...message

        };

        delete copy.hash;

        return crypto

            .createHash("sha256")

            .update(

                JSON.stringify(copy)

            )

            .digest("hex");

    }

    /*
    ==========================================
    REPLAY
    ==========================================
    */

    replayed(nonce) {

        return this.list()

            .some(

                message =>

                    message.nonce ===
                    nonce

            );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.messages.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.messages.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.messages.values()

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {

        return this.list()

            .filter(

                message =>

                    message.status ===
                    "PENDING"

            );

    }

    /*
    ==========================================
    DELIVERED
    ==========================================
    */

    delivered() {

        return this.list()

            .filter(

                message =>

                    message.status ===
                    "DELIVERED"

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            String(keyword)
                .toLowerCase();

        return this.list()

            .filter(

                message =>

                    message.id
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    message.source
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    message.destination
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    message.hash
                        ?.toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "bridge.messages",

            this.list()

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;

        }

        await this.cache.set(

            "bridge.messages",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.messages.size,

            sent:
                this.metrics.sent,

            received:
                this.metrics.received,

            delivered:
                this.metrics.delivered,

            failed:
                this.metrics.failed,

            replayBlocked:
                this.metrics.replayBlocked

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

            service:
                "bridge-messages",

            messages:
                this.messages.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = BridgeMessages;
