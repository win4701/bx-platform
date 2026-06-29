"use strict";

/*
====================================================
BXS NETWORK
DEPLOY VERIFIER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Verifier {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.registry =
            options.registry;

        this.config =
            options.config || {};

        this.verifications =
            new Map();

        this.metrics = {

            created: 0,

            verified: 0,

            failed: 0,

            signatures: 0,

            checksums: 0

        };

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(data = {}) {

        const verification = {

            id:
                crypto.randomUUID(),

            deploymentId:
                data.deploymentId ||

                null,

            provider:
                data.provider ||

                "local",

            target:
                data.target ||

                null,

            status:
                "VERIFYING",

            createdAt:
                Date.now()

        };

        this.metrics.created++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        verification.provider

                    );

            let result = {

                success: true

            };

            if (

                provider?.verify

            ) {

                result =

                    await provider.verify(

                        data

                    );

            }

            verification.status =

                result.success

                    ? "VERIFIED"

                    : "FAILED";

            verification.finishedAt =
                Date.now();

            verification.result =
                result;

            if (

                result.success

            ) {

                this.metrics.verified++;

            }

            else {

                this.metrics.failed++;

            }

            await this.registry
                ?.update?.(

                    verification.deploymentId,

                    {

                        verified:

                            result.success,

                        verifiedAt:

                            Date.now()

                    }

                );

        }

        catch (error) {

            verification.status =
                "FAILED";

            verification.error =
                error.message;

            verification.finishedAt =
                Date.now();

            this.metrics.failed++;

        }

        this.verifications.set(

            verification.id,

            verification

        );

        await this.persist();

        return verification;

    }

    /*
    ==========================================
    CHECKSUM
    ==========================================
    */

    checksum(data) {

        this.metrics.checksums++;

        return crypto

            .createHash("sha256")

            .update(

                typeof data === "string"

                    ? data

                    : JSON.stringify(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    SIGNATURE
    ==========================================
    */

    signature(data) {

        this.metrics.signatures++;

        return crypto

            .createHash("sha512")

            .update(

                typeof data === "string"

                    ? data

                    : JSON.stringify(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.verifications.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.verifications.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.verifications.values()

        );

    }

    /*
    ==========================================
    VERIFIED
    ==========================================
    */

    verified() {

        return this.list()

            .filter(

                item =>

                    item.status ===

                    "VERIFIED"

            );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {

        return this.list()

            .filter(

                item =>

                    item.status ===

                    "FAILED"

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

                item =>

                    item.provider
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    item.target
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

            "deploy.verifications",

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

            "deploy.verifications",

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
                this.verifications.size,

            created:
                this.metrics.created,

            verified:
                this.metrics.verified,

            failed:
                this.metrics.failed,

            signatures:
                this.metrics.signatures,

            checksums:
                this.metrics.checksums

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
                "deploy-verifier",

            verifications:
                this.verifications.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Verifier;
