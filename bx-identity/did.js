"use strict";

/*
====================================================
BXS NETWORK
DECENTRALIZED IDENTIFIER (DID)
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class DIDManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.prefix =
            this.config.PREFIX ||
            "did:bxs";

        this.network =
            this.config.NETWORK ||
            "mainnet";

        this.documents =
            new Map();

        this.controllers =
            new Map();

        this.services =
            new Map();

        this.metrics = {

            created: 0,

            updated: 0,

            revoked: 0,

            resolved: 0,

            verified: 0

        };

    }

    /*
    ==========================================
    CREATE DID
    ==========================================
    */

    async create({

        address,

        publicKey,

        controller,

        services = [],

        metadata = {}

    }) {

        const id =
            `${this.prefix}:${address}`;

        const document = {

            id,

            network:
                this.network,

            address,

            controller:
                controller ||
                address,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now(),

            status:
                "ACTIVE",

            verificationMethod: [

                {

                    id:
                        `${id}#key-1`,

                    type:
                        "Ed25519VerificationKey2020",

                    controller:
                        controller ||
                        address,

                    publicKey

                }

            ],

            authentication: [

                `${id}#key-1`

            ],

            assertionMethod: [

                `${id}#key-1`

            ],

            capabilityInvocation: [

                `${id}#key-1`

            ],

            capabilityDelegation: [

                `${id}#key-1`

            ],

            service:
                services,

            metadata

        };

        document.hash =
            this.hash(document);

        this.documents.set(
            id,
            document
        );

        this.controllers.set(

            address,

            id

        );

        this.metrics.created++;

        await this.persist(
            document
        );

        return document;

    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(id) {

        const doc =
            this.documents.get(id);

        if (!doc) {

            return null;

        }

        this.metrics.resolved++;

        return doc;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(

        id,

        updates

    ) {

        const doc =
            this.resolve(id);

        if (!doc) {

            return false;

        }

        Object.assign(

            doc,

            updates

        );

        doc.updatedAt =
            Date.now();

        doc.hash =
            this.hash(doc);

        this.metrics.updated++;

        await this.persist(
            doc
        );

        return true;

    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    revoke(id) {

        const doc =
            this.resolve(id);

        if (!doc) {

            return false;

        }

        doc.status =
            "REVOKED";

        doc.updatedAt =
            Date.now();

        this.metrics.revoked++;

        return true;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        const doc =
            this.resolve(id);

        if (!doc) {

            return false;

        }

        const hash =
            this.hash({

                ...doc,

                hash: undefined

            });

        const valid =
            hash === doc.hash &&
            doc.status === "ACTIVE";

        if (valid) {

            this.metrics.verified++;

        }

        return valid;

    }

    /*
    ==========================================
    SERVICE
    ==========================================
    */

    addService(

        id,

        service

    ) {

        const doc =
            this.resolve(id);

        if (!doc) {

            return false;

        }

        doc.service.push(

            service

        );

        doc.updatedAt =
            Date.now();

        return true;

    }

    removeService(

        id,

        serviceId

    ) {

        const doc =
            this.resolve(id);

        if (!doc) {

            return false;

        }

        doc.service =

            doc.service.filter(

                s =>

                    s.id !==
                    serviceId

            );

        doc.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    CONTROLLER
    ==========================================
    */

    controller(

        address

    ) {

        const id =
            this.controllers.get(
                address
            );

        return id

            ? this.resolve(id)

            : null;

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

            this.documents.values()

        )

        .filter(

            doc =>

                doc.id
                    .toLowerCase()
                    .includes(keyword)

                ||

                doc.address
                    .toLowerCase()
                    .includes(keyword)

                ||

                doc.controller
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

            this.documents.values()

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {

        return this.documents.delete(
            id
        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(document) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `did:${document.id}`,

            document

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

            "identity.did",

            this.list()

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(document) {

        const copy = {

            ...document

        };

        delete copy.hash;

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                JSON.stringify(copy)

            )

            .digest(
                "hex"
            );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            documents:
                this.documents.size,

            created:
                this.metrics.created,

            updated:
                this.metrics.updated,

            revoked:
                this.metrics.revoked,

            resolved:
                this.metrics.resolved,

            verified:
                this.metrics.verified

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

            documents:
                this.documents.size,

            network:
                this.network,

            timestamp:
                Date.now()

        };

    }

}

module.exports = DIDManager;
