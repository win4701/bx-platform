"use strict";

/*
====================================================
BXS NETWORK
ADDRESS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Address {

    static PREFIX = "BXS";

    /*
    ==========================================
    GENERATE
    ==========================================
    */

    static generate(publicKey) {

        if (!publicKey) {

            throw new Error(
                "PUBLIC_KEY_REQUIRED"
            );

        }

        const publicKeyHash =

            crypto

                .createHash(
                    "sha256"
                )

                .update(publicKey)

                .digest();

        const hash160 =

            crypto

                .createHash(
                    "ripemd160"
                )

                .update(publicKeyHash)

                .digest("hex")

                .toUpperCase();

        const body =
            Address.PREFIX +
            hash160;

        return (

            body +

            Address.checksum(
                body
            )

        );

    }

    /*
    ==========================================
    VALIDATE
    ==========================================
    */

    static validate(address) {

        if (

            typeof address !==
            "string"

        ) {

            return false;

        }

        if (

            !address.startsWith(
                Address.PREFIX
            )

        ) {

            return false;

        }

        const checksum =

            address.slice(-8);

        const body =

            address.slice(0, -8);

        return (

            checksum ===

            Address.checksum(body)

        );

    }

    /*
    ==========================================
    CHECKSUM
    ==========================================
    */

    static checksum(data) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(data)

            .digest("hex")

            .substring(0, 8)

            .toUpperCase();

    }

    /*
    ==========================================
    HASH160
    ==========================================
    */

    static hash160(data) {

        return crypto

            .createHash(
                "ripemd160"
            )

            .update(

                crypto

                    .createHash(
                        "sha256"
                    )

                    .update(data)

                    .digest()

            )

            .digest("hex")

            .toUpperCase();

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    static normalize(address) {

        return String(address)

            .trim()

            .toUpperCase();

    }

    /*
    ==========================================
    COMPARE
    ==========================================
    */

    static equals(

        first,

        second

    ) {

        return (

            Address.normalize(first) ===

            Address.normalize(second)

        );

    }

    /*
    ==========================================
    TYPE
    ==========================================
    */

    static type(address) {

        if (

            !Address.validate(
                address
            )

        ) {

            return "INVALID";

        }

        return "STANDARD";

    }

    /*
    ==========================================
    ENCODE
    ==========================================
    */

    static encode(buffer) {

        return (

            Address.PREFIX +

            Buffer.from(buffer)

                .toString("hex")

                .toUpperCase()

        );

    }

    /*
    ==========================================
    DECODE
    ==========================================
    */

    static decode(address) {

        if (

            !Address.validate(
                address
            )

        ) {

            return null;

        }

        const hex =

            address.substring(
                Address.PREFIX.length,

                address.length - 8

            );

        return Buffer.from(

            hex,

            "hex"

        );

    }

    /*
    ==========================================
    SHORT
    ==========================================
    */

    static short(address) {

        if (!address) {

            return "";

        }

        return (

            address.substring(0, 10) +

            "..." +

            address.substring(

                address.length - 8

            )

        );

    }

    /*
    ==========================================
    MASK
    ==========================================
    */

    static mask(address) {

        if (!address) {

            return "";

        }

        return (

            address.substring(0, 6) +

            "********" +

            address.substring(

                address.length - 6

            )

        );

    }

    /*
    ==========================================
    RANDOM
    ==========================================
    */

    static random() {

        return Address.generate(

            crypto

                .randomBytes(32)

                .toString("hex")

        );

    }

    /*
    ==========================================
    INFORMATION
    ==========================================
    */

    static info(address) {

        return {

            address,

            valid:
                Address.validate(
                    address
                ),

            type:
                Address.type(
                    address
                ),

            prefix:
                Address.PREFIX,

            checksum:

                address

                    ? address.slice(-8)

                    : null

        };

    }

}

module.exports = Address;
