"use strict";

/*
====================================================
BXS NETWORK
HD WALLET ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class HDWallet {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.master =
            null;

        this.accounts =
            new Map();

        this.metrics = {

            created: 0,

            imported: 0,

            derived: 0,

            exported: 0

        };

    }

    /*
    ==========================================
    MASTER WALLET
    ==========================================
    */

    async create(seed) {

        this.master = {

            seed,

            chainCode:
                crypto.randomBytes(32)
                    .toString("hex"),

            fingerprint:
                crypto.randomBytes(4)
                    .toString("hex"),

            createdAt:
                Date.now()

        };

        this.metrics.created++;

        await this.persist();

        return this.master;

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    async import(master) {

        this.master = master;

        this.metrics.imported++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export() {

        this.metrics.exported++;

        return this.master;

    }

    /*
    ==========================================
    DERIVE ACCOUNT
    ==========================================
    */

    async derive(

        index = 0,

        path =
            `m/44'/7331'/0'/0/${index}`

    ) {

        if (!this.master) {

            throw new Error(
                "MASTER_WALLET_NOT_INITIALIZED"
            );

        }

        const privateKey =

            crypto

                .createHash("sha256")

                .update(

                    this.master.seed +

                    path

                )

                .digest("hex");

        const publicKey =

            crypto

                .createHash("sha256")

                .update(privateKey)

                .digest("hex");

        const address =

            "BXS" +

            crypto

                .createHash("ripemd160")

                .update(publicKey)

                .digest("hex")

                .toUpperCase();

        const account = {

            index,

            path,

            address,

            privateKey,

            publicKey,

            createdAt:
                Date.now()

        };

        this.accounts.set(

            address,

            account

        );

        this.metrics.derived++;

        return account;

    }

    /*
    ==========================================
    ACCOUNT
    ==========================================
    */

    account(address) {

        return this.accounts.get(
            address
        ) || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    accountsList() {

        return Array.from(

            this.accounts.values()

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(address) {

        return this.accounts.delete(
            address
        );

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(address) {

        return this.accounts.has(
            address
        );

    }

    /*
    ==========================================
    NEXT INDEX
    ==========================================
    */

    nextIndex() {

        return this.accounts.size;

    }

    /*
    ==========================================
    CREATE NEXT ACCOUNT
    ==========================================
    */

    async next() {

        return this.derive(

            this.nextIndex()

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

            "wallet.master",

            this.master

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

            "wallet.accounts",

            this.accountsList()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            accounts:
                this.accounts.size,

            created:
                this.metrics.created,

            imported:
                this.metrics.imported,

            derived:
                this.metrics.derived,

            exported:
                this.metrics.exported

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

            master:

                this.master !== null,

            accounts:
                this.accounts.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = HDWallet;
