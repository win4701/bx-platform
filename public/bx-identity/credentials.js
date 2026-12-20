
"use strict";

/*
====================================================
BXS NETWORK
VERIFIABLE CREDENTIALS ENGINE
Version: 4.2.0
====================================================

Features:
- Credential issuance
- Integrity verification
- Revocation and expiration
- Holder / issuer / type indexes
- Search and lookup
- Persistence and cache integration
- Concurrency protection
- Safe deletion
- Lifecycle management

Compatibility:
- Preserves V4.2 public methods
- Preserves SHA-256 JSON hash format
- Preserves storage keys: credential:${id}
- Does not assume a signature protocol

Security:
- SHA-256 verifies data integrity only.
- It does not prove issuer identity or ownership.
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
            deleted: 0,
            errors: 0
        };

        this.pending = new Map();
        this.reservedIds = new Set();
        this.expiredIds = new Set();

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
                throw new CredentialsManagerError(
                    "Unsafe credential object key",
                    "UNSAFE_OBJECT_KEY"
                );
            }

            result[key] = this._clone(item, seen);
        }

        seen.delete(value);

        return result;
    }

    _snapshot(record) {
        return this._clone(record);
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

        if (
            credential.id !== undefined &&
            credential.id !== null
        ) {
            this._validateIdentifier(
                credential.id,
                "id"
            );
        }
    }

    _assertNoPending(id) {

        if (this.pending.has(id)) {
            throw new CredentialsManagerError(
                "Credential operation already in progress",
                "OPERATION_IN_PROGRESS",
                { id }
            );
        }
    }

    _beginOperation(id, operation) {

        this._assertActive();
        this._assertNoPending(id);

        const token = Symbol(operation);

        this.pending.set(id, token);

        return token;
    }

    _endOperation(id, token) {

        if (this.pending.get(id) === token) {
            this.pending.delete(id);
        }
    }

    _assertOperation(id, token) {

        this._assertActive();

        if (this.pending.get(id) !== token) {
            throw new CredentialsManagerError(
                "Credential operation is no longer valid",
                "OPERATION_INVALIDATED",
                { id }
            );
        }
    }

    /*
    ==========================================
    INDEX HELPERS
    ==========================================
    */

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

    _addToIndexes(record) {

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
    }

    _isExpired(record, now = Date.now()) {

        if (
            record.expiresAt === null ||
            record.expiresAt === undefined
        ) {
            return false;
        }

        return now >= Number(record.expiresAt);
    }

    _markExpired(record) {

        if (
            record.status !== "ACTIVE" ||
            !this._isExpired(record)
        ) {
            return false;
        }

        if (!this.expiredIds.has(record.id)) {

            this.expiredIds.add(record.id);

            this.metrics.expired++;
        }

        return true;
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async _persistRecord(record) {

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

    async _deleteStoredRecord(id) {

        this._assertActive();

        if (!this.storage) {
            return;
        }

        if (typeof this.storage.delete !== "function") {
            throw new CredentialsManagerError(
                "Storage adapter must implement delete()",
                "STORAGE_DELETE_UNSUPPORTED"
            );
        }

        await this.storage.delete(
            `credential:${id}`
        );

        this._assertActive();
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

            if (
                this.credentials.has(id) ||
                this.reservedIds.has(id)
            ) {
                throw new CredentialsManagerError(
                    "Credential already exists or is being created",
                    "CREDENTIAL_EXISTS",
                    { id }
                );
            }

            this.reservedIds.add(id);

            const token =
                this._beginOperation(id, "issue");

            try {

                const now = Date.now();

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

                    issuedAt: now,

                    expiresAt:
                        credential.expiresAt ?? null,

                    status: "ACTIVE"
                };

                record.hash = this.hash(record);

                await this._persistRecord(record);

                this._assertOperation(id, token);

                this.credentials.set(
                    id,
                    this._snapshot(record)
                );

                this._addToIndexes(record);

                this.metrics.issued++;

                return this._snapshot(record);

            } finally {

                this._endOperation(id, token);

                this.reservedIds.delete(id);
            }

        } catch (error) {

            this.metrics.errors++;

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

        const existing =
            this.credentials.get(record.id);

        if (!existing) {
            throw new CredentialsManagerError(
                "Cannot index an unregistered credential",
                "CREDENTIAL_NOT_REGISTERED"
            );
        }

        if (
            existing.holder !== record.holder ||
            existing.issuer !== record.issuer ||
            existing.type !== record.type
        ) {
            throw new CredentialsManagerError(
                "Credential index data mismatch",
                "INDEX_DATA_MISMATCH"
            );
        }

        this._addToIndexes(existing);

        return true;
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        this._assertActive();

        const credential =
            this.credentials.get(id);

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

        const calculatedHash =
            this.hash(credential);

        if (
            typeof credential.hash !== "string" ||
            calculatedHash !== credential.hash
        ) {
            return false;
        }

        this.metrics.verified++;

        return true;
    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    async revoke(id) {

        this._assertActive();

        const credential =
            this.credentials.get(id);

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

        const token =
            this._beginOperation(id, "revoke");

        try {

            const next = {
                ...credential,
                status: "REVOKED"
            };

            /*
             * Preserve the existing hash contract:
             * hash covers the record excluding hash.
             */

            next.hash = this.hash(next);

            await this._persistRecord(next);

            this._assertOperation(id, token);

            this.credentials.set(
                id,
                this._snapshot(next)
            );

            this.revoked.add(id);

            this.metrics.revoked++;

            return true;

        } catch (error) {

            this.metrics.errors++;

            throw error;

        } finally {

            this._endOperation(id, token);
        }
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(id) {

        this._assertActive();

        const credential =
            this.credentials.get(id);

        return credential
            ? this._snapshot(credential)
            : null;
    }

    _lookup(index, key) {

        this._assertActive();

        const ids = index.get(key);

        if (!ids) {
            return [];
        }

        return Array.from(ids)
            .map(id => this.get(id))
            .filter(Boolean);
    }

    holder(address) {
        return this._lookup(
            this.byHolder,
            address
        );
    }

    issuer(address) {
        return this._lookup(
            this.byIssuer,
            address
        );
    }

    type(type) {
        return this._lookup(
            this.byType,
            type
        );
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

        const query =
            keyword.trim().toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(credential => {

            return [
                credential.id,
                credential.holder,
                credential.issuer,
                credential.type
            ].some(value =>
                String(value)
                    .toLowerCase()
                    .includes(query)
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

        const now = Date.now();

        return Array.from(
            this.credentials.values()
        )
        .filter(record => {

            if (
                record.status !== "ACTIVE" ||
                this.revoked.has(record.id)
            ) {
                return false;
            }

            if (this._isExpired(record, now)) {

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

    async delete(id) {

        this._assertActive();

        const record =
            this.credentials.get(id);

        if (!record) {
            return false;
        }

        const token =
            this._beginOperation(id, "delete");

        try {

            /*
             * Delete persistent data first.
             * Memory and indexes remain unchanged
             * if storage deletion fails.
             */

            await this._deleteStoredRecord(id);

            this._assertOperation(id, token);

            this._removeFromIndexes(record);

            this.credentials.delete(id);

            this.revoked.delete(id);

            this.expiredIds.delete(id);

            this.metrics.deleted++;

            return true;

        } catch (error) {

            this.metrics.errors++;

            throw error;

        } finally {

            this._endOperation(id, token);
        }
    }

    /*
    ==========================================
    PERSIST
    ==========================================
    */

    async persist(record) {

        this._assertActive();

        if (!this._isObject(record)) {
            throw new CredentialsManagerError(
                "Invalid credential record",
                "INVALID_CREDENTIAL"
            );
        }

        const existing =
            this.credentials.get(record.id);

        if (!existing) {
            return false;
        }

        if (
            existing.hash !== record.hash ||
            existing.issuer !== record.issuer ||
            existing.holder !== record.holder
        ) {
            throw new CredentialsManagerError(
                "Credential persistence snapshot mismatch",
                "PERSISTENCE_MISMATCH"
            );
        }

        await this._persistRecord(existing);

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
            .update(
                JSON.stringify(copy),
                "utf8"
            )
            .digest("hex");
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this._assertActive();

        const activeCount =
            this.active().length;

        return {

            credentials: this.credentials.size,

            active: activeCount,

            revoked: this.revoked.size,

            issued: this.metrics.issued,

            verified: this.metrics.verified,

            expired: this.metrics.expired,

            deleted: this.metrics.deleted,

            errors: this.metrics.errors,

            pending: this.pending.size
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        const online = !this.destroyed;

        return {

            module: "credentials",

            version: CredentialsManager.VERSION,

            online,

            healthy: online,

            credentials: this.credentials.size,

            revoked: this.revoked.size,

            pending: this.pending.size,

            storageConfigured: Boolean(this.storage),

            cacheConfigured: Boolean(this.cache),

            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy(options = {}) {

        if (this.destroyed) {
            return true;
        }

        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Destroy options must be an object"
            );
        }

        if (this.pending.size > 0) {
            throw new CredentialsManagerError(
                "Cannot destroy while operations are running",
                "OPERATIONS_IN_PROGRESS",
                {
                    pending: this.pending.size
                }
            );
        }

        this.credentials.clear();

        this.byHolder.clear();
        this.byIssuer.clear();
        this.byType.clear();

        this.revoked.clear();
        this.expiredIds.clear();
        this.reservedIds.clear();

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
