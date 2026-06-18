"use strict";

/*
====================================================
BXS NETWORK
RECOVERY ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class RecoveryEngine {

    constructor(options = {}) {

        this.mnemonic =
            options.mnemonic;

        this.accounts =
            options.accounts;

        this.keystore =
            options.keystore;

        this.config =
            options.config;

    }

    /*
    ==========================================
    RECOVER FROM MNEMONIC
    ==========================================
    */

    async recoverFromMnemonic(
        mnemonic,
        passphrase = ""
    ) {

        const valid =

            this.mnemonic.validate(
                mnemonic
            );

        if (!valid) {

            throw new Error(
                "Invalid mnemonic"
            );

        }

        const seed =

            await this.mnemonic.seed(

                mnemonic,

                passphrase

            );

        const account =

            await this.accounts.derive(
                seed,
                0
            );

        return {

            recovered: true,

            method:
                "MNEMONIC",

            account

        };

    }

    /*
    ==========================================
    RECOVER FROM SEED
    ==========================================
    */

    async recoverFromSeed(
        seed
    ) {

        const account =

            await this.accounts.derive(
                seed,
                0
            );

        return {

            recovered: true,

            method:
                "SEED",

            account

        };

    }

    /*
    ==========================================
    RECOVER FROM KEYSTORE
    ==========================================
    */

    async recoverFromKeystore(

        keystore,

        password

    ) {

        const payload =

            await this.keystore.decrypt(

                keystore,

                password

            );

        return {

            recovered: true,

            method:
                "KEYSTORE",

            account: payload

        };

    }

    /*
    ==========================================
    VERIFY MNEMONIC
    ==========================================
    */

    verifyMnemonic(
        mnemonic
    ) {

        return {

            valid:

                this.mnemonic.validate(
                    mnemonic
                ),

            words:

                mnemonic
                    .trim()
                    .split(/\s+/)
                    .length

        };

    }

    /*
    ==========================================
    VERIFY KEYSTORE
    ==========================================
    */

    async verifyKeystore(

        keystore,

        password

    ) {

        try {

            await this.keystore.decrypt(

                keystore,

                password

            );

            return true;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    BACKUP PACKAGE
    ==========================================
    */

    async createBackupPackage({

        address,

        keystore,

        metadata = {}

    }) {

        return {

            version: 1,

            network: "BXS",

            address,

            keystore,

            metadata,

            checksum:

                crypto

                    .createHash(
                        "sha256"
                    )

                    .update(
                        JSON.stringify(
                            {
                                address,
                                metadata
                            }
                        )
                    )

                    .digest("hex"),

            createdAt:
                Date.now()

        };

    }

    /*
    ==========================================
    VERIFY PACKAGE
    ==========================================
    */

    verifyBackupPackage(
        backup
    ) {

        const checksum =

            crypto

                .createHash(
                    "sha256"
                )

                .update(
                    JSON.stringify(
                        {
                            address:
                                backup.address,

                            metadata:
                                backup.metadata
                        }
                    )
                )

                .digest("hex");

        return (

            checksum ===
            backup.checksum

        );

    }

    /*
    ==========================================
    EXPORT PACKAGE
    ==========================================
    */

    exportPackage(
        backup
    ) {

        return JSON.stringify(

            backup,

            null,

            2

        );

    }

    /*
    ==========================================
    IMPORT PACKAGE
    ==========================================
    */

    importPackage(
        payload
    ) {

        const backup =

            JSON.parse(
                payload
            );

        if (

            !this.verifyBackupPackage(
                backup
            )

        ) {

            throw new Error(
                "Invalid backup package"
            );

        }

        return backup;

    }

    /*
    ==========================================
    EMERGENCY RECOVERY
    ==========================================
    */

    async emergencyRecovery({

        mnemonic,

        seed,

        keystore,

        password

    }) {

        if (mnemonic) {

            return this.recoverFromMnemonic(
                mnemonic
            );

        }

        if (seed) {

            return this.recoverFromSeed(
                seed
            );

        }

        if (
            keystore &&
            password
        ) {

            return this.recoverFromKeystore(

                keystore,

                password

            );

        }

        throw new Error(
            "Recovery source required"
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

            methods: [

                "MNEMONIC",

                "SEED",

                "KEYSTORE"

            ],

            timestamp:
                Date.now()

        };

    }

}

module.exports = RecoveryEngine;
