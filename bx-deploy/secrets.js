"use strict";

/*
====================================================
BXS NETWORK
DEPLOY SECRETS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Secrets {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.algorithm =

            this.config.algorithm ||

            "aes-256-gcm";

        this.masterKey =

            this.config.masterKey ||

            crypto
                .randomBytes(32);

        this.secrets =
            new Map();

        this.metrics = {

            created: 0,

            updated: 0,

            deleted: 0,

            encrypted: 0,

            decrypted: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        const secret = {

            id:
                crypto.randomUUID(),

            name:
                data.name,

            value:

                this.encrypt(

                    data.value ||

                    ""

                ),

            metadata:

                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.secrets.set(

            secret.id,

            secret

        );

        this.metrics.created++;

        await this.persist();

        return secret;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, value) {

        const secret =
            this.get(id);

        if (!secret) {

            return null;

        }

        secret.value =
            this.encrypt(value);

        secret.updatedAt =
            Date.now();

        this.metrics.updated++;

        await this.persist();

        return secret;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        if (

            !this.exists(id)

        ) {

            return false;

        }

        this.secrets.delete(id);

        this.metrics.deleted++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    ENCRYPT
    ==========================================
    */

    encrypt(value = "") {

        const iv =

            crypto.randomBytes(16);

        const cipher =

            crypto.createCipheriv(

                this.algorithm,

                this.masterKey,

                iv

            );

        let encrypted =

            cipher.update(

                String(value),

                "utf8",

                "hex"

            );

        encrypted +=

            cipher.final("hex");

        const tag =

            cipher.getAuthTag();

        this.metrics.encrypted++;

        return {

            iv:

                iv.toString("hex"),

            tag:

                tag.toString("hex"),

            data:

                encrypted

        };

    }

    /*
    ==========================================
    DECRYPT
    ==========================================
    */

    decrypt(secret) {

        if (!secret) {

            return null;

        }

        const decipher =

            crypto.createDecipheriv(

                this.algorithm,

                this.masterKey,

                Buffer.from(

                    secret.iv,

                    "hex"

                )

            );

        decipher.setAuthTag(

            Buffer.from(

                secret.tag,

                "hex"

            )

        );

        let value =

            decipher.update(

                secret.data,

                "hex",

                "utf8"

            );

        value +=

            decipher.final(

                "utf8"

            );

        this.metrics.decrypted++;

        return value;

    }

    /*
    ==========================================
    REVEAL
    ==========================================
    */

    reveal(id) {

        const secret =
            this.get(id);

        if (!secret) {

            return null;

        }

        return this.decrypt(

            secret.value

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.secrets.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.secrets.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.secrets.values()

        ).map(

            secret => ({

                id:
                    secret.id,

                name:
                    secret.name,

                metadata:
                    secret.metadata,

                createdAt:
                    secret.createdAt,

                updatedAt:
                    secret.updatedAt

            })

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

                secret =>

                    secret.name
                        .toLowerCase()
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

            "deploy.secrets",

            Array.from(

                this.secrets.values()

            )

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

            "deploy.secrets",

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
                this.secrets.size,

            created:
                this.metrics.created,

            updated:
                this.metrics.updated,

            deleted:
                this.metrics.deleted,

            encrypted:
                this.metrics.encrypted,

            decrypted:
                this.metrics.decrypted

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
                "deploy-secrets",

            secrets:
                this.secrets.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Secrets;
