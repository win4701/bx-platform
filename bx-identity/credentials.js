"use strict";

/*
====================================================
BXS NETWORK
VERIFIABLE CREDENTIALS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class CredentialsManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.credentials =
            new Map();

        this.byHolder =
            new Map();

        this.byIssuer =
            new Map();

        this.byType =
            new Map();

        this.revoked =
            new Set();

        this.metrics = {

            issued: 0,

            verified: 0,

            revoked: 0,

            expired: 0

        };

    }

    /*
    ==========================================
    ISSUE
    ==========================================
    */

    async issue(credential = {}) {

        const id =
            credential.id ||
            crypto.randomUUID();

        const record = {

            id,

            issuer:
                credential.issuer,

            holder:
                credential.holder,

            type:
                credential.type ||
                "GENERAL",

            claims:
                credential.claims || {},

            issuedAt:
                Date.now(),

            expiresAt:
                credential.expiresAt || null,

            status:
                "ACTIVE"

        };

        record.hash =
            this.hash(record);

        this.credentials.set(
            id,
            record
        );

        this.index(record);

        this.metrics.issued++;

        await this.persist(record);

        return record;

    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    index(record) {

        if (!this.byHolder.has(record.holder)) {

            this.byHolder.set(
                record.holder,
                []
            );

        }

        this.byHolder
            .get(record.holder)
            .push(record.id);

        if (!this.byIssuer.has(record.issuer)) {

            this.byIssuer.set(
                record.issuer,
                []
            );

        }

        this.byIssuer
            .get(record.issuer)
            .push(record.id);

        if (!this.byType.has(record.type)) {

            this.byType.set(
                record.type,
                []
            );

        }

        this.byType
            .get(record.type)
            .push(record.id);

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        const credential =
            this.credentials.get(id);

        if (!credential) {

            return false;

        }

        if (

            credential.status !==
            "ACTIVE"

        ) {

            return false;

        }

        if (

            credential.expiresAt &&

            Date.now() >

            credential.expiresAt

        ) {

            credential.status =
                "EXPIRED";

            this.metrics.expired++;

            return false;

        }

        if (

            this.revoked.has(id)

        ) {

            return false;

        }

        const hash =
            this.hash({

                ...credential,

                hash: undefined

            });

        if (

            hash !==
            credential.hash

        ) {

            return false;

        }

        this.metrics.verified++;

        return true;

    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    revoke(id) {

        const credential =
            this.credentials.get(id);

        if (!credential) {

            return false;

        }

        credential.status =
            "REVOKED";

        this.revoked.add(id);

        this.metrics.revoked++;

        return true;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(id) {

        return this.credentials.get(
            id
        ) || null;

    }

    holder(address) {

        const ids =

            this.byHolder.get(
                address
            ) || [];

        return ids.map(

            id =>

                this.get(id)

        );

    }

    issuer(address) {

        const ids =

            this.byIssuer.get(
                address
            ) || [];

        return ids.map(

            id =>

                this.get(id)

        );

    }

    type(type) {

        const ids =

            this.byType.get(
                type
            ) || [];

        return ids.map(

            id =>

                this.get(id)

        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return Array.from(

            this.credentials.values()

        )

        .filter(

            credential =>

                credential.id
                    .toLowerCase()
                    .includes(keyword)

                ||

                credential.holder
                    .toLowerCase()
                    .includes(keyword)

                ||

                credential.issuer
                    .toLowerCase()
                    .includes(keyword)

                ||

                credential.type
                    .toLowerCase()
                    .includes(keyword)

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.credentials.values()

        );

    }

    active() {

        return this.list()

            .filter(

                credential =>

                    credential.status ===
                    "ACTIVE"

            );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {

        this.revoked.delete(id);

        return this.credentials.delete(
            id
        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(record) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `credential:${record.id}`,

            record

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

            "identity.credentials",

            this.list()

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(data) {

        const copy = {

            ...data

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
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            credentials:
                this.credentials.size,

            active:
                this.active().length,

            revoked:
                this.revoked.size,

            issued:
                this.metrics.issued,

            verified:
                this.metrics.verified,

            expired:
                this.metrics.expired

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

            credentials:
                this.credentials.size,

            revoked:
                this.revoked.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = CredentialsManager;
