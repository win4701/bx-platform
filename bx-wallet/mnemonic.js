"use strict";

/*
====================================================
BXS NETWORK
MNEMONIC ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");
const bip39 = require("bip39");

class MnemonicEngine {

    constructor(options = {}) {

        this.config =
            options.config;

    }

    /*
    ==========================================
    GENERATE
    ==========================================
    */

    async generate(
        strength = 256
    ) {

        return bip39.generateMnemonic(
            strength
        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    validate(
        mnemonic
    ) {

        return bip39.validateMnemonic(
            mnemonic
        );

    }

    /*
    ==========================================
    SEED
    ==========================================
    */

    async seed(
        mnemonic,
        passphrase = ""
    ) {

        if (

            !this.validate(
                mnemonic
            )

        ) {

            throw new Error(
                "Invalid mnemonic"
            );

        }

        const seed =

            await bip39
                .mnemonicToSeed(
                    mnemonic,
                    passphrase
                );

        return seed.toString(
            "hex"
        );

    }

    /*
    ==========================================
    ENTROPY
    ==========================================
    */

    entropy(
        bytes = 32
    ) {

        return crypto
            .randomBytes(bytes)
            .toString("hex");

    }

    /*
    ==========================================
    FROM ENTROPY
    ==========================================
    */

    fromEntropy(
        entropy
    ) {

        return bip39
            .entropyToMnemonic(
                entropy
            );

    }

    /*
    ==========================================
    TO ENTROPY
    ==========================================
    */

    toEntropy(
        mnemonic
    ) {

        return bip39
            .mnemonicToEntropy(
                mnemonic
            );

    }

    /*
    ==========================================
    WORD COUNT
    ==========================================
    */

    words(
        mnemonic
    ) {

        return mnemonic

            .trim()

            .split(/\s+/)

            .length;

    }

    /*
    ==========================================
    STRENGTH
    ==========================================
    */

    strength(
        mnemonic
    ) {

        const count =
            this.words(
                mnemonic
            );

        switch (
            count
        ) {

            case 12:
                return 128;

            case 15:
                return 160;

            case 18:
                return 192;

            case 21:
                return 224;

            case 24:
                return 256;

            default:
                return 0;

        }

    }

    /*
    ==========================================
    CHECK RECOVERY
    ==========================================
    */

    recoveryCheck(
        mnemonic
    ) {

        return {

            valid:
                this.validate(
                    mnemonic
                ),

            words:
                this.words(
                    mnemonic
                ),

            strength:
                this.strength(
                    mnemonic
                )

        };

    }

    /*
    ==========================================
    GENERATE BACKUP
    ==========================================
    */

    async backupData(
        passphrase = ""
    ) {

        const mnemonic =
            await this.generate(
                256
            );

        const seed =
            await this.seed(
                mnemonic,
                passphrase
            );

        return {

            mnemonic,

            seed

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

            standard:
                "BIP39",

            strength:
                256,

            timestamp:
                Date.now()

        };

    }

}

module.exports = MnemonicEngine ;
