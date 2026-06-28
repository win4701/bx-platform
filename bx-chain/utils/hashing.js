"use strict";

/*
====================================================
BXS NETWORK
HASHING ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Hashing {

    /*
    ==========================================
    SHA256
    ==========================================
    */

    static sha256(data) {

        return crypto

            .createHash("sha256")

            .update(

                Hashing.normalize(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    SHA512
    ==========================================
    */

    static sha512(data) {

        return crypto

            .createHash("sha512")

            .update(

                Hashing.normalize(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    SHA3-256
    ==========================================
    */

    static sha3(data) {

        return crypto

            .createHash("sha3-256")

            .update(

                Hashing.normalize(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    DOUBLE SHA256
    ==========================================
    */

    static doubleSha256(data) {

        return Hashing.sha256(

            Hashing.sha256(data)

        );

    }

    /*
    ==========================================
    HMAC SHA256
    ==========================================
    */

    static hmac(

        key,

        data

    ) {

        return crypto

            .createHmac(

                "sha256",

                key

            )

            .update(

                Hashing.normalize(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    RANDOM HASH
    ==========================================
    */

    static random() {

        return crypto

            .randomBytes(32)

            .toString("hex");

    }

    /*
    ==========================================
    HASH BUFFER
    ==========================================
    */

    static buffer(data) {

        return crypto

            .createHash("sha256")

            .update(

                Hashing.normalize(data)

            )

            .digest();

    }

    /*
    ==========================================
    HASH OBJECT
    ==========================================
    */

    static object(object) {

        return Hashing.sha256(

            JSON.stringify(

                Hashing.sort(object)

            )

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    static verify(

        data,

        hash

    ) {

        return (

            Hashing.sha256(data) ===

            hash

        );

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    static normalize(data) {

        if (

            Buffer.isBuffer(data)

        ) {

            return data;

        }

        if (

            typeof data ===
            "object"

        ) {

            return JSON.stringify(

                Hashing.sort(data)

            );

        }

        return String(data);

    }

    /*
    ==========================================
    SORT OBJECT
    ==========================================
    */

    static sort(object) {

        if (

            Array.isArray(object)

        ) {

            return object.map(

                value =>

                    Hashing.sort(value)

            );

        }

        if (

            object !== null &&

            typeof object ===
            "object"

        ) {

            return Object.keys(object)

                .sort()

                .reduce(

                    (

                        result,

                        key

                    ) => {

                        result[key] =

                            Hashing.sort(

                                object[key]

                            );

                        return result;

                    },

                    {}

                );

        }

        return object;

    }

    /*
    ==========================================
    MERKLE LEAF
    ==========================================
    */

    static leaf(data) {

        return Hashing.doubleSha256(

            data

        );

    }

    /*
    ==========================================
    MERKLE NODE
    ==========================================
    */

    static node(

        left,

        right

    ) {

        return Hashing.doubleSha256(

            left + right

        );

    }

    /*
    ==========================================
    HASH ID
    ==========================================
    */

    static id() {

        return crypto.randomUUID();

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    static nonce(

        length = 16

    ) {

        return crypto

            .randomBytes(length)

            .toString("hex");

    }

    /*
    ==========================================
    CHECKSUM
    ==========================================
    */

    static checksum(data) {

        return Hashing.sha256(data)

            .substring(0, 8);

    }

}

module.exports = Hashing;
