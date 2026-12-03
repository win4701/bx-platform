"use strict";

/**

* BXS NETWORK
* KEY MANAGER
* Version: 4.2.0
* 
* Secure in-memory secret management using:
* - AES-256-GCM authenticated encryption
* - scrypt key derivation
* - Random salt and IV per encryption
* - Secret versioning and rotation
* - Revocation and lifecycle events
* 
* Requirements:
* - Node.js 18+
* - A strong masterKey supplied through configuration
    */

const crypto = require("crypto");
const EventEmitter = require("events");

class KeyManager extends EventEmitter {
constructor(config = {}) {
super();

    if (!config || typeof config !== "object" || Array.isArray(config)) {
        throw new TypeError("KeyManager config must be an object");
    }

    if (
        typeof config.masterKey !== "string" &&
        !Buffer.isBuffer(config.masterKey)
    ) {
        throw new TypeError("A valid masterKey is required");
    }

    const masterKey = Buffer.isBuffer(config.masterKey)
        ? Buffer.from(config.masterKey)
        : Buffer.from(config.masterKey, "utf8");

    if (masterKey.length < 16) {
        throw new Error(
            "masterKey must contain at least 16 bytes"
        );
    }

    this.config = {
        maxSecrets: config.maxSecrets ?? 10000,
        maxMetadataBytes: config.maxMetadataBytes ?? 16384
    };

    this.validateConfig();

    // Keep the master key separate from the public configuration.
    this.masterKey = masterKey;

    this.keys = new Map();

    this.algorithm = "aes-256-gcm";
    this.kdf = "scrypt";
    this.encryptionVersion = 2;

    this.stats = {
        created: 0,
        updated: 0,
        rotated: 0,
        revoked: 0,
        deleted: 0,
        encryptionOperations: 0,
        decryptionOperations: 0,
        failedOperations: 0
    };
}

/**
 * Validate manager configuration.
 */
validateConfig() {
    if (
        !Number.isSafeInteger(this.config.maxSecrets) ||
        this.config.maxSecrets < 1
    ) {
        throw new Error("maxSecrets must be a positive integer");
    }

    if (
        !Number.isSafeInteger(this.config.maxMetadataBytes) ||
        this.config.maxMetadataBytes < 1
    ) {
        throw new Error(
            "maxMetadataBytes must be a positive integer"
        );
    }
}

/**
 * Clone data to prevent callers from modifying internal records.
 */
cloneData(value) {
    return structuredClone(value);
}

/**
 * Validate secret name.
 */
validateName(name) {
    if (typeof name !== "string" || !name.trim()) {
        throw new TypeError("Secret name must be a non-empty string");
    }

    if (name.length > 256) {
        throw new Error("Secret name is too long");
    }

    return name.trim();
}

/**
 * Validate secret value.
 */
validateValue(value) {
    if (typeof value !== "string" && !Buffer.isBuffer(value)) {
        throw new TypeError(
            "Secret value must be a string or Buffer"
        );
    }

    if (value.length === 0) {
        throw new Error("Secret value cannot be empty");
    }

    return value;
}

/**
 * Validate metadata.
 */
validateMetadata(metadata) {
    if (
        !metadata ||
        typeof metadata !== "object" ||
        Array.isArray(metadata)
    ) {
        throw new TypeError("Metadata must be an object");
    }

    const cloned = this.cloneData(metadata);
    const size = Buffer.byteLength(JSON.stringify(cloned), "utf8");

    if (size > this.config.maxMetadataBytes) {
        throw new Error("Secret metadata exceeds the allowed size");
    }

    return cloned;
}

/**
 * Derive a 256-bit encryption key from the master key.
 *
 * Each encrypted payload receives its own random salt.
 */
deriveKey(salt) {
    return crypto.scryptSync(
        this.masterKey,
        salt,
        32,
        {
            N: 16384,
            r: 8,
            p: 1,
            maxmem: 64 * 1024 * 1024
        }
    );
}

/**
 * Encrypt a secret.
 *
 * Returns a versioned payload containing all information
 * needed for authenticated decryption.
 */
encrypt(value) {
    this.validateValue(value);

    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = this.deriveKey(salt);

    try {
        const cipher = crypto.createCipheriv(
            this.algorithm,
            key,
            iv
        );

        const encrypted = Buffer.concat([
            cipher.update(value),
            cipher.final()
        ]);

        const tag = cipher.getAuthTag();

        this.stats.encryptionOperations++;

        return {
            version: this.encryptionVersion,
            algorithm: this.algorithm,
            kdf: this.kdf,
            salt: salt.toString("hex"),
            iv: iv.toString("hex"),
            tag: tag.toString("hex"),
            data: encrypted.toString("hex")
        };
    } finally {
        key.fill(0);
    }
}

/**
 * Validate an encrypted payload.
 */
validatePayload(payload) {
    if (!payload || typeof payload !== "object") {
        throw new TypeError("Invalid encrypted payload");
    }

    const isHex = (value, length) =>
        typeof value === "string" &&
        value.length === length &&
        /^[0-9a-f]+$/i.test(value);

    if (
        !isHex(payload.iv, 24) ||
        !isHex(payload.tag, 32) ||
        typeof payload.data !== "string" ||
        payload.data.length % 2 !== 0 ||
        !/^[0-9a-f]*$/i.test(payload.data)
    ) {
        throw new Error("Encrypted payload is malformed");
    }

    if (payload.version === 2) {
        if (
            payload.algorithm !== this.algorithm ||
            payload.kdf !== this.kdf ||
            !isHex(payload.salt, 32)
        ) {
            throw new Error("Unsupported encryption payload");
        }

        return;
    }

    // Version 1 compatibility:
    // The original implementation used SHA-256(masterKey)
    // and a 16-byte IV.
    if (
        payload.version === undefined &&
        payload.iv.length === 32
    ) {
        return;
    }

    throw new Error("Unsupported encryption payload version");
}

/**
 * Decrypt a secret.
 *
 * Supports V2 payloads and the original V1 payload format.
 */
decrypt(payload) {
    try {
        this.validatePayload(payload);

        let key;
        let iv;

        if (payload.version === 2) {
            const salt = Buffer.from(payload.salt, "hex");
            key = this.deriveKey(salt);
            iv = Buffer.from(payload.iv, "hex");
        } else {
            // Legacy V1 decryption support.
            key = crypto
                .createHash("sha256")
                .update(this.masterKey)
                .digest();

            iv = Buffer.from(payload.iv, "hex");
        }

        try {
            const decipher = crypto.createDecipheriv(
                this.algorithm,
                key,
                iv
            );

            decipher.setAuthTag(
                Buffer.from(payload.tag, "hex")
            );

            const decrypted = Buffer.concat([
                decipher.update(
                    Buffer.from(payload.data, "hex")
                ),
                decipher.final()
            ]);

            this.stats.decryptionOperations++;

            return decrypted.toString("utf8");
        } finally {
            key.fill(0);
        }
    } catch (error) {
        this.stats.failedOperations++;
        throw new Error(
            `Secret decryption failed: ${error.message}`
        );
    }
}

/**
 * Return a safe record without exposing internal references.
 */
getPublicRecord(record) {
    return {
        id: record.id,
        name: record.name,
        encrypted: this.cloneData(record.encrypted),
        metadata: this.cloneData(record.metadata),
        active: record.active,
        version: record.version,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt
    };
}

/**
 * Create a new encrypted secret.
 */
createSecret(name, value, metadata = {}) {
    name = this.validateName(name);
    this.validateValue(value);
    metadata = this.validateMetadata(metadata);

    if (this.keys.size >= this.config.maxSecrets) {
        throw new Error("Maximum secret storage capacity reached");
    }

    const id = crypto.randomUUID();
    const now = Date.now();

    const record = {
        id,
        name,
        encrypted: this.encrypt(value),
        metadata,
        active: true,
        version: 1,
        createdAt: now,
        updatedAt: now
    };

    this.keys.set(id, record);
    this.stats.created++;

    const result = this.getPublicRecord(record);

    this.emit("secret.created", result);

    return result;
}

/**
 * Retrieve and decrypt an active secret.
 */
getSecret(id) {
    const record = this.keys.get(id);

    if (!record || !record.active) {
        return null;
    }

    const result = this.getPublicRecord(record);

    result.value = this.decrypt(record.encrypted);

    return result;
}

/**
 * Check whether a secret exists.
 *
 * By default, revoked secrets are not considered available.
 */
exists(id, includeRevoked = false) {
    const record = this.keys.get(id);

    if (!record) {
        return false;
    }

    return includeRevoked || record.active;
}

/**
 * Update an active secret.
 */
updateSecret(id, value) {
    this.validateValue(value);

    const record = this.keys.get(id);

    if (!record || !record.active) {
        return null;
    }

    record.encrypted = this.encrypt(value);
    record.updatedAt = Date.now();
    record.version++;

    this.stats.updated++;

    const result = this.getPublicRecord(record);

    this.emit("secret.updated", result);

    return result;
}

/**
 * Rotate a secret encryption payload.
 *
 * The plaintext is decrypted and encrypted again with
 * a new random salt and IV.
 */
rotate(id) {
    const record = this.keys.get(id);

    if (!record || !record.active) {
        return null;
    }

    const value = this.decrypt(record.encrypted);

    record.encrypted = this.encrypt(value);
    record.version++;
    record.updatedAt = Date.now();

    this.stats.rotated++;

    const result = this.getPublicRecord(record);

    this.emit("secret.rotated", result);

    return result;
}

/**
 * Revoke a secret without deleting its encrypted data.
 */
revoke(id) {
    const record = this.keys.get(id);

    if (!record || !record.active) {
        return null;
    }

    record.active = false;
    record.updatedAt = Date.now();

    this.stats.revoked++;

    const result = this.getPublicRecord(record);

    this.emit("secret.revoked", result);

    return result;
}

/**
 * Delete a secret permanently from in-memory storage.
 */
delete(id) {
    const record = this.keys.get(id);

    if (!record) {
        return false;
    }

    this.keys.delete(id);
    this.stats.deleted++;

    this.emit("secret.deleted", id);

    return true;
}

/**
 * List stored secrets without exposing encrypted data.
 */
list(options = {}) {
    const includeRevoked = options.includeRevoked === true;

    return Array.from(this.keys.values())
        .filter(record => includeRevoked || record.active)
        .map(record => ({
            id: record.id,
            name: record.name,
            version: record.version,
            active: record.active,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
            metadata: this.cloneData(record.metadata)
        }));
}

/**
 * Permanently remove all stored secrets.
 */
clear() {
    const deletedIds = Array.from(this.keys.keys());

    this.keys.clear();

    for (const id of deletedIds) {
        this.stats.deleted++;
        this.emit("secret.deleted", id);
    }

    return deletedIds.length;
}

/**
 * Return operational statistics.
 */
statistics() {
    const active = Array.from(this.keys.values())
        .filter(record => record.active).length;

    return {
        totalSecrets: this.keys.size,
        activeSecrets: active,
        revokedSecrets: this.keys.size - active,
        ...this.stats
    };
}

/**
 * Return manager health information.
 */
health() {
    return {
        version: "4.2.0",
        online: true,
        encryptionAlgorithm: this.algorithm,
        keyDerivation: this.kdf,
        encryptionVersion: this.encryptionVersion,
        totalSecrets: this.keys.size,
        activeSecrets: Array.from(this.keys.values())
            .filter(record => record.active).length,
        timestamp: Date.now()
    };
}

}

module.exports = KeyManager;
