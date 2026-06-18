"use strict";

/*
====================================================
BXS NETWORK
KEYSTORE ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class KeystoreEngine {

    constructor(options = {}) {

        this.config =
            options.config;

        this.algorithm =
            "aes-256-gcm";

        this.iterations =

            options.iterations ||

            310000;

    }

    /*
    ==========================================
    KEY DERIVATION
    ==========================================
    */

    deriveKey(
        password,
        salt
    ) {

        return crypto.pbkdf2Sync(

            password,

            salt,

            this.iterations,

            32,

            "sha256"

        );

    }

    /*
    ==========================================
    ENCRYPT
    ==========================================
    */

    async encrypt(
        payload,
        password
    ) {

        const salt =

            crypto.randomBytes(
                16
            );

        const iv =

            crypto.randomBytes(
                12
            );

        const key =

            this.deriveKey(
                password,
                salt
            );

        const cipher =

            crypto.createCipheriv(

                this.algorithm,

                key,

                iv

            );

        const encrypted = Buffer.concat([

            cipher.update(

                JSON.stringify(
                    payload
                ),

                "utf8"

            ),

            cipher.final()

        ]);

        const tag =

            cipher.getAuthTag();

        return {

            version: 1,

            algorithm:
                this.algorithm,

            iterations:
                this.iterations,

            salt:
                salt.toString(
                    "hex"
                ),

            iv:
                iv.toString(
                    "hex"
                ),

            tag:
                tag.toString(
                    "hex"
                ),

            ciphertext:

                encrypted.toString(
                    "hex"
                ),

            createdAt:
                Date.now()

        };

    }

    /*
    ==========================================
    DECRYPT
    ==========================================
    */

    async decrypt(
        keystore,
        password
    ) {

        const salt =

            Buffer.from(
                keystore.salt,
                "hex"
            );

        const iv =

            Buffer.from(
                keystore.iv,
                "hex"
            );

        const tag =

            Buffer.from(
                keystore.tag,
                "hex"
            );

        const encrypted =

            Buffer.from(

                keystore.ciphertext,

                "hex"

            );

        const key =

            this.deriveKey(
                password,
                salt
            );

        const decipher =

            crypto.createDecipheriv(

                keystore.algorithm,

                key,

                iv

            );

        decipher.setAuthTag(
            tag
        );

        const decrypted =

            Buffer.concat([

                decipher.update(
                    encrypted
                ),

                decipher.final()

            ]);

        return JSON.parse(

            decrypted.toString(
                "utf8"
            )

        );

    }

    /*
    ==========================================
    VERIFY PASSWORD
    ==========================================
    */

    async verify(
        keystore,
        password
    ) {

        try {

            await this.decrypt(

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
    CHANGE PASSWORD
    ==========================================
    */

    async changePassword(

        keystore,

        oldPassword,

        newPassword

    ) {

        const payload =

            await this.decrypt(

                keystore,

                oldPassword

            );

        return this.encrypt(

            payload,

            newPassword

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export(
        keystore
    ) {

        return JSON.stringify(

            keystore,

            null,

            2

        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(
        json
    ) {

        return JSON.parse(
            json
        );

    }

    /*
    ==========================================
    KEY FINGERPRINT
    ==========================================
    */

    fingerprint(
        publicKey
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(
                publicKey
            )

            .digest("hex")

            .slice(0, 16);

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

            iterations:
                this.iterations,

            timestamp:
                Date.now()

        };

    }

}

module.exports =  KeystoreEngine;
