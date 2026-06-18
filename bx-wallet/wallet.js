"use strict";

/*
====================================================
BXS NETWORK
WALLET ENGINE
Version: 1.0.0
====================================================
*/

const EventEmitter = require("events");

class WalletEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.accounts =
            options.accounts;

        this.mnemonic =
            options.mnemonic;

        this.keystore =
            options.keystore;

        this.signing =
            options.signing;

        this.recovery =
            options.recovery;

        this.config =
            options.config;

        this.wallet = null;

        this.locked = true;

    }

    /*
    ==========================================
    CREATE WALLET
    ==========================================
    */

    async createWallet(
        password
    ) {

        const mnemonic =

            await this.mnemonic.generate();

        const seed =

            await this.mnemonic.seed(
                mnemonic
            );

        const account =

            await this.accounts.create(
                seed
            );

        const keystore =

            await this.keystore.encrypt({

                address:
                    account.address,

                privateKey:
                    account.privateKey

            },

            password);

        this.wallet = {

            mnemonic,

            address:
                account.address,

            keystore,

            createdAt:
                Date.now()

        };

        this.locked = false;

        this.emit(
            "wallet.created",
            this.wallet
        );

        return this.wallet;

    }

    /*
    ==========================================
    LOAD WALLET
    ==========================================
    */

    async loadWallet(
        keystore,
        password
    ) {

        const account =

            await this.keystore.decrypt(

                keystore,

                password

            );

        this.wallet = {

            address:
                account.address,

            keystore

        };

        this.locked = false;

        this.emit(
            "wallet.loaded",
            account.address
        );

        return this.wallet;

    }

    /*
    ==========================================
    LOCK
    ==========================================
    */

    lock() {

        this.locked = true;

        this.emit(
            "wallet.locked"
        );

        return true;

    }

    /*
    ==========================================
    UNLOCK
    ==========================================
    */

    async unlock(
        password
    ) {

        if (
            !this.wallet
        ) {

            throw new Error(
                "Wallet not loaded"
            );

        }

        await this.keystore.decrypt(

            this.wallet.keystore,

            password

        );

        this.locked = false;

        this.emit(
            "wallet.unlocked"
        );

        return true;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            loaded:
                !!this.wallet,

            locked:
                this.locked,

            address:

                this.wallet
                    ?.address ||

                null

        };

    }

    /*
    ==========================================
    ACCOUNT
    ==========================================
    */

    address() {

        return this.wallet
            ?.address;

    }

    /*
    ==========================================
    CREATE ACCOUNT
    ==========================================
    */

    async createAccount() {

        if (
            this.locked
        ) {

            throw new Error(
                "Wallet locked"
            );

        }

        return this.accounts.create();
    }

    async accountsList() {

        return this.accounts.list();
    }

    /*
    ==========================================
    SIGN TRANSACTION
    ==========================================
    */

    async signTransaction(
        transaction
    ) {

        if (
            this.locked
        ) {

            throw new Error(
                "Wallet locked"
            );

        }

        return this.signing
            .signTransaction(
                transaction
            );

    }

    /*
    ==========================================
    SIGN MESSAGE
    ==========================================
    */

    async signMessage(
        message
    ) {

        if (
            this.locked
        ) {

            throw new Error(
                "Wallet locked"
            );

        }

        return this.signing
            .signMessage(
                message
            );

    }

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    backup() {

        if (
            !this.wallet
        ) {

            return null;

        }

        return {

            address:
                this.wallet.address,

            keystore:
                this.wallet.keystore,

            createdAt:
                this.wallet.createdAt

        };

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recoverFromMnemonic(
        mnemonic
    ) {

        return this.recovery
            .recoverFromMnemonic(
                mnemonic
            );

    }

    async recoverFromKeystore(
        keystore,
        password
    ) {

        return this.recovery
            .recoverFromKeystore(
                keystore,
                password
            );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            loaded:
                !!this.wallet,

            locked:
                this.locked,

            timestamp:
                Date.now()

        };

    }

}

module.exports = WalletEngine;
