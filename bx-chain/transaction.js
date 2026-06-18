"use strict";

/*
====================================================
BXS NETWORK
TRANSACTION MODEL
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class Transaction {

    constructor(data = {}) {

        this.id =
            data.id ||
            crypto.randomUUID();

        this.type =
            data.type ||
            "TRANSFER";

        this.sender =
            data.sender ||
            "";

        this.recipient =
            data.recipient ||
            "";

        this.asset =
            data.asset ||
            "BX";

        this.amount =
            Number(
                data.amount || 0
            );

        this.fee =
            Number(
                data.fee || 0
            );

        this.nonce =
            Number(
                data.nonce || 0
            );

        this.timestamp =
            data.timestamp ||
            Date.now();

        this.metadata =
            data.metadata || {};

        this.signature =
            data.signature ||
            null;

        this.hash =
            data.hash ||
            this.calculateHash();

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash() {

        return crypto

            .createHash("sha256")

            .update(

                JSON.stringify({

                    id:
                        this.id,

                    type:
                        this.type,

                    sender:
                        this.sender,

                    recipient:
                        this.recipient,

                    asset:
                        this.asset,

                    amount:
                        this.amount,

                    fee:
                        this.fee,

                    nonce:
                        this.nonce,

                    timestamp:
                        this.timestamp,

                    metadata:
                        this.metadata

                })

            )

            .digest("hex");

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
    BASIC VALIDATION
    ==========================================
    */

    validate() {

        if (

            !this.sender

        ) {

            throw new Error(
                "Invalid sender"
            );

        }

        if (

            this.type ===
            "TRANSFER" &&

            !this.recipient

        ) {

            throw new Error(
                "Invalid recipient"
            );

        }

        if (

            this.amount < 0

        ) {

            throw new Error(
                "Invalid amount"
            );

        }

        if (

            !this.verifyHash()

        ) {

            throw new Error(
                "Invalid hash"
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

    hasSignature() {

        return !!this.signature;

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
    SERIALIZATION
    ==========================================
    */

    serialize() {

        return JSON.stringify(
            this.toJSON()
        );

    }

    static deserialize(
        payload
    ) {

        return new Transaction(

            JSON.parse(
                payload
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

            id:
                this.id,

            type:
                this.type,

            sender:
                this.sender,

            recipient:
                this.recipient,

            asset:
                this.asset,

            amount:
                this.amount,

            fee:
                this.fee,

            nonce:
                this.nonce,

            timestamp:
                this.timestamp,

            signature:
                this.signature,

            hash:
                this.hash,

            metadata:
                this.metadata

        };

    }

    /*
    ==========================================
    FACTORY
    ==========================================
    */

    static create(
        data
    ) {

        return new Transaction(
            data
        );

    }

}

module.exports = Transaction;
