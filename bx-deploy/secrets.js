"use strict";

/*
====================================================
BXS NETWORK
DEPLOY SECRETS MANAGER
Version: 4.2.0
====================================================

Security:
- AES-256-GCM authenticated encryption.
- Mandatory persistent master key.
- Secret-specific Additional Authenticated Data (AAD).
- No plaintext secrets in storage or cache.
- No plaintext returned by get() or list().
- Serialized mutations.
- Storage recovery and validation.
- In-memory rollback on persistence failure.

IMPORTANT:
The master key must be stored outside this manager,
preferably in a secure KMS or secrets environment.
Never persist it alongside encrypted secrets.
*/

const crypto = require("crypto");

const STORAGE_KEY = "deploy.secrets";
const CACHE_KEY = "deploy.secrets";

const VERSION = 1;
const ALGORITHM = "aes-256-gcm";

const DEFAULTS = Object.freeze({
    maxSecrets: 10000,
    maxNameLength: 128,
    maxValueLength: 1024 * 1024,
    maxMetadataBytes: 16 * 1024
});

class Secrets {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.algorithm = ALGORITHM;

        this.limits = {
            ...DEFAULTS,
            ...(this.config.limits || {})
        };

        this.masterKey = this._loadMasterKey(
            this.config.masterKey,
            this.config.masterKeyEncoding
        );

        this.secrets = new Map();

        this.metrics = {
            created: 0,
            updated: 0,
            deleted: 0,
            encrypted: 0,
            decrypted: 0,
            failedDecryptions: 0
        };

        this.mutationQueue = Promise.resolve();
        this.initialized = false;
        this.destroyed = false;
    }

    /*
    ==========================================
    KEY MANAGEMENT
    ==========================================
    */

    _loadMasterKey(value, encoding) {

        if (!value) {
            throw new Error(
                "A persistent 32-byte masterKey is required"
            );
        }

        let key;

        if (Buffer.isBuffer(value)) {
            key = Buffer.from(value);
        } else if (typeof value === "string") {

            if (encoding === "hex") {

                if (!/^[a-f0-9]{64}$/i.test(value)) {
                    throw new Error(
                        "Hex masterKey must contain exactly 64 characters"
                    );
                }

                key = Buffer.from(value, "hex");

            } else if (encoding === "base64") {

                key = Buffer.from(value, "base64");

                if (key.toString("base64") !== value) {
                    throw new Error("Invalid base64 masterKey");
                }

            } else {
                throw new Error(
                    "masterKeyEncoding must be 'hex' or 'base64'"
                );
            }

        } else {
            throw new Error(
                "masterKey must be a Buffer or encoded string"
            );
        }

        if (key.length !== 32) {
            throw new Error(
                "AES-256-GCM requires a 32-byte masterKey"
            );
        }

        return key;
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _assertActive() {

        if (this.destroyed) {
            throw new Error("Secrets manager is destroyed");
        }
    }

    _validateName(name) {

        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.length > this.limits.maxNameLength
        ) {
            throw new Error("Invalid secret name");
        }

        return name.trim();
    }

    _validateValue(value) {

        if (typeof value !== "string") {
            throw new Error(
                "Secret value must be a string"
            );
        }

        if (
            Buffer.byteLength(value, "utf8") >
            this.limits.maxValueLength
        ) {
            throw new Error("Secret value exceeds size limit");
        }

        return value;
    }

    _cloneMetadata(metadata = {}) {

        if (
            metadata === null ||
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new Error("Metadata must be an object");
        }

        let cloned;

        try {
            cloned = JSON.parse(JSON.stringify(metadata));
        } catch {
            throw new Error("Metadata must be JSON serializable");
        }

        const bytes = Buffer.byteLength(
            JSON.stringify(cloned),
            "utf8"
        );

        if (bytes > this.limits.maxMetadataBytes) {
            throw new Error("Metadata exceeds size limit");
        }

        return cloned;
    }

    _clone(value) {

        return JSON.parse(JSON.stringify(value));
    }

    /*
    ==========================================
    SERIALIZATION
    ==========================================
    */

    async _withMutation(operation) {

        this._assertActive();

        const run = this.mutationQueue.then(
            () => {
                this._assertActive();
                return operation();
            }
        );

        this.mutationQueue = run.catch(() => {});

        return run;
    }

    async _commit(operation) {

        const previousSecrets = new Map(
            Array.from(this.secrets.entries()).map(
                ([id, secret]) => [
                    id,
                    this._clone(secret)
                ]
            )
        );

        const previousMetrics = {
            ...this.metrics
        };

        try {

            const result = await operation();

            await this.persist();

            await this.warmCache();

            return result;

        } catch (error) {

            this.secrets = previousSecrets;
            this.metrics = previousMetrics;

            throw error;
        }
    }

    /*
    ==========================================
    ENCRYPTION
    ==========================================
    */

    _createAAD(id, name) {

        return Buffer.from(
            `BXS-DEPLOY-SECRETS:${VERSION}:${id}:${name}`,
            "utf8"
        );
    }

    encrypt(value, context = {}) {

        this._assertActive();

        value = this._validateValue(value);

        if (
            typeof context.id !== "string" ||
            typeof context.name !== "string"
        ) {
            throw new Error(
                "Encryption requires secret id and name"
            );
        }

        const iv = crypto.randomBytes(12);

        const cipher = crypto.createCipheriv(
            ALGORITHM,
            this.masterKey,
            iv,
            {
                authTagLength: 16
            }
        );

        cipher.setAAD(
            this._createAAD(context.id, context.name)
        );

        const encrypted = Buffer.concat([
            cipher.update(value, "utf8"),
            cipher.final()
        ]);

        return {
            version: VERSION,
            algorithm: ALGORITHM,
            iv: iv.toString("hex"),
            tag: cipher.getAuthTag().toString("hex"),
            data: encrypted.toString("hex")
        };
    }

    decrypt(encrypted, context = {}) {

        this._assertActive();

        try {

            if (
                !encrypted ||
                encrypted.version !== VERSION ||
                encrypted.algorithm !== ALGORITHM ||
                typeof encrypted.iv !== "string" ||
                typeof encrypted.tag !== "string" ||
                typeof encrypted.data !== "string"
            ) {
                throw new Error("Invalid encrypted secret format");
            }

            if (
                !/^[a-f0-9]{24}$/i.test(encrypted.iv) ||
                !/^[a-f0-9]{32}$/i.test(encrypted.tag) ||
                !/^(?:[a-f0-9]{2})*$/i.test(encrypted.data)
            ) {
                throw new Error("Invalid encrypted secret encoding");
            }

            if (
                typeof context.id !== "string" ||
                typeof context.name !== "string"
            ) {
                throw new Error("Invalid decryption context");
            }

            const decipher = crypto.createDecipheriv(
                ALGORITHM,
                this.masterKey,
                Buffer.from(encrypted.iv, "hex"),
                {
                    authTagLength: 16
                }
            );

            decipher.setAAD(
                this._createAAD(context.id, context.name)
            );

            decipher.setAuthTag(
                Buffer.from(encrypted.tag, "hex")
            );

            const decrypted = Buffer.concat([
                decipher.update(
                    Buffer.from(encrypted.data, "hex")
                ),
                decipher.final()
            ]);

            this.metrics.decrypted++;

            return decrypted.toString("utf8");

        } catch (error) {

            this.metrics.failedDecryptions++;

            throw new Error(
                "Secret decryption failed: authentication or key validation error"
            );
        }
    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return this._withMutation(async () => {

            return this._commit(async () => {

                if (this.secrets.size >= this.limits.maxSecrets) {
                    throw new Error("Maximum secrets limit reached");
                }

                const name = this._validateName(data.name);

                const value = this._validateValue(data.value);

                const metadata = this._cloneMetadata(
                    data.metadata || {}
                );

                const id = crypto.randomUUID();

                const secret = {
                    id,
                    name,
                    value: this.encrypt(value, { id, name }),
                    metadata,
                    createdAt: Date.now(),
                    updatedAt: null
                };

                this.secrets.set(id, secret);

                this.metrics.created++;
                this.metrics.encrypted++;

                return this._publicRecord(secret);
            });
        });
    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, value) {

        return this._withMutation(async () => {

            return this._commit(async () => {

                const secret = this.secrets.get(id);

                if (!secret) {
                    return null;
                }

                value = this._validateValue(value);

                secret.value = this.encrypt(value, {
                    id: secret.id,
                    name: secret.name
                });

                secret.updatedAt = Date.now();

                this.metrics.updated++;
                this.metrics.encrypted++;

                return this._publicRecord(secret);
            });
        });
    }

    /*
    ==========================================
    UPDATE METADATA
    ==========================================
    */

    async updateMetadata(id, metadata) {

        return this._withMutation(async () => {

            return this._commit(async () => {

                const secret = this.secrets.get(id);

                if (!secret) {
                    return null;
                }

                secret.metadata = this._cloneMetadata(metadata);
                secret.updatedAt = Date.now();

                this.metrics.updated++;

                return this._publicRecord(secret);
            });
        });
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return this._withMutation(async () => {

            return this._commit(async () => {

                if (!this.secrets.has(id)) {
                    return false;
                }

                this.secrets.delete(id);
                this.metrics.deleted++;

                return true;
            });
        });
    }

    /*
    ==========================================
    REVEAL
    ==========================================
    */

    reveal(id) {

        this._assertActive();

        const secret = this.secrets.get(id);

        if (!secret) {
            return null;
        }

        return this.decrypt(secret.value, {
            id: secret.id,
            name: secret.name
        });
    }

    /*
    ==========================================
    PUBLIC RECORD
    ==========================================
    */

    _publicRecord(secret) {

        return {
            id: secret.id,
            name: secret.name,
            metadata: this._cloneMetadata(secret.metadata),
            createdAt: secret.createdAt,
            updatedAt: secret.updatedAt
        };
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        this._assertActive();

        const secret = this.secrets.get(id);

        return secret
            ? this._publicRecord(secret)
            : null;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        this._assertActive();

        return this.secrets.has(id);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list(options = {}) {

        this._assertActive();

        let records = Array.from(
            this.secrets.values()
        ).map(secret => this._publicRecord(secret));

        if (options.name) {

            const keyword = String(options.name).toLowerCase();

            records = records.filter(
                secret => secret.name.toLowerCase().includes(keyword)
            );
        }

        if (options.limit !== undefined) {

            const limit = Number(options.limit);

            if (
                !Number.isInteger(limit) ||
                limit < 0
            ) {
                throw new Error("Invalid list limit");
            }

            records = records.slice(0, limit);
        }

        return records;
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword = "") {

        this._assertActive();

        keyword = String(keyword).toLowerCase();

        return this.list().filter(secret =>
            secret.name.toLowerCase().includes(keyword)
        );
    }

    /*
    ==========================================
    PERSISTENCE
    ==========================================
    */

    async persist() {

        this._assertActive();

        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== "function") {
            throw new Error("Storage.set() is required");
        }

        const snapshot = Array.from(
            this.secrets.values()
        ).map(secret => this._clone(secret));

        await this.storage.set(
            STORAGE_KEY,
            snapshot
        );

        return true;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        this._assertActive();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new Error("Cache.set() is required");
        }

        // Cache contains metadata only.
        // Never cache encrypted or plaintext secret values.

        await this.cache.set(
            CACHE_KEY,
            this.list()
        );

        return true;
    }

    /*
    ==========================================
    INITIALIZE / RECOVERY
    ==========================================
    */

    async initialize(options = {}) {

        return this._withMutation(async () => {

            if (this.initialized && !options.force) {
                return this.health();
            }

            if (
                !this.storage ||
                typeof this.storage.get !== "function"
            ) {
                throw new Error(
                    "Storage.get() is required for recovery"
                );
            }

            const stored = await this.storage.get(STORAGE_KEY);

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new Error("Invalid persisted secrets data");
            }

            const recovered = new Map();

            for (const item of stored || []) {

                this._validateStoredSecret(item);

                if (recovered.has(item.id)) {
                    throw new Error("Duplicate secret ID in storage");
                }

                recovered.set(
                    item.id,
                    this._clone(item)
                );
            }

            this.secrets = recovered;
            this.initialized = true;

            await this.warmCache();

            return this.health();
        });
    }

    _validateStoredSecret(secret) {

        if (
            !secret ||
            typeof secret !== "object" ||
            typeof secret.id !== "string" ||
            typeof secret.name !== "string" ||
            !secret.name.trim() ||
            !secret.value ||
            secret.value.version !== VERSION ||
            secret.value.algorithm !== ALGORITHM ||
            typeof secret.createdAt !== "number" ||
            !Number.isFinite(secret.createdAt)
        ) {
            throw new Error("Invalid stored secret record");
        }

        this._cloneMetadata(secret.metadata || {});

        const encrypted = secret.value;

        if (
            typeof encrypted.iv !== "string" ||
            typeof encrypted.tag !== "string" ||
            typeof encrypted.data !== "string" ||
            !/^[a-f0-9]{24}$/i.test(encrypted.iv) ||
            !/^[a-f0-9]{32}$/i.test(encrypted.tag) ||
            !/^(?:[a-f0-9]{2})*$/i.test(encrypted.data)
        ) {
            throw new Error("Invalid stored encrypted value");
        }
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this._assertActive();

        return {
            total: this.secrets.size,
            created: this.metrics.created,
            updated: this.metrics.updated,
            deleted: this.metrics.deleted,
            encrypted: this.metrics.encrypted,
            decrypted: this.metrics.decrypted,
            failedDecryptions: this.metrics.failedDecryptions
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        this._assertActive();

        return {
            online: true,
            service: "deploy-secrets",
            version: "4.2.0",
            initialized: this.initialized,
            encryption: ALGORITHM,
            keyConfigured: Boolean(this.masterKey),
            secrets: this.secrets.size,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {

        if (this.destroyed) {
            return true;
        }

        await this.mutationQueue;

        this.secrets.clear();

        this.masterKey.fill(0);

        this.destroyed = true;

        return true;
    }

}

module.exports = Secrets;
