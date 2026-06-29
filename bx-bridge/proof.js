"use strict";

/*
====================================================
BXS NETWORK
BRIDGE PROOF ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class BridgeProof {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.proofs =
            new Map();

        this.metrics = {

            created: 0,

            verified: 0,

            failed: 0,

            revoked: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const proof = {

            id:
                crypto.randomUUID(),

            sourceNetwork:
                data.sourceNetwork,

            destinationNetwork:
                data.destinationNetwork,

            transactionHash:
                data.transactionHash,

            blockHash:
                data.blockHash,

            blockHeight:
                data.blockHeight,

            merkleRoot:
                data.merkleRoot,

            receiptHash:
                data.receiptHash,

            validatorSignatures:
                data.validatorSignatures ||

                [],

            status:
                "VALID",

            createdAt:
                Date.now()

        };

        proof.hash =

            this.hash(proof);

        this.proofs.set(

            proof.id,

            proof

        );

        this.metrics.created++;

        await this.persist();

        return proof;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(input) {

        const proof =

            typeof input === "string"

                ? this.get(input)

                : input;

        if (!proof) {

            this.metrics.failed++;

            return false;

        }

        const valid =

            proof.hash ===

            this.hash({

                ...proof,

                hash: undefined

            });

        if (valid) {

            proof.verifiedAt =
                Date.now();

            this.metrics.verified++;

        }

        else {

            this.metrics.failed++;

        }

        return valid;

    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    async revoke(id) {

        const proof =
            this.get(id);

        if (!proof) {

            return false;

        }

        proof.status =
            "REVOKED";

        proof.revokedAt =
            Date.now();

        this.metrics.revoked++;

        await this.persist();

        return true;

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
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.proofs.has(id);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.proofs.get(id)

            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.proofs.values()

        );

    }

    /*
    ==========================================
    VALID
    ==========================================
    */

    valid() {

        return this.list()

            .filter(

                proof =>

                    proof.status ===
                    "VALID"

            );

    }

    /*
    ==========================================
    REVOKED
    ==========================================
    */

    revoked() {

        return this.list()

            .filter(

                proof =>

                    proof.status ===
                    "REVOKED"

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

                proof =>

                    proof.id

                        .toLowerCase()

                        .includes(keyword)

                    ||

                    proof.transactionHash

                        ?.toLowerCase()

                        .includes(keyword)

                    ||

                    proof.blockHash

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

            "bridge.proofs",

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

            "bridge.proofs",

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
                this.proofs.size,

            valid:
                this.valid().length,

            revoked:
                this.revoked().length,

            created:
                this.metrics.created,

            verified:
                this.metrics.verified,

            failed:
                this.metrics.failed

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
                "bridge-proof",

            proofs:
                this.proofs.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = BridgeProof;
