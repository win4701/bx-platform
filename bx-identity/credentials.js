
"use strict";

/*
====================================================
BXS NETWORK
VERIFIABLE CREDENTIALS ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Credential issuance
- Integrity verification
- Revocation and expiration
- Holder / issuer / type indexes
- Search and lookup
- Storage and cache integration
- Statistics and health monitoring

Compatibility:
- Preserves V3 public methods
- Preserves SHA-256 JSON hash format
- Preserves existing storage keys
- Does not assume a signature protocol
====================================================
*/

const crypto = require("crypto");

class CredentialsManagerError extends Error {
    constructor(
        message,
        code = "CREDENTIALS_ERROR",
        details = null
    ) {
        super(message);

        this.name = "CredentialsManagerError";
        this.code = code;
        this.details = details;
    }
}

class CredentialsManager {

    constructor(options = {}) {
        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Credentials options must be an object"
            );
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.credentials = new Map();

        this.byHolder = new Map();
        this.byIssuer = new Map();
        this.byType = new Map();

        this.revoked = new Set();

        this.metrics = {
            issued: 0,
            verified: 0,
            revoked: 0,
            expired: 0,
            errors: 0
        };

        this.destroyed = false;
    }

    /*
    ==========================================
    INTERNAL
    ==========================================
    */

    _assertActive() {
        if (this.destroyed) {
            throw new CredentialsManagerError(
                "Credentials manager has been destroyed",
                "MANAGER_DESTROYED"
            );
        }
    }

    _isObject(value) {
        if (
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            return false;
        }

        const prototype = Object.getPrototypeOf(value);

        return (
            prototype === Object.prototype ||
            prototype === null
        );
    }

    _clone(value, seen = new WeakMap()) {
        if (
            value === null ||
            typeof value !== "object"
        ) {
            return value;
        }

        if (seen.has(value)) {
            throw new CredentialsManagerError(
                "Circular credential data is not supported",
                "CIRCULAR_DATA"
            );
        }

        if (value instanceof Date) {
            return new Date(value.getTime());
        }

        if (Buffer.isBuffer(value)) {
            return Buffer.from(value);
        }

        if (Array.isArray(value)) {
            seen.set(value, true);

            const result = value.map(item =>
                this._clone(item, seen)
            );

            seen.delete(value);

            return result;
        }

        if (!this._isObject(value)) {
            throw new CredentialsManagerError(
                "Credential data must contain plain objects",
                "INVALID_OBJECT_TYPE"
            );
        }

        seen.set(value, true);

        const result = {};

        for (const [key, item] of Object.entries(value)) {
            if (
                key === "__proto__" ||
                key === "constructor" ||
                key === "prototype"
            ) {
                continue;
            }

            result[key] = this._clone(item, seen);
        }

        seen.delete(value);

        return result;
    }

    _validateIdentifier(value, field) {
        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            throw new CredentialsManagerError(
                `${field} must be a non-empty string`,
                "INVALID_IDENTIFIER",
                { field }
            );
        }

        return value.trim();
    }

    _validateCredentialInput(credential) {
        if (!this._isObject(credential)) {
            throw new CredentialsManagerError(
                "Credential must be a plain object",
                "INVALID_CREDENTIAL"
            );
        }

        this._validateIdentifier(
            credential.issuer,
            "issuer"
        );

        this._validateIdentifier(
            credential.holder,
            "holder"
        );

        if (
            credential.type !== undefined &&
            (
                typeof credential.type !== "string" ||
                credential.type.trim().length === 0
            )
        ) {
            throw new CredentialsManagerError(
                "Credential type must be a non-empty string",
                "INVALID_CREDENTIAL_TYPE"
            );
        }

        if (
            credential.claims !== undefined &&
            !this._isObject(credential.claims)
        ) {
            throw new CredentialsManagerError(
                "Credential claims must be an object",
                "INVALID_CLAIMS"
            );
        }

        if (
            credential.expiresAt !== undefined &&
            credential.expiresAt !== null
        ) {
            const expiration =
                Number(credential.expiresAt);

            if (
                !Number.isFinite(expiration) ||
                expiration <= 0
            ) {
                throw new CredentialsManagerError(
                    "Invalid credential expiration",
                    "INVALID_EXPIRATION"
                );
            }
        }
    }

    _snapshot(record) {
        return this._clone(record);
    }

    _addIndex(index, key, id) {
        if (!index.has(key)) {
            index.set(key, new Set());
        }

        index.get(key).add(id);
    }

    _removeIndex(index, key, id) {
        const entries = index.get(key);

        if (!entries) {
            return;
        }

        entries.delete(id);

        if (entries.size === 0) {
            index.delete(key);
        }
    }

    _removeFromIndexes(record) {
        this._removeIndex(
            this.byHolder,
            record.holder,
            record.id
        );

        this._removeIndex(
            this.byIssuer,
            record.issuer,
            record.id
        );

        this._removeIndex(
            this.byType,
            record.type,
            record.id
        );
    }

    _isExpired(record, now = Date.now()) {
        if (
            record.expiresAt === null ||
            record.expiresAt === undefined
        ) {
            return false;
        }

        return now > Number(record.expiresAt);
    }

    _markExpired(record) {
        if (record.status === "EXPIRED") {
            return;
        }

        if (record.status !== "ACTIVE") {
            return;
        }

        record.status = "EXPIRED";

        this.metrics.expired += 1;
    }

    /*
    ==========================================
    ISSUE
    ==========================================
    */

    async issue(credential = {}) {
        this._assertActive();

        try {
            this._validateCredentialInput(credential);

            const id = credential.id
                ? this._validateIdentifier(
                    credential.id,
                    "id"
                )
                : crypto.randomUUID();

            if (this.credentials.has(id)) {
                throw new CredentialsManagerError(
                    "Credential already exists",
                    "CREDENTIAL_EXISTS",
                    { id }
                );
            }

            const record = {
                id,

                issuer: credential.issuer.trim(),

                holder: credential.holder.trim(),

                type: credential.type
                    ? credential.type.trim()
                    : "GENERAL",

                claims: this._clone(
                    credential.claims || {}
                ),

                issuedAt: Date.now(),

                expiresAt:
                    credential.expiresAt ?? null,

                status: "ACTIVE"
            };

            record.hash = this.hash(record);

            // Persist before changing in-memory indexes.
            await this.persist(record);

            this._assertActive();

            this.credentials.set(
                id,
                record
            );

            this.index(record);

            this.metrics.issued += 1;

            return this._snapshot(record);

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    index(record) {
        this._assertActive();

        if (!this._isObject(record)) {
            throw new CredentialsManagerError(
                "Invalid credential record",
                "INVALID_CREDENTIAL"
            );
        }

        this._addIndex(
            this.byHolder,
            record.holder,
            record.id
        );

        this._addIndex(
            this.byIssuer,
            record.issuer,
            record.id
        );

        this._addIndex(
            this.byType,
            record.type,
            record.id
        );

        return true;
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {
        this._assertActive();

        const credential = this.credentials.get(id);

        if (!credential) {
            return false;
        }

        if (
            credential.status !== "ACTIVE" ||
            this.revoked.has(id)
        ) {
            return false;
        }

        if (this._isExpired(credential)) {
            this._markExpired(credential);

            return false;
        }

        const calculatedHash = this.hash(
            credential
        );

        if (
            typeof credential.hash !== "string" ||
            calculatedHash !== credential.hash
        ) {
            return false;
        }

        this.metrics.verified += 1;

        return true;
    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    revoke(id) {
        this._assertActive();

        const credential = this.credentials.get(id);

        if (!credential) {
            return false;
        }

        if (
            credential.status === "REVOKED" ||
            this.revoked.has(id)
        ) {
            return false;
        }

        if (credential.status !== "ACTIVE") {
            return false;
        }

        credential.status = "REVOKED";

        this.revoked.add(id);

        this.metrics.revoked += 1;

        return true;
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(id) {
        this._assertActive();

        const credential = this.credentials.get(id);

        return credential
            ? this._snapshot(credential)
            : null;
    }

    holder(address) {
        this._assertActive();

        const ids = this.byHolder.get(address);

        if (!ids) {
            return [];
        }

        return Array.from(ids)
            .map(id => this.get(id))
            .filter(Boolean);
    }

    issuer(address) {
        this._assertActive();

        const ids = this.byIssuer.get(address);

        if (!ids) {
            return [];
        }

        return Array.from(ids)
            .map(id => this.get(id))
            .filter(Boolean);
    }

    type(type) {
        this._assertActive();

        const ids = this.byType.get(type);

        if (!ids) {
            return [];
        }

        return Array.from(ids)
            .map(id => this.get(id))
            .filter(Boolean);
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        this._assertActive();

        if (typeof keyword !== "string") {
            throw new TypeError(
                "Search keyword must be a string"
            );
        }

        const query = keyword.toLowerCase();

        return this.list().filter(credential => {
            return [
                credential.id,
                credential.holder,
                credential.issuer,
                credential.type
            ].some(value =>
                String(value).toLowerCase().includes(query)
            );
        });
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        this._assertActive();

        return Array.from(
            this.credentials.values()
        ).map(record =>
            this._snapshot(record)
        );
    }

    active() {
        this._assertActive();

        return Array.from(
            this.credentials.values()
        )
            .filter(record => {
                if (record.status !== "ACTIVE") {
                    return false;
                }

                if (this._isExpired(record)) {
                    this._markExpired(record);
                    return false;
                }

                return true;
            })
            .map(record => this._snapshot(record));
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {
        this._assertActive();

        const record = this.credentials.get(id);

        if (!record) {
            return false;
        }

        this._removeFromIndexes(record);

        this.revoked.delete(id);

        return this.credentials.delete(id);
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(record) {
        this._assertActive();

        if (!this.storage) {
            return;
        }

        if (typeof this.storage.set !== "function") {
            throw new CredentialsManagerError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `credential:${record.id}`,
            this._snapshot(record)
        );

        this._assertActive();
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
            throw new CredentialsManagerError(
                "Cache adapter must implement set()",
                "INVALID_CACHE_ADAPTER"
            );
        }

        await this.cache.set(
            "identity.credentials",
            this.list()
        );

        this._assertActive();

        return true;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(data) {
        if (!this._isObject(data)) {
            throw new CredentialsManagerError(
                "Hash input must be a plain object",
                "INVALID_HASH_INPUT"
            );
        }

        const copy = this._clone(data);

        delete copy.hash;

        return crypto
            .createHash("sha256")
            .update(JSON.stringify(copy), "utf8")
            .digest("hex");
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this._assertActive();

        const activeCount = this.active().length;

        return {
            credentials: this.credentials.size,

            active: activeCount,

            revoked: this.revoked.size,

            issued: this.metrics.issued,

            verified: this.metrics.verified,

            expired: this.metrics.expired,

            errors: this.metrics.errors
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            module: "credentials",

            version: "4.2.0",

            online: !this.destroyed,

            healthy: !this.destroyed,

            credentials: this.credentials.size,

            revoked: this.revoked.size,

            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.destroyed) {
            return true;
        }

        this.credentials.clear();

        this.byHolder.clear();
        this.byIssuer.clear();
        this.byType.clear();

        this.revoked.clear();

        this.storage = null;
        this.cache = null;

        this.destroyed = true;

        return true;
    }

}

CredentialsManager.CredentialsManagerError =
    CredentialsManagerError;

CredentialsManager.VERSION = "4.2.0";

module.exports = CredentialsManager;
