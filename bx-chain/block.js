"use strict";

/*
====================================================
BXS NETWORK
BLOCK MODEL
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class Block {

    constructor(data = {}) {

        this.version =
            data.version || 1;

        this.height =
            data.height || 0;

        this.previousHash =
            data.previousHash ||
            "0";

        this.transactions =
            data.transactions || [];

        this.stateRoot =
            data.stateRoot ||
            "";

        this.validator =
            data.validator ||
            "";

        this.timestamp =
            data.timestamp ||
            Date.now();

        this.nonce =
            data.nonce || 0;

        this.merkleRoot =
            this.calculateMerkleRoot();

        this.hash =
            data.hash ||
            this.calculateHash();

        this.signature =
            data.signature ||
            null;

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash() {

        const payload = {

            version:
                this.version,

            height:
                this.height,

            previousHash:
                this.previousHash,

            merkleRoot:
                this.merkleRoot,

            stateRoot:
                this.stateRoot,

            validator:
                this.validator,

            timestamp:
                this.timestamp,

            nonce:
                this.nonce

        };

        return crypto
            .createHash("sha256")
            .update(
                JSON.stringify(
                    payload
                )
            )
            .digest("hex");

    }

    /*
    ==========================================
    MERKLE ROOT
    ==========================================
    */

    calculateMerkleRoot() {

        if (
            !this.transactions.length
        ) {

            return crypto
                .createHash("sha256")
                .update("")
                .digest("hex");

        }

        let hashes =

            this.transactions.map(

                tx =>

                    crypto
                        .createHash(
                            "sha256"
                        )
                        .update(
                            JSON.stringify(
                                tx
                            )
                        )
                        .digest("hex")

            );

        while (

            hashes.length > 1

        ) {

            const next = [];

            for (

                let i = 0;

                i < hashes.length;

                i += 2

            ) {

                const left =
                    hashes[i];

                const right =
                    hashes[i + 1] ||
                    left;

                next.push(

                    crypto
                        .createHash(
                            "sha256"
                        )
                        .update(
                            left + right
                        )
                        .digest("hex")

                );

            }

            hashes = next;

        }

        return hashes[0];

    }

    /*
    ==========================================
    VERIFY HASH
    ==========================================
    */

    verifyHash() {

        return (

            this.hash ===

            this.calculateHash()

        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    validate() {

        if (

            this.height < 0

        ) {

            throw new Error(
                "Invalid height"
            );

        }

        if (

            !this.verifyHash()

        ) {

            throw new Error(
                "Invalid hash"
            );

        }

        if (

            !this.merkleRoot

        ) {

            throw new Error(
                "Invalid merkle root"
            );

        }

        return true;

    }

    /*
    ==========================================
    SIGNATURE
    ==========================================
    */

    setSignature(
        signature
    ) {

        this.signature =
            signature;

        return true;

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    transactionCount() {

        return this.transactions
            .length;

    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    size() {

        return Buffer.byteLength(

            JSON.stringify(
                this.toJSON()
            )

        );

    }

    /*
    ==========================================
    JSON
    ==========================================
    */

    toJSON() {

        return {

            version:
                this.version,

            height:
                this.height,

            previousHash:
                this.previousHash,

            merkleRoot:
                this.merkleRoot,

            stateRoot:
                this.stateRoot,

            validator:
                this.validator,

            timestamp:
                this.timestamp,

            nonce:
                this.nonce,

            hash:
                this.hash,

            signature:
                this.signature,

            transactions:
                this.transactions

        };

    }

    /*
    ==========================================
    FACTORY
    ==========================================
    */

    static fromJSON(
        data
    ) {

        return new Block(
            data
        );

    }

}

module.exports = Block;
