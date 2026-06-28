"use strict";

/*
====================================================
BXS NETWORK
WALLET VALIDATION ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Validation {

    static ADDRESS_PREFIX = "BXS";

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    static address(address) {

        if (

            typeof address !==
            "string"

        ) {

            return false;

        }

        return /^BXS[A-F0-9]{40}[A-F0-9]{8}$/

            .test(

                address.toUpperCase()

            );

    }

    /*
    ==========================================
    PRIVATE KEY
    ==========================================
    */

    static privateKey(key) {

        return (

            typeof key ===
            "string"

            &&

            /^[a-fA-F0-9]{64}$/

                .test(key)

        );

    }

    /*
    ==========================================
    PUBLIC KEY
    ==========================================
    */

    static publicKey(key) {

        return (

            typeof key ===
            "string"

            &&

            /^[a-fA-F0-9]{64,130}$/

                .test(key)

        );

    }

    /*
    ==========================================
    MNEMONIC
    ==========================================
    */

    static mnemonic(words) {

        if (

            typeof words !==
            "string"

        ) {

            return false;

        }

        const count =

            words

                .trim()

                .split(/\s+/)

                .length;

        return [

            12,

            15,

            18,

            21,

            24

        ].includes(count);

    }

    /*
    ==========================================
    PASSWORD
    ==========================================
    */

    static password(password) {

        if (

            typeof password !==
            "string"

        ) {

            return false;

        }

        return (

            password.length >= 12

            &&

            /[A-Z]/.test(password)

            &&

            /[a-z]/.test(password)

            &&

            /\d/.test(password)

            &&

            /[^A-Za-z0-9]/.test(password)

        );

    }

    /*
    ==========================================
    KEYSTORE
    ==========================================
    */

    static keystore(file) {

        if (

            typeof file !==
            "object"

        ) {

            return false;

        }

        return (

            file.algorithm &&

            file.ciphertext &&

            file.iv &&

            file.salt &&

            file.tag

        );

    }

    /*
    ==========================================
    SIGNATURE
    ==========================================
    */

    static signature(signature) {

        return (

            typeof signature ===
            "string"

            &&

            /^[a-fA-F0-9]{64,256}$/

                .test(signature)

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    static hash(hash) {

        return (

            typeof hash ===
            "string"

            &&

            /^[a-fA-F0-9]{64}$/

                .test(hash)

        );

    }

    /*
    ==========================================
    UUID
    ==========================================
    */

    static uuid(id) {

        return crypto

            .randomUUID

            ? /^[0-9a-f-]{36}$/i

                .test(id)

            : true;

    }

    /*
    ==========================================
    HD PATH
    ==========================================
    */

    static derivationPath(path) {

        return /^m(\/\d+'?)+$/

            .test(path);

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    static nonce(nonce) {

        return (

            Number.isInteger(

                nonce

            )

            &&

            nonce >= 0

        );

    }

    /*
    ==========================================
    AMOUNT
    ==========================================
    */

    static amount(amount) {

        try {

            return BigInt(amount) >= 0n;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    EMAIL
    ==========================================
    */

    static email(email) {

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/

            .test(email);

    }

    /*
    ==========================================
    URL
    ==========================================
    */

    static url(url) {

        try {

            new URL(url);

            return true;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    WALLET OBJECT
    ==========================================
    */

    static wallet(wallet) {

        if (!wallet) {

            return false;

        }

        return (

            Validation.address(

                wallet.address

            )

            &&

            Validation.publicKey(

                wallet.publicKey

            )

            &&

            Validation.privateKey(

                wallet.privateKey

            )

        );

    }

    /*
    ==========================================
    ACCOUNT OBJECT
    ==========================================
    */

    static account(account) {

        if (!account) {

            return false;

        }

        return (

            Validation.address(

                account.address

            )

            &&

            Validation.publicKey(

                account.publicKey

            )

        );

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    static transaction(tx) {

        if (!tx) {

            return false;

        }

        return (

            Validation.address(tx.from)

            &&

            Validation.address(tx.to)

            &&

            Validation.amount(tx.amount)

            &&

            Validation.nonce(tx.nonce)

        );

    }

    /*
    ==========================================
    VALIDATE ALL
    ==========================================
    */

    static validate(type, value) {

        if (

            typeof Validation[type] !==
            "function"

        ) {

            throw new Error(

                `UNKNOWN_VALIDATOR: ${type}`

            );

        }

        return Validation[type](value);

    }

}

module.exports = Validation;
