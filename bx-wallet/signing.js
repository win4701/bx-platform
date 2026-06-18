"use strict";

/*
====================================================
BXS NETWORK
SIGNING ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class SigningEngine {

    constructor(options = {}) {

        this.config =
            options.config;

        this.algorithm =
            "ed25519";

    }

    /*
    ==========================================
    KEYPAIR
    ==========================================
    */

    generateKeyPair() {

        const {

            publicKey,

            privateKey

        } = crypto.generateKeyPairSync(
            "ed25519"
        );

        return {

            publicKey:

                publicKey.export({

                    type: "spki",

                    format: "pem"

                }),

            privateKey:

                privateKey.export({

                    type: "pkcs8",

                    format: "pem"

                })

        };

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(
        payload
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                typeof payload === "string"

                    ? payload

                    : JSON.stringify(
                        payload
                    )

            )

            .digest();

    }

    /*
    ==========================================
    SIGN
    ==========================================
    */

    sign(
        payload,
        privateKey
    ) {

        const digest =
            this.hash(
                payload
            );

        const signature =

            crypto.sign(

                null,

                digest,

                privateKey

            );

        return signature
            .toString("hex");

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(
        payload,
        signature,
        publicKey
    ) {

        const digest =
            this.hash(
                payload
            );

        return crypto.verify(

            null,

            digest,

            publicKey,

            Buffer.from(
                signature,
                "hex"
            )

        );

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    signTransaction(
        transaction,
        privateKey
    ) {

        const payload = {

            from:
                transaction.from,

            to:
                transaction.to,

            amount:
                transaction.amount,

            fee:
                transaction.fee,

            nonce:
                transaction.nonce,

            timestamp:
                transaction.timestamp

        };

        return this.sign(

            payload,

            privateKey

        );

    }

    verifyTransaction(
        transaction,
        signature,
        publicKey
    ) {

        const payload = {

            from:
                transaction.from,

            to:
                transaction.to,

            amount:
                transaction.amount,

            fee:
                transaction.fee,

            nonce:
                transaction.nonce,

            timestamp:
                transaction.timestamp

        };

        return this.verify(

            payload,

            signature,

            publicKey

        );

    }

    /*
    ==========================================
    MESSAGE
    ==========================================
    */

    signMessage(
        message,
        privateKey
    ) {

        return this.sign(

            message,

            privateKey

        );

    }

    verifyMessage(
        message,
        signature,
        publicKey
    ) {

        return this.verify(

            message,

            signature,

            publicKey

        );

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    signBlock(
        block,
        privateKey
    ) {

        const payload = {

            height:
                block.height,

            previousHash:
                block.previousHash,

            merkleRoot:
                block.merkleRoot,

            timestamp:
                block.timestamp

        };

        return this.sign(

            payload,

            privateKey

        );

    }

    verifyBlock(
        block,
        signature,
        publicKey
    ) {

        const payload = {

            height:
                block.height,

            previousHash:
                block.previousHash,

            merkleRoot:
                block.merkleRoot,

            timestamp:
                block.timestamp

        };

        return this.verify(

            payload,

            signature,

            publicKey

        );

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    signValidatorVote(
        vote,
        privateKey
    ) {

        return this.sign(
            vote,
            privateKey
        );

    }

    verifyValidatorVote(
        vote,
        signature,
        publicKey
    ) {

        return this.verify(
            vote,
            signature,
            publicKey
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

            algorithm:
                this.algorithm,

            timestamp:
                Date.now()

        };

    }

}

module.exports = SigningEngine;
