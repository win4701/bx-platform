"use strict";

/*
====================================================
BXS NETWORK
WALLET ACCOUNTS ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class AccountsEngine {

    constructor(options = {}) {

        this.accounts =
            new Map();

        this.defaultAccount =
            null;

        this.config =
            options.config;

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    generateAddress(
        publicKey
    ) {

        const hash = crypto

            .createHash("sha256")

            .update(publicKey)

            .digest("hex");

        return `BX${hash.slice(0, 40)}`;
    }

    /*
    ==========================================
    CREATE ACCOUNT
    ==========================================
    */

    async create(
        seed = null,
        metadata = {}
    ) {

        const privateKey =

            crypto.randomBytes(32)
                .toString("hex");

        const publicKey =

            crypto

                .createHash("sha256")

                .update(privateKey)

                .digest("hex");

        const address =

            this.generateAddress(
                publicKey
            );

        const account = {

            id:
                crypto.randomUUID(),

            address,

            publicKey,

            privateKey,

            path:
                metadata.path ||

                `m/44'/999'/0'/0/${this.accounts.size}`,

            metadata,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.accounts.set(
            address,
            account
        );

        if (
            !this.defaultAccount
        ) {

            this.defaultAccount =
                address;
        }

        return account;

    }

    /*
    ==========================================
    DERIVE ACCOUNT
    ==========================================
    */

    async derive(
        seed,
        index = 0
    ) {

        const derivedKey =

            crypto

                .createHash("sha256")

                .update(
                    `${seed}:${index}`
                )

                .digest("hex");

        const publicKey =

            crypto

                .createHash("sha256")

                .update(derivedKey)

                .digest("hex");

        const address =

            this.generateAddress(
                publicKey
            );

        const account = {

            id:
                crypto.randomUUID(),

            address,

            publicKey,

            privateKey:
                derivedKey,

            path:
                `m/44'/999'/0'/0/${index}`,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.accounts.set(
            address,
            account
        );

        return account;

    }

    /*
    ==========================================
    IMPORT ACCOUNT
    ==========================================
    */

    import(
        privateKey,
        metadata = {}
    ) {

        const publicKey =

            crypto

                .createHash("sha256")

                .update(privateKey)

                .digest("hex");

        const address =

            this.generateAddress(
                publicKey
            );

        const account = {

            id:
                crypto.randomUUID(),

            address,

            publicKey,

            privateKey,

            metadata,

            imported: true,

            createdAt:
                Date.now()

        };

        this.accounts.set(
            address,
            account
        );

        return account;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        address
    ) {

        return this.accounts.get(
            address
        ) || null;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        address
    ) {

        return this.accounts.has(
            address
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.accounts.values()

        ).map(account => ({

            id:
                account.id,

            address:
                account.address,

            publicKey:
                account.publicKey,

            path:
                account.path,

            metadata:
                account.metadata

        }));

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        address
    ) {

        if (

            this.defaultAccount ===
            address

        ) {

            throw new Error(
                "Cannot remove default account"
            );

        }

        return this.accounts.delete(
            address
        );

    }

    /*
    ==========================================
    DEFAULT ACCOUNT
    ==========================================
    */

    setDefault(
        address
    ) {

        if (
            !this.exists(address)
        ) {

            throw new Error(
                "Account not found"
            );

        }

        this.defaultAccount =
            address;

        return true;

    }

    default() {

        return this.defaultAccount
            ? this.get(
                this.defaultAccount
            )
            : null;

    }

    /*
    ==========================================
    EXPORT PUBLIC
    ==========================================
    */

    exportPublic(
        address
    ) {

        const account =
            this.get(address);

        if (!account) {

            return null;

        }

        return {

            address:
                account.address,

            publicKey:
                account.publicKey,

            path:
                account.path,

            metadata:
                account.metadata

        };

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

            defaultAccount:
                this.defaultAccount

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

            accounts:
                this.accounts.size,

            default:
                this.defaultAccount,

            timestamp:
                Date.now()

        };

    }

}

module.exports = AccountsEngine;
