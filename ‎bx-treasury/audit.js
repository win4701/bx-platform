"use strict";

/*
====================================================
BXS NETWORK
AUDIT ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class AuditEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.logs = [];

        this.config =
            options.config || {};

        this.maxLogs =

            this.config
                ?.AUDIT
                ?.MAX_LOGS ||

            100000;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(payload) {

        return crypto

            .createHash("sha256")

            .update(
                JSON.stringify(payload)
            )

            .digest("hex");

    }

    /*
    ==========================================
    RECORD
    ==========================================
    */

    async record(event = {}) {

        const previousHash =

            this.logs.length > 0

                ? this.logs[
                    this.logs.length - 1
                  ].hash

                : "GENESIS";

        const entry = {

            id:
                crypto.randomUUID(),

            type:
                event.type ||

                "UNKNOWN",

            actor:
                event.actor ||

                "SYSTEM",

            target:
                event.target ||

                null,

            amount:
                event.amount ||

                null,

            metadata:
                event.metadata ||

                {},

            timestamp:
                event.timestamp ||

                Date.now(),

            previousHash

        };

        entry.hash =
            this.hash(entry);

        this.logs.push(
            entry
        );

        if (
            this.logs.length >
            this.maxLogs
        ) {

            this.logs.shift();
        }

        this.emit(
            "audit.recorded",
            entry
        );

        return entry;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(logId) {

        return this.logs.find(

            log =>
                log.id === logId

        ) || null;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(filters = {}) {

        return this.logs.filter(log => {

            if (

                filters.type &&

                log.type !==
                filters.type

            ) {

                return false;
            }

            if (

                filters.actor &&

                log.actor !==
                filters.actor

            ) {

                return false;
            }

            if (

                filters.target &&

                log.target !==
                filters.target

            ) {

                return false;
            }

            return true;

        });

    }

    /*
    ==========================================
    RECENT
    ==========================================
    */

    recent(limit = 100) {

        return this.logs

            .slice(-limit)

            .reverse();

    }

    /*
    ==========================================
    VERIFY CHAIN
    ==========================================
    */

    verify() {

        for (

            let i = 0;

            i < this.logs.length;

            i++

        ) {

            const current =
                this.logs[i];

            const expectedHash =

                this.hash({

                    id:
                        current.id,

                    type:
                        current.type,

                    actor:
                        current.actor,

                    target:
                        current.target,

                    amount:
                        current.amount,

                    metadata:
                        current.metadata,

                    timestamp:
                        current.timestamp,

                    previousHash:
                        current.previousHash

                });

            if (

                expectedHash !==
                current.hash

            ) {

                return false;
            }

            if (i > 0) {

                const previous =
                    this.logs[i - 1];

                if (

                    current.previousHash !==
                    previous.hash

                ) {

                    return false;
                }

            }

        }

        return true;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export() {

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

        const logs =
            JSON.parse(payload);

        if (

            !Array.isArray(logs)

        ) {

            throw new Error(
                "Invalid audit file"
            );

        }

        this.logs = logs;

        return true;

    }

    /*
    ==========================================
    REPORT
    ==========================================
    */

    report() {

        const grouped = {};

        for (

            const log

            of this.logs

        ) {

            grouped[
                log.type
            ] =

                (
                    grouped[
                        log.type
                    ] || 0
                ) + 1;

        }

        return {

            totalLogs:
                this.logs.length,

            verified:
                this.verify(),

            events:
                grouped,

            generatedAt:
                Date.now()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            logs:
                this.logs.length,

            verified:
                this.verify(),

            latest:

                this.logs.length

                    ? this.logs[
                        this.logs.length - 1
                      ].timestamp

                    : null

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

            verified:
                this.verify(),

            logs:
                this.logs.length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = AuditEngine;
