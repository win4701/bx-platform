
"use strict";

/*
====================================================
BXS NETWORK
DECENTRALIZED IDENTIFIER (DID)
Version: 4.2.0
====================================================

Features:
- DID document creation and resolution
- Document integrity verification
- Controlled document updates
- Controller indexing
- Service management
- Revocation and deletion
- Storage and cache integration
- Lifecycle and health monitoring

Compatibility:
- Preserves existing public method names
- Preserves did:bxs identifier construction
- Preserves existing storage key format
- Preserves SHA-256 JSON hash approach

Security note:
- Hash verification is not signature verification.
- No cryptographic ownership proof is assumed.
====================================================
*/

const crypto = require("crypto");

class DIDManagerError extends Error {
    constructor(
        message,
        code = "DID_ERROR",
        details = null
    ) {
        super(message);

        this.name = "DIDManagerError";
        this.code = code;
        this.details = details;
    }
}

class DIDManager {

    constructor(options = {}) {
        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "DID options must be an object"
            );
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;

        this.config = {
            ...(options.config || {})
        };

        this.prefix =
            this.config.PREFIX || "did:bxs";

        this.network =
            this.config.NETWORK || "mainnet";

        this.documents = new Map();
        this.controllers = new Map();
        this.services = new Map();

        this.metrics = {
            created: 0,
            updated: 0,
            revoked: 0,
            resolved: 0,
            verified: 0,
            errors: 0,
            deleted: 0
        };

        this.destroyed = false;
    }

    /*
    ==========================================
    INTERNAL VALIDATION
    ==========================================
    */

    _assertActive() {
        if (this.destroyed) {
            throw new DIDManagerError(
                "DID manager has been destroyed",
                "DID_MANAGER_DESTROYED"
            );
        }
    }

    _isPlainObject(value) {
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

    _validateString(value, field) {
        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            throw new DIDManagerError(
                `${field} must be a non-empty string`,
                "INVALID_DID_INPUT",
                { field }
            );
        }

        return value.trim();
    }

    _validateAddress(address) {
        return this._validateString(
            address,
            "address"
        );
    }

    _validateDocumentId(id) {
        return this._validateString(
            id,
            "DID"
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
            throw new DIDManagerError(
                "Circular references are not supported",
                "CIRCULAR_DATA"
            );
        }

        if (Array.isArray(value)) {
            seen.set(value, true);

            const result = value.map(item =>
                this._clone(item, seen)
            );

            seen.delete(value);

            return result;
        }

        if (!this._isPlainObject(value)) {
            throw new DIDManagerError(
                "Only plain objects are supported",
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

    _validateServices(services) {
        if (!Array.isArray(services)) {
            throw new DIDManagerError(
                "Services must be an array",
                "INVALID_SERVICES"
            );
        }

        return services.map((service, index) => {
            if (!this._isPlainObject(service)) {
                throw new DIDManagerError(
                    `Invalid service at index ${index}`,
                    "INVALID_SERVICE"
                );
            }

            if (
                service.id !== undefined &&
                typeof service.id !== "string"
            ) {
                throw new DIDManagerError(
                    "Service id must be a string",
                    "INVALID_SERVICE_ID"
                );
            }

            return this._clone(service);
        });
    }

    _validateMetadata(metadata) {
        if (!this._isPlainObject(metadata)) {
            throw new DIDManagerError(
                "Metadata must be a plain object",
                "INVALID_METADATA"
            );
        }

        return this._clone(metadata);
    }

    _getDocument(id) {
        this._assertActive();

        return this.documents.get(id) || null;
    }

    _addController(address, id) {
        if (!this.controllers.has(address)) {
            this.controllers.set(address, new Set());
        }

        this.controllers.get(address).add(id);
    }

    _removeController(address, id) {
        const ids = this.controllers.get(address);

        if (!ids) {
            return;
        }

        ids.delete(id);

        if (ids.size === 0) {
            this.controllers.delete(address);
        }
    }

    _rebuildControllerIndex() {
        this.controllers.clear();

        for (const document of this.documents.values()) {
            this._addController(
                document.address,
                document.id
            );

            if (document.controller !== document.address) {
                this._addController(
                    document.controller,
                    document.id
                );
            }
        }
    }

    _snapshot(document) {
        return this._clone(document);
    }

    _validateVerificationMethods(document) {
        if (
            !Array.isArray(document.verificationMethod) ||
            document.verificationMethod.length === 0
        ) {
            return false;
        }

        const methodIds = new Set();

        for (const method of document.verificationMethod) {
            if (!this._isPlainObject(method)) {
                return false;
            }

            if (
                typeof method.id !== "string" ||
                typeof method.controller !== "string" ||
                typeof method.type !== "string"
            ) {
                return false;
            }

            if (methodIds.has(method.id)) {
                return false;
            }

            methodIds.add(method.id);
        }

        return true;
    }

    /*
    ==========================================
    CREATE DID
    ==========================================
    */

    async create({
        address,
        publicKey,
        controller,
        services = [],
        metadata = {}
    } = {}) {
        this._assertActive();

        try {
            address = this._validateAddress(address);

            if (
                publicKey === undefined ||
                publicKey === null ||
                publicKey === ""
            ) {
                throw new DIDManagerError(
                    "Public key is required",
                    "PUBLIC_KEY_REQUIRED"
                );
            }

            const resolvedController =
                controller
                    ? this._validateAddress(controller)
                    : address;

            const id =
                `${this.prefix}:${address}`;

            if (this.documents.has(id)) {
                throw new DIDManagerError(
                    "DID already exists",
                    "DID_ALREADY_EXISTS",
                    { id }
                );
            }

            const document = {
                id,

                network: this.network,

                address,

                controller: resolvedController,

                createdAt: Date.now(),

                updatedAt: Date.now(),

                status: "ACTIVE",

                verificationMethod: [
                    {
                        id: `${id}#key-1`,

                        type: "Ed25519VerificationKey2020",

                        controller: resolvedController,

                        publicKey: this._clone(publicKey)
                    }
                ],

                authentication: [
                    `${id}#key-1`
                ],

                assertionMethod: [
                    `${id}#key-1`
                ],

                capabilityInvocation: [
                    `${id}#key-1`
                ],

                capabilityDelegation: [
                    `${id}#key-1`
                ],

                service: this._validateServices(services),

                metadata: this._validateMetadata(metadata)
            };

            document.hash = this.hash(document);

            // Persist before publishing in memory.
            await this.persist(document);

            this._assertActive();

            if (this.documents.has(id)) {
                throw new DIDManagerError(
                    "DID was created concurrently",
                    "DID_ALREADY_EXISTS",
                    { id }
                );
            }

            this.documents.set(
                id,
                document
            );

            this._addController(address, id);
            this._addController(resolvedController, id);

            this.metrics.created += 1;

            return this._snapshot(document);

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(id) {
        this._assertActive();

        id = this._validateDocumentId(id);

        const document = this._getDocument(id);

        if (!document) {
            return null;
        }

        this.metrics.resolved += 1;

        return this._snapshot(document);
    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, updates = {}) {
        this._assertActive();

        try {
            id = this._validateDocumentId(id);

            if (!this._isPlainObject(updates)) {
                throw new DIDManagerError(
                    "Updates must be a plain object",
                    "INVALID_UPDATES"
                );
            }

            const current = this.documents.get(id);

            if (!current) {
                return false;
            }

            if (current.status !== "ACTIVE") {
                throw new DIDManagerError(
                    "Cannot update an inactive DID",
                    "DID_NOT_ACTIVE"
                );
            }

            const protectedFields = [
                "id",
                "address",
                "network",
                "createdAt",
                "hash",
                "status"
            ];

            for (const field of protectedFields) {
                if (
                    Object.prototype.hasOwnProperty.call(
                        updates,
                        field
                    )
                ) {
                    throw new DIDManagerError(
                        `Cannot directly update protected field: ${field}`,
                        "PROTECTED_DID_FIELD",
                        { field }
                    );
                }
            }

            const next = this._snapshot(current);

            const safeUpdates = this._clone(updates);

            if (
                Object.prototype.hasOwnProperty.call(
                    safeUpdates,
                    "controller"
                )
            ) {
                safeUpdates.controller =
                    this._validateAddress(
                        safeUpdates.controller
                    );
            }

            if (
                Object.prototype.hasOwnProperty.call(
                    safeUpdates,
                    "service"
                )
            ) {
                safeUpdates.service =
                    this._validateServices(
                        safeUpdates.service
                    );
            }

            if (
                Object.prototype.hasOwnProperty.call(
                    safeUpdates,
                    "metadata"
                )
            ) {
                safeUpdates.metadata =
                    this._validateMetadata(
                        safeUpdates.metadata
                    );
            }

            Object.assign(next, safeUpdates);

            next.updatedAt = Date.now();

            next.hash = this.hash(next);

            await this.persist(next);

            this._assertActive();

            if (this.documents.get(id) !== current) {
                throw new DIDManagerError(
                    "DID changed during update",
                    "CONCURRENT_DID_UPDATE"
                );
            }

            this.documents.set(id, next);

            this._rebuildControllerIndex();

            this.metrics.updated += 1;

            return true;

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    /*
    ==========================================
    REVOKE
    ==========================================
    */

    async revoke(id) {
        this._assertActive();

        try {
            id = this._validateDocumentId(id);

            const current = this.documents.get(id);

            if (!current) {
                return false;
            }

            if (current.status === "REVOKED") {
                return false;
            }

            const next = this._snapshot(current);

            next.status = "REVOKED";
            next.updatedAt = Date.now();
            next.hash = this.hash(next);

            await this.persist(next);

            this._assertActive();

            if (this.documents.get(id) !== current) {
                throw new DIDManagerError(
                    "DID changed during revocation",
                    "CONCURRENT_DID_UPDATE"
                );
            }

            this.documents.set(id, next);

            this.metrics.revoked += 1;

            return true;

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {
        this._assertActive();

        id = this._validateDocumentId(id);

        const document = this.documents.get(id);

        if (!document) {
            return false;
        }

        if (document.status !== "ACTIVE") {
            return false;
        }

        if (
            document.id !== id ||
            typeof document.address !== "string" ||
            typeof document.controller !== "string"
        ) {
            return false;
        }

        if (!this._validateVerificationMethods(document)) {
            return false;
        }

        if (!Array.isArray(document.service)) {
            return false;
        }

        if (!this._isPlainObject(document.metadata)) {
            return false;
        }

        const calculatedHash = this.hash(document);

        const valid =
            typeof document.hash === "string" &&
            calculatedHash === document.hash;

        if (valid) {
            this.metrics.verified += 1;
        }

        return valid;
    }

    /*
    ==========================================
    SERVICE MANAGEMENT
    ==========================================
    */

    async addService(id, service) {
        this._assertActive();

        try {
            id = this._validateDocumentId(id);

            const current = this.documents.get(id);

            if (!current) {
                return false;
            }

            if (current.status !== "ACTIVE") {
                return false;
            }

            const validated =
                this._validateServices([service])[0];

            const next = this._snapshot(current);

            if (
                validated.id &&
                next.service.some(
                    item => item.id === validated.id
                )
            ) {
                throw new DIDManagerError(
                    "Service already exists",
                    "SERVICE_ALREADY_EXISTS"
                );
            }

            next.service.push(validated);

            next.updatedAt = Date.now();
            next.hash = this.hash(next);

            await this.persist(next);

            this._assertActive();

            if (this.documents.get(id) !== current) {
                throw new DIDManagerError(
                    "DID changed during service update",
                    "CONCURRENT_DID_UPDATE"
                );
            }

            this.documents.set(id, next);

            this.metrics.updated += 1;

            return true;

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    async removeService(id, serviceId) {
        this._assertActive();

        try {
            id = this._validateDocumentId(id);

            serviceId = this._validateString(
                serviceId,
                "serviceId"
            );

            const current = this.documents.get(id);

            if (!current) {
                return false;
            }

            if (current.status !== "ACTIVE") {
                return false;
            }

            const next = this._snapshot(current);

            const originalLength = next.service.length;

            next.service = next.service.filter(
                service => service.id !== serviceId
            );

            if (next.service.length === originalLength) {
                return false;
            }

            next.updatedAt = Date.now();
            next.hash = this.hash(next);

            await this.persist(next);

            this._assertActive();

            if (this.documents.get(id) !== current) {
                throw new DIDManagerError(
                    "DID changed during service update",
                    "CONCURRENT_DID_UPDATE"
                );
            }

            this.documents.set(id, next);

            this.metrics.updated += 1;

            return true;

        } catch (error) {
            this.metrics.errors += 1;
            throw error;
        }
    }

    /*
    ==========================================
    CONTROLLER LOOKUP
    ==========================================
    */

    controller(address) {
        this._assertActive();

        address = this._validateAddress(address);

        const ids = this.controllers.get(address);

        if (!ids || ids.size === 0) {
            return null;
        }

        const documents = Array.from(ids)
            .map(id => this.documents.get(id))
            .filter(Boolean)
            .map(document => this._snapshot(document));

        if (documents.length === 0) {
            return null;
        }

        // Preserve the original single-document return shape.
        return documents[0];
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

        return Array.from(
            this.documents.values()
        )
            .filter(document =>
                document.id.toLowerCase().includes(query) ||
                document.address.toLowerCase().includes(query) ||
                document.controller.toLowerCase().includes(query)
            )
            .map(document => this._snapshot(document));
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        this._assertActive();

        return Array.from(
            this.documents.values()
        ).map(document =>
            this._snapshot(document)
        );
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {
        this._assertActive();

        id = this._validateDocumentId(id);

        const document = this.documents.get(id);

        if (!document) {
            return false;
        }

        // Delete persisted record first.
        if (this.storage) {
            if (typeof this.storage.remove !== "function") {
                throw new DIDManagerError(
                    "Storage adapter must implement remove()",
                    "INVALID_STORAGE_ADAPTER"
                );
            }

            await this.storage.remove(`did:${id}`);

            this._assertActive();
        }

        if (this.documents.get(id) !== document) {
            throw new DIDManagerError(
                "DID changed during deletion",
                "CONCURRENT_DID_UPDATE"
            );
        }

        this.documents.delete(id);

        this._removeController(
            document.address,
            id
        );

        this._removeController(
            document.controller,
            id
        );

        this.services.delete(id);

        this.metrics.deleted += 1;

        return true;
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(document) {
        this._assertActive();

        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== "function") {
            throw new DIDManagerError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `did:${document.id}`,
            this._snapshot(document)
        );

        this._assertActive();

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
            throw new DIDManagerError(
                "Cache adapter must implement set()",
                "INVALID_CACHE_ADAPTER"
            );
        }

        await this.cache.set(
            "identity.did",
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

    hash(document) {
        if (!this._isPlainObject(document)) {
            throw new DIDManagerError(
                "Hash input must be a plain object",
                "INVALID_HASH_INPUT"
            );
        }

        const copy = this._clone(document);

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

        return {
            documents: this.documents.size,

            controllers: this.controllers.size,

            created: this.metrics.created,

            updated: this.metrics.updated,

            revoked: this.metrics.revoked,

            resolved: this.metrics.resolved,

            verified: this.metrics.verified,

            deleted: this.metrics.deleted,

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
            module: "did",

            version: "4.2.0",

            online: !this.destroyed,

            healthy: !this.destroyed,

            documents: this.documents.size,

            controllers: this.controllers.size,

            network: this.network,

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

        this.documents.clear();
        this.controllers.clear();
        this.services.clear();

        this.storage = null;
        this.cache = null;

        this.destroyed = true;

        return true;
    }

}

DIDManager.DIDManagerError = DIDManagerError;
DIDManager.VERSION = "4.2.0";

module.exports = DIDManager;
