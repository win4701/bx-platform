"use strict";

/*
====================================================
BXS NETWORK
ENCRYPTION ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Encryption {

    static ALGORITHM =
        "aes-256-gcm";

    static KEY_LENGTH =
        32;

    static IV_LENGTH =
        12;

    static SALT_LENGTH =
        32;

    static TAG_LENGTH =
        16;

    static ITERATIONS =
        600000;

    static DIGEST =
        "sha256";

    /*
    ==========================================
    RANDOM
    ==========================================
    */

    static random(

        length = 32

    ) {

        return crypto

            .randomBytes(length);

    }

    /*
    ==========================================
    SALT
    ==========================================
    */

    static salt() {

        return Encryption.random(

            Encryption.SALT_LENGTH

        );

    }

    /*
    ==========================================
    IV
    ==========================================
    */

    static iv() {

        return Encryption.random(

            Encryption.IV_LENGTH

        );

    }

    /*
    ==========================================
    DERIVE KEY
    ==========================================
    */

    static deriveKey(

        password,

        salt

    ) {

        return crypto.pbkdf2Sync(

            password,

            salt,

            Encryption.ITERATIONS,

            Encryption.KEY_LENGTH,

            Encryption.DIGEST

        );

    }

    /*
    ==========================================
    ENCRYPT
    ==========================================
    */

    static encrypt(

        data,

        password

    ) {

        const salt =
            Encryption.salt();

        const iv =
            Encryption.iv();

        const key =

            Encryption.deriveKey(

                password,

                salt

            );

        const cipher =

            crypto.createCipheriv(

                Encryption.ALGORITHM,

                key,

                iv

            );

        const encrypted =

            Buffer.concat([

                cipher.update(

                    JSON.stringify(data),

                    "utf8"

                ),

                cipher.final()

            ]);

        const tag =

            cipher.getAuthTag();

        return {

            algorithm:
                Encryption.ALGORITHM,

            iterations:
                Encryption.ITERATIONS,

            salt:

                salt.toString("hex"),

            iv:

                iv.toString("hex"),

            tag:

                tag.toString("hex"),

            ciphertext:

                encrypted.toString("hex")

        };

    }

    /*
    ==========================================
    DECRYPT
    ==========================================
    */

    static decrypt(

        payload,

        password

    ) {

        const key =

            Encryption.deriveKey(

                password,

                Buffer.from(

                    payload.salt,

                    "hex"

                )

            );

        const decipher =

            crypto.createDecipheriv(

                payload.algorithm,

                key,

                Buffer.from(

                    payload.iv,

                    "hex"

                )

            );

        decipher.setAuthTag(

            Buffer.from(

                payload.tag,

                "hex"

            )

        );

        const decrypted =

            Buffer.concat([

                decipher.update(

                    Buffer.from(

                        payload.ciphertext,

                        "hex"

                    )

                ),

                decipher.final()

            ]);

        return JSON.parse(

            decrypted.toString()

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    static hash(data) {

        return crypto

            .createHash(

                Encryption.DIGEST

            )

            .update(

                typeof data === "string"

                    ? data

                    : JSON.stringify(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    HMAC
    ==========================================
    */

    static hmac(

        key,

        data

    ) {

        return crypto

            .createHmac(

                Encryption.DIGEST,

                key

            )

            .update(

                typeof data === "string"

                    ? data

                    : JSON.stringify(data)

            )

            .digest("hex");

    }

    /*
    ==========================================
    VERIFY HMAC
    ==========================================
    */

    static verifyHmac(

        key,

        data,

        signature

    ) {

        const calculated =

            Encryption.hmac(

                key,

                data

            );

        return crypto.timingSafeEqual(

            Buffer.from(

                calculated,

                "hex"

            ),

            Buffer.from(

                signature,

                "hex"

            )

        );

    }

    /*
    ==========================================
    RANDOM PASSWORD
    ==========================================
    */

    static password(

        length = 32

    ) {

        return crypto

            .randomBytes(length)

            .toString("base64")

            .substring(0, length);

    }

    /*
    ==========================================
    COMPARE HASH
    ==========================================
    */

    static compare(

        data,

        hash

    ) {

        return crypto.timingSafeEqual(

            Buffer.from(

                Encryption.hash(data),

                "hex"

            ),

            Buffer.from(

                hash,

                "hex"

            )

        );

    }

    /*
    ==========================================
    KEYPAIR
    ==========================================
    */

    static keyPair() {

        return crypto.generateKeyPairSync(

            "ed25519"

        );

    }

    /*
    ==========================================
    EXPORT KEY
    ==========================================
    */

    static exportKey(key) {

        return key.export({

            type: "pkcs8",

            format: "pem"

        });

    }

}

module.exports = Encryption;
