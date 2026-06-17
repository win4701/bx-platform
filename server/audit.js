"use strict";

/*
=====================================================
BXS NETWORK
AUDIT ENGINE
Version: 3.0.0
=====================================================
*/

const crypto = require("crypto");
const EventEmitter = require("events");

class BXAudit extends EventEmitter {

    constructor(database = null) {

        super();

        this.db = database;

        this.buffer = [];

        this.maxBufferSize = 1000;

        this.criticalActions = new Set([

            "TREASURY_TRANSFER",
            "BRIDGE_TRANSFER",
            "ASSET_MINT",
            "ASSET_BURN",
            "VALIDATOR_SLASH",
            "VALIDATOR_REMOVE",
            "NETWORK_PAUSE",
            "NETWORK_RESUME",
            "ROLE_ASSIGN",
            "ROLE_REVOKE",
            "ROOT_ADMIN_LOGIN"

        ]);

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    generateHash(record) {

        return crypto
            .createHash("sha256")
            .update(
                JSON.stringify(record)
            )
            .digest("hex");

    }

    /*
    ==========================================
    LOG EVENT
    ==========================================
    */

    async log(event = {}) {

        const record = {

            id:
                crypto.randomUUID(),

            action:
                event.action ||

                "UNKNOWN",

            category:
                event.category ||

                "SYSTEM",

            actor:
                event.actor ||

                null,

            role:
                event.role ||

                null,

            target:
                event.target ||

                null,

            status:
                event.status ||

                "SUCCESS",

            severity:
                event.severity ||

                "INFO",

            ip:
                event.ip ||

                null,

            userAgent:
                event.userAgent ||

                null,

            metadata:
                event.metadata ||

                {},

            timestamp:
                Date.now()

        };

        record.hash =
            this.generateHash(
                record
            );

        this.buffer.push(
            record
        );

        if (

            this.db &&
            this.db.audit

        ) {

            await this.db.audit.insert(
                record
            );

        }

        if (

            this.buffer.length >
            this.maxBufferSize

        ) {

            this.buffer.shift();

        }

        if (

            this.criticalActions.has(
                record.action
            )

        ) {

            this.emit(
                "critical",
                record
            );

        }

        this.emit(
            "audit",
            record
        );

        return record;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(filters = {}) {

        if (

            this.db &&
            this.db.audit

        ) {

            return this.db.audit.find(
                filters
            );

        }

        return this.buffer.filter(

            record => {

                if (

                    filters.action &&
                    record.action !==
                    filters.action

                ) {

                    return false;

                }

                if (

                    filters.actor &&
                    record.actor !==
                    filters.actor

                ) {

                    return false;

                }

                if (

                    filters.category &&
                    record.category !==
                    filters.category

                ) {

                    return false;

                }

                return true;

            }

        );

    }

    /*
    ==========================================
    GET BY ID
    ==========================================
    */

    async get(id) {

        if (

            this.db &&
            this.db.audit

        ) {

            return this.db.audit.findOne({
                id
            });

        }

        return this.buffer.find(

            r => r.id === id

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(record) {

        const hash =
            this.generateHash({

                ...record,

                hash: undefined

            });

        return hash === record.hash;

    }

    /*
    ==========================================
    CRITICAL EVENTS
    ==========================================
    */

    async criticalEvents() {

        return this.search({
            severity:
                "CRITICAL"
        });

    }

    /*
    ==========================================
    SECURITY EVENTS
    ==========================================
    */

    async securityEvents() {

        return this.search({
            category:
                "SECURITY"
        });

    }

    /*
    ==========================================
    ADMIN EVENTS
    ==========================================
    */

    async adminEvents() {

        return this.search({
            category:
                "ADMIN"
        });

    }

    /*
    ==========================================
    TREASURY EVENTS
    ==========================================
    */

    async treasuryEvents() {

        return this.search({
            category:
                "TREASURY"
        });

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const records =
            this.buffer;

        return {

            totalEvents:
                records.length,

            criticalEvents:

                records.filter(

                    r =>

                        r.severity ===
                        "CRITICAL"

                ).length,

            failedEvents:

                records.filter(

                    r =>

                        r.status ===
                        "FAILED"

                ).length,

            successfulEvents:

                records.filter(

                    r =>

                        r.status ===
                        "SUCCESS"

                ).length

        };

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    async export() {

        return {

            generatedAt:
                Date.now(),

            records:
                this.buffer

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

            bufferSize:
                this.buffer.length,

            criticalActions:
                this.criticalActions.size

        };

    }

    /*
    ==========================================
    CLEAR BUFFER
    ==========================================
    */

    clearBuffer() {

        this.buffer = [];

        return true;

    }

}

module.exports = BXAudit;
