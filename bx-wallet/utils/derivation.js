"use strict";

/*
====================================================
BXS NETWORK
HD DERIVATION ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Derivation {

    /*
    ==========================================
    MASTER KEY
    ==========================================
    */

    static master(seed) {

        const buffer =
            Buffer.isBuffer(seed)

                ? seed

                : Buffer.from(
                    String(seed),
                    "utf8"
                );

        const hmac =
            crypto.createHmac(
                "sha512",
                "BXS seed"
            );

        hmac.update(buffer);

        const digest =
            hmac.digest();

        return {

            privateKey:

                digest
                    .subarray(0, 32)
                    .toString("hex"),

            chainCode:

                digest
                    .subarray(32)
                    .toString("hex")

        };

    }

    /*
    ==========================================
    CHILD KEY
    ==========================================
    */

    static derive(

        privateKey,

        chainCode,

        index

    ) {

        const data = Buffer.concat([

            Buffer.from(
                privateKey,
                "hex"
            ),

            Buffer.from(
                index
                    .toString(16)
                    .padStart(8, "0"),
                "hex"
            )

        ]);

        const digest =
            crypto

                .createHmac(

                    "sha512",

                    Buffer.from(
                        chainCode,
                        "hex"
                    )

                )

                .update(data)

                .digest();

        return {

            index,

            privateKey:

                digest
                    .subarray(0, 32)
                    .toString("hex"),

            chainCode:

                digest
                    .subarray(32)
                    .toString("hex")

        };

    }

    /*
    ==========================================
    PATH
    ==========================================
    */

    static path(path) {

        if (

            typeof path !==
            "string"

        ) {

            throw new Error(
                "INVALID_PATH"
            );

        }

        return path

            .replace(/^m\//, "")

            .split("/")

            .map(step => {

                const hardened =
                    step.endsWith("'");

                return {

                    hardened,

                    index:

                        Number(

                            step.replace(
                                "'",
                                ""
                            )

                        )

                };

            });

    }

    /*
    ==========================================
    DERIVE PATH
    ==========================================
    */

    static derivePath(

        seed,

        path =
            "m/44'/7331'/0'/0/0"

    ) {

        let master =
            Derivation.master(
                seed
            );

        for (

            const node

            of

            Derivation.path(path)

        ) {

            master =
                Derivation.derive(

                    master.privateKey,

                    master.chainCode,

                    node.index +

                    (

                        node.hardened

                            ? 0x80000000

                            : 0

                    )

                );

        }

        return master;

    }

    /*
    ==========================================
    EXTENDED PRIVATE KEY
    ==========================================
    */

    static xprv(

        privateKey,

        chainCode

    ) {

        return [

            "xprv",

            privateKey,

            chainCode

        ].join(":");

    }

    /*
    ==========================================
    EXTENDED PUBLIC KEY
    ==========================================
    */

    static xpub(

        publicKey,

        chainCode

    ) {

        return [

            "xpub",

            publicKey,

            chainCode

        ].join(":");

    }

    /*
    ==========================================
    FINGERPRINT
    ==========================================
    */

    static fingerprint(

        publicKey

    ) {

        return crypto

            .createHash("sha256")

            .update(publicKey)

            .digest("hex")

            .substring(0, 8)

            .toUpperCase();

    }

    /*
    ==========================================
    VALIDATE PATH
    ==========================================
    */

    static validatePath(path) {

        return /^m(\/\d+'?)+$/

            .test(path);

    }

    /*
    ==========================================
    DEFAULT PATH
    ==========================================
    */

    static defaultPath(

        account = 0,

        change = 0,

        index = 0

    ) {

        return

`m/44'/7331'/${account}'/${change}/${index}`;

    }

    /*
    ==========================================
    RANDOM SEED
    ==========================================
    */

    static randomSeed(

        bytes = 32

    ) {

        return crypto

            .randomBytes(bytes)

            .toString("hex");

    }

}

module.exports = Derivation;
