"use strict";

/*

BXS NETWORK
KEY MANAGER
Version: 1.0.0

*/

const crypto = require("crypto");
const EventEmitter = require("events");

class KeyManager extends EventEmitter {

constructor(config = {}) {

    super();

    this.config = config;

    this.keys = new Map();

    this.algorithm =
        "aes-256-gcm";

}

/*
==========================================
CREATE SECRET
==========================================
*/

createSecret(
    name,
    value,
    metadata = {}
) {

    const id =
        crypto.randomUUID();

    const encrypted =
        this.encrypt(
            value
        );

    const record = {

        id,

        name,

        encrypted,

        metadata,

        active: true,

        version: 1,

        createdAt:
            Date.now(),

        updatedAt:
            Date.now()

    };

    this.keys.set(
        id,
        record
    );

    this.emit(
        "secret.created",
        record
    );

    return record;

}

/*
==========================================
GET SECRET
==========================================
*/

getSecret(id) {

    const record =
        this.keys.get(id);

    if (!record) {

        return null;

    }

    return {

        ...record,

        value:
            this.decrypt(
                record.encrypted
            )

    };

}

/*
==========================================
EXISTS
==========================================
*/

exists(id) {

    return this.keys.has(id);

}

/*
==========================================
UPDATE SECRET
==========================================
*/

updateSecret(
    id,
    value
) {

    const record =
        this.keys.get(id);

    if (!record) {

        return null;

    }

    record.encrypted =
        this.encrypt(
            value
        );

    record.updatedAt =
        Date.now();

    this.emit(
        "secret.updated",
        record
    );

    return record;

}

/*
==========================================
ROTATE
==========================================
*/

rotate(id) {

    const record =
        this.keys.get(id);

    if (!record) {

        return null;

    }

    record.version++;

    record.updatedAt =
        Date.now();

    this.emit(
        "secret.rotated",
        record
    );

    return record;

}

/*
==========================================
REVOKE
==========================================
*/

revoke(id) {

    const record =
        this.keys.get(id);

    if (!record) {

        return null;

    }

    record.active =
        false;

    record.updatedAt =
        Date.now();

    this.emit(
        "secret.revoked",
        record
    );

    return record;

}

/*
==========================================
DELETE
==========================================
*/

delete(id) {

    const deleted =
        this.keys.delete(id);

    if (deleted) {

        this.emit(
            "secret.deleted",
            id
        );

    }

    return deleted;

}

/*
==========================================
LIST
==========================================
*/

list() {

    return Array.from(
        this.keys.values()
    ).map(secret => ({

        id:
            secret.id,

        name:
            secret.name,

        version:
            secret.version,

        active:
            secret.active,

        createdAt:
            secret.createdAt

    }));

}

/*
==========================================
ENCRYPT
==========================================
*/

encrypt(value) {

    const key =
        crypto
            .createHash("sha256")
            .update(
                this.config.masterKey
            )
            .digest();

    const iv =
        crypto.randomBytes(
            16
        );

    const cipher =
        crypto.createCipheriv(

            this.algorithm,

            key,

            iv

        );

    const encrypted =

        Buffer.concat([

            cipher.update(
                String(value)
            ),

            cipher.final()

        ]);

    const tag =
        cipher.getAuthTag();

    return {

        iv:
            iv.toString("hex"),

        tag:
            tag.toString("hex"),

        data:
            encrypted.toString(
                "hex"
            )

    };

}

/*
==========================================
DECRYPT
==========================================
*/

decrypt(payload) {

    const key =
        crypto
            .createHash("sha256")
            .update(
                this.config.masterKey
            )
            .digest();

    const decipher =
        crypto.createDecipheriv(

            this.algorithm,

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
                    payload.data,
                    "hex"
                )

            ),

            decipher.final()

        ]);

    return decrypted
        .toString();

}

/*
==========================================
HEALTH
==========================================
*/

health() {

    return {

        online: true,

        totalSecrets:
            this.keys.size,

        timestamp:
            Date.now()

    };

}

}

module.exports = KeyManager;
