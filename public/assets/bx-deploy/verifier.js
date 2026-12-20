
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY VERIFIER
Version: 4.2.0
====================================================

Features:
- Fail-closed provider verification
- Strict verification input validation
- Provider result validation
- SHA-256 checksums
- RSA / ECDSA / Ed25519 signatures
- Public-key signature verification
- Persistent verification history
- Recovery of interrupted verification
- Registry synchronization tracking
- Serialized state mutations
- Safe shutdown

IMPORTANT:
- SHA-256 checksum is not a digital signature.
- Provider.verify() must perform real verification.
- This manager does not independently prove blockchain finality.
- Public keys must be trusted and managed securely.
====================================================
*/

const crypto = require("crypto");

const VERSION = "4.2.1";

const STORAGE_KEY = "deploy.verifications";
const CACHE_KEY = "deploy.verifications";

const STATUSES = Object.freeze({
    VERIFYING: "VERIFYING",
    VERIFIED: "VERIFIED",
    FAILED: "FAILED"
});

const DEFAULTS = Object.freeze({
    maxRecords: 10000,
    maxResultBytes: 64 * 1024,
    maxErrorLength: 1000,
    maxIdentifierLength: 256
});

class VerifierError extends Error {
    constructor(message, code = "VERIFIER_ERROR", options = {}) {
        super(message);

        this.name = "VerifierError";
        this.code = code;

        if (options.cause !== undefined) {
            this.cause = options.cause;
        }

        if (options.details !== undefined) {
            this.details = options.details;
        }
    }
}

class Verifier {
    constructor(options = {}) {
        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError("Verifier options must be an object");
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.registry = options.registry || null;

        this.config = options.config || {};

        this.limits = {
            ...DEFAULTS,
            ...(this.config.limits || {})
        };

        this._validateLimits();

        this.verifications = new Map();

        this.metrics = {
            created: 0,
            verified: 0,
            failed: 0,
            signatures: 0,
            checksums: 0
        };

        this.mutationQueue = Promise.resolve();
        this.activeVerifications = new Set();

        this.initialized = false;
        this.destroyed = false;
        this.destroyPromise = null;
    }

    /* ==========================================
       CONFIGURATION
    ========================================== */

    _validateLimits() {
        for (const [name, value] of Object.entries(this.limits)) {
            if (
                !Number.isSafeInteger(value) ||
                value < 1
            ) {
                throw new RangeError(
                    `Invalid verifier limit: ${name}`
                );
            }
        }
    }

    /* ==========================================
       LIFECYCLE
    ========================================== */

    _assertActive() {
        if (this.destroyed) {
            throw new VerifierError(
                "Verifier has been destroyed",
                "VERIFIER_DESTROYED"
            );
        }
    }

    async _withMutation(operation) {
        this._assertActive();

        const run = this.mutationQueue.then(() => {
            this._assertActive();
            return operation();
        });

        this.mutationQueue = run.catch(() => {});

        return run;
    }

    async _waitForActiveVerifications() {
        while (this.activeVerifications.size > 0) {
            await Promise.allSettled(
                Array.from(this.activeVerifications)
            );
        }
    }

    _clone(value) {
        try {
            return structuredClone(value);
        } catch (error) {
            throw new VerifierError(
                "Value cannot be safely cloned",
                "CLONE_FAILED",
                { cause: error }
            );
        }
    }

    _cloneMap(map) {
        const result = new Map();

        for (const [id, value] of map.entries()) {
            result.set(id, this._clone(value));
        }

        return result;
    }

    async _commit(operation) {
        const previousRecords = this._cloneMap(
            this.verifications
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
            this.verifications = previousRecords;
            this.metrics = previousMetrics;

            /*
             * Best-effort compensation for a storage write
             * that succeeded before a cache failure.
             */
            try {
                if (
                    this.storage &&
                    typeof this.storage.set === "function"
                ) {
                    await this.storage.set(
                        STORAGE_KEY,
                        Array.from(previousRecords.values())
                    );
                }
            } catch (_) {
                // Original error remains authoritative.
            }

            try {
                if (
                    this.cache &&
                    typeof this.cache.set === "function"
                ) {
                    await this.cache.set(
                        CACHE_KEY,
                        Array.from(previousRecords.values())
                    );
                }
            } catch (_) {
                // Cache recovery can be performed on next initialize.
            }

            throw error;
        }
    }

    /* ==========================================
       VALIDATION
    ========================================== */

    _validateIdentifier(value, name) {
        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.trim().length > this.limits.maxIdentifierLength
        ) {
            throw new VerifierError(
                `${name} is required and must be a valid string`,
                "INVALID_IDENTIFIER"
            );
        }

        return value.trim();
    }

    _validateDeployment(data = {}) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new VerifierError(
                "Invalid verification request",
                "INVALID_REQUEST"
            );
        }

        const deploymentId = this._validateIdentifier(
            data.deploymentId,
            "deploymentId"
        );

        const provider = this._validateIdentifier(
            data.provider,
            "provider"
        );

        const target = this._validateIdentifier(
            data.target,
            "target"
        );

        return {
            ...data,
            deploymentId,
            provider,
            target
        };
    }

    _validateProviderResult(result) {
        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result) ||
            typeof result.success !== "boolean"
        ) {
            throw new VerifierError(
                "Provider must return an explicit boolean success field",
                "INVALID_PROVIDER_RESULT"
            );
        }

        let serialized;

        try {
            serialized = JSON.stringify(result);
        } catch (error) {
            throw new VerifierError(
                "Provider result is not serializable",
                "INVALID_PROVIDER_RESULT",
                { cause: error }
            );
        }

        if (typeof serialized !== "string") {
            throw new VerifierError(
                "Provider result is not serializable",
                "INVALID_PROVIDER_RESULT"
            );
        }

        if (
            Buffer.byteLength(serialized, "utf8") >
            this.limits.maxResultBytes
        ) {
            throw new VerifierError(
                "Provider result exceeds size limit",
                "RESULT_TOO_LARGE"
            );
        }

        return this._clone(JSON.parse(serialized));
    }

    _safeError(error) {
        const message = String(
            error?.message || "Verification failed"
        );

        return message.slice(0, this.limits.maxErrorLength);
    }

    /* ==========================================
       CANONICAL SERIALIZATION
    ========================================== */

    _canonicalize(value) {
        if (
            value === null ||
            typeof value === "string" ||
            typeof value === "boolean"
        ) {
            return JSON.stringify(value);
        }

        if (typeof value === "number") {
            if (!Number.isFinite(value)) {
                throw new VerifierError(
                    "Non-finite numbers are not supported",
                    "INVALID_CANONICAL_VALUE"
                );
            }

            return JSON.stringify(value);
        }

        if (Array.isArray(value)) {
            return "[" + value.map(item =>
                this._canonicalize(item)
            ).join(",") + "]";
        }

        if (typeof value === "object") {
            const prototype = Object.getPrototypeOf(value);

            if (
                prototype !== Object.prototype &&
                prototype !== null
            ) {
                throw new VerifierError(
                    "Only plain objects can be canonicalized",
                    "INVALID_CANONICAL_OBJECT"
                );
            }

            const keys = Object.keys(value).sort();

            return "{" + keys.map(key => {
                if (value[key] === undefined) {
                    throw new VerifierError(
                        "Undefined object values are not supported",
                        "INVALID_CANONICAL_VALUE"
                    );
                }

                return JSON.stringify(key) + ":" +
                    this._canonicalize(value[key]);
            }).join(",") + "}";
        }

        throw new VerifierError(
            "Unsupported value for canonical serialization",
            "INVALID_CANONICAL_VALUE"
        );
    }

    _toBuffer(data) {
        if (Buffer.isBuffer(data)) {
            return Buffer.from(data);
        }

        if (typeof data === "string") {
            return Buffer.from(data, "utf8");
        }

        return Buffer.from(
            this._canonicalize(data),
            "utf8"
        );
    }

    /* ==========================================
       VERIFY DEPLOYMENT
    ========================================== */

    async verify(data = {}) {
        this._assertActive();

        const request = this._validateDeployment(data);
        const id = crypto.randomUUID();

        const verification = {
            id,
            deploymentId: request.deploymentId,
            provider: request.provider,
            target: request.target,
            status: STATUSES.VERIFYING,
            createdAt: Date.now(),
            finishedAt: null,
            result: null,
            error: null,
            registrySynced: false,
            registrySyncError: null
        };

        const task = this._verifyInternal(
            request,
            verification
        );

        this.activeVerifications.add(task);

        try {
            return await task;
        } finally {
            this.activeVerifications.delete(task);
        }
    }

    async _verifyInternal(request, verification) {
        await this._withMutation(async () => {
            await this._commit(async () => {
                if (
                    this.verifications.size >=
                    this.limits.maxRecords
                ) {
                    throw new VerifierError(
                        "Maximum verification history reached",
                        "HISTORY_LIMIT_REACHED"
                    );
                }

                this.verifications.set(
                    verification.id,
                    verification
                );

                this.metrics.created++;
            });
        });

        let providerResult = null;

        try {
            const provider = this.providers?.get?.(
                request.provider
            );

            if (!provider) {
                throw new VerifierError(
                    `Provider '${request.provider}' not found`,
                    "PROVIDER_NOT_FOUND"
                );
            }

            if (typeof provider.verify !== "function") {
                throw new VerifierError(
                    "Provider does not implement verify()",
                    "PROVIDER_VERIFY_UNAVAILABLE"
                );
            }

            providerResult = await provider.verify({
                ...request,
                verificationId: verification.id
            });

            providerResult = this._validateProviderResult(
                providerResult
            );

            if (providerResult.success !== true) {
                throw new VerifierError(
                    providerResult.error ||
                        "Provider verification failed",
                    "PROVIDER_VERIFICATION_FAILED"
                );
            }

            verification.status = STATUSES.VERIFIED;
            verification.result = providerResult;
            verification.finishedAt = Date.now();

            this.metrics.verified++;
        } catch (error) {
            verification.status = STATUSES.FAILED;
            verification.error = this._safeError(error);
            verification.finishedAt = Date.now();

            this.metrics.failed++;
        }

        /*
         * Persist provider verification result before
         * attempting registry synchronization.
         */

        await this._withMutation(async () => {
            await this._commit(async () => {
                this.verifications.set(
                    verification.id,
                    verification
                );
            });
        });

        /*
         * Registry synchronization is separate from
         * provider verification. A sync failure does not
         * change VERIFIED into FAILED.
         */

        if (
            verification.status === STATUSES.VERIFIED &&
            this.registry
        ) {
            try {
                if (typeof this.registry.update !== "function") {
                    throw new VerifierError(
                        "Registry does not implement update()",
                        "REGISTRY_UPDATE_UNAVAILABLE"
                    );
                }

                const result = await this.registry.update(
                    verification.deploymentId,
                    {
                        verified: true,
                        verifiedAt: verification.finishedAt,
                        verificationId: verification.id
                    }
                );

                if (result === null || result === false) {
                    throw new VerifierError(
                        "Registry record was not updated",
                        "REGISTRY_SYNC_FAILED"
                    );
                }

                verification.registrySynced = true;
            } catch (error) {
                verification.registrySyncError =
                    this._safeError(error);
            }

            await this._withMutation(async () => {
                await this._commit(async () => {
                    this.verifications.set(
                        verification.id,
                        verification
                    );
                });
            });
        }

        return this.get(verification.id);
    }

    /* ==========================================
       CHECKSUM
    ========================================== */

    checksum(data) {
        this._assertActive();

        const digest = crypto
            .createHash("sha256")
            .update(this._toBuffer(data))
            .digest("hex");

        this.metrics.checksums++;

        return digest;
    }

    /* ==========================================
       SIGNATURE ALGORITHM
    ========================================== */

    _getKeyType(key) {
        const keyObject = crypto.createPrivateKey(key);
        return keyObject.asymmetricKeyType;
    }

    _getPublicKeyType(key) {
        const keyObject = crypto.createPublicKey(key);
        return keyObject.asymmetricKeyType;
    }

    _getSignatureAlgorithm(keyType, requestedAlgorithm) {
        if (keyType === "ed25519" || keyType === "ed448") {
            if (
                requestedAlgorithm &&
                requestedAlgorithm !== "null"
            ) {
                throw new VerifierError(
                    "EdDSA keys require the null digest algorithm",
                    "INVALID_SIGNATURE_ALGORITHM"
                );
            }

            return null;
        }

        const algorithm = requestedAlgorithm || "sha256";

        if (!["sha256", "sha384", "sha512"].includes(algorithm)) {
            throw new VerifierError(
                "Unsupported signature digest algorithm",
                "INVALID_SIGNATURE_ALGORITHM"
            );
        }

        return algorithm;
    }

    /* ==========================================
       DIGITAL SIGNATURE
    ========================================== */

    signature(data, privateKey, options = {}) {
        this._assertActive();

        if (!privateKey) {
            throw new VerifierError(
                "Private key is required",
                "PRIVATE_KEY_REQUIRED"
            );
        }

        try {
            const keyType = this._getKeyType(privateKey);

            const algorithm = this._getSignatureAlgorithm(
                keyType,
                options.algorithm
            );

            const signature = crypto.sign(
                algorithm,
                this._toBuffer(data),
                privateKey
            );

            this.metrics.signatures++;

            return signature.toString("base64");
        } catch (error) {
            if (error instanceof VerifierError) {
                throw error;
            }

            throw new VerifierError(
                "Digital signature generation failed",
                "SIGNATURE_GENERATION_FAILED",
                { cause: error }
            );
        }
    }

    /* ==========================================
       VERIFY DIGITAL SIGNATURE
    ========================================== */

    verifySignature(data, signature, publicKey, options = {}) {
        this._assertActive();

        if (
            typeof signature !== "string" ||
            !signature
        ) {
            throw new VerifierError(
                "Signature is required",
                "SIGNATURE_REQUIRED"
            );
        }

        if (!publicKey) {
            throw new VerifierError(
                "Trusted public key is required",
                "PUBLIC_KEY_REQUIRED"
            );
        }

        let signatureBuffer;

        try {
            signatureBuffer = Buffer.from(
                signature,
                "base64"
            );

            if (
                signatureBuffer.length === 0 ||
                signatureBuffer.toString("base64") !== signature
            ) {
                return false;
            }

            const keyType = this._getPublicKeyType(publicKey);

            const algorithm = this._getSignatureAlgorithm(
                keyType,
                options.algorithm
            );

            return crypto.verify(
                algorithm,
                this._toBuffer(data),
                publicKey,
                signatureBuffer
            );
        } catch (error) {
            if (error instanceof VerifierError) {
                throw error;
            }

            return false;
        }
    }

    /* ==========================================
       GET
    ========================================== */

    get(id) {
        this._assertActive();

        const record = this.verifications.get(id);

        return record ? this._clone(record) : null;
    }

    /* ==========================================
       EXISTS
    ========================================== */

    exists(id) {
        this._assertActive();

        return this.verifications.has(id);
    }

    /* ==========================================
       LIST
    ========================================== */

    list(options = {}) {
        this._assertActive();

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new VerifierError(
                "Invalid list options",
                "INVALID_LIST_OPTIONS"
            );
        }

        let records = Array.from(
            this.verifications.values()
        );

        if (options.status) {
            if (!Object.values(STATUSES).includes(options.status)) {
                throw new VerifierError(
                    "Invalid verification status",
                    "INVALID_STATUS"
                );
            }

            records = records.filter(
                item => item.status === options.status
            );
        }

        if (options.provider) {
            records = records.filter(
                item => item.provider === options.provider
            );
        }

        if (options.deploymentId) {
            records = records.filter(
                item => item.deploymentId === options.deploymentId
            );
        }

        records.sort(
            (a, b) => b.createdAt - a.createdAt
        );

        if (options.limit !== undefined) {
            const limit = Number(options.limit);

            if (
                !Number.isSafeInteger(limit) ||
                limit < 0
            ) {
                throw new VerifierError(
                    "Invalid list limit",
                    "INVALID_LIST_LIMIT"
                );
            }

            records = records.slice(0, limit);
        }

        return records.map(item => this._clone(item));
    }

    /* ==========================================
       VERIFIED
    ========================================== */

    verified() {
        return this.list({
            status: STATUSES.VERIFIED
        });
    }

    /* ==========================================
       FAILED
    ========================================== */

    failed() {
        return this.list({
            status: STATUSES.FAILED
        });
    }

    /* ==========================================
       SEARCH
    ========================================== */

    search(keyword = "") {
        this._assertActive();

        keyword = String(keyword).toLowerCase();

        return this.list().filter(item =>
            item.provider.toLowerCase().includes(keyword) ||
            item.target.toLowerCase().includes(keyword) ||
            item.deploymentId.toLowerCase().includes(keyword)
        );
    }

    /* ==========================================
       PERSISTENCE
    ========================================== */

    async persist() {
        this._assertActive();

        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== "function") {
            throw new VerifierError(
                "Storage.set() is required",
                "STORAGE_UNAVAILABLE"
            );
        }

        const snapshot = this.list();

        await this.storage.set(
            STORAGE_KEY,
            snapshot
        );

        return true;
    }

    /* ==========================================
       CACHE
    ========================================== */

    async warmCache() {
        this._assertActive();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new VerifierError(
                "Cache.set() is required",
                "CACHE_UNAVAILABLE"
            );
        }

        await this.cache.set(
            CACHE_KEY,
            this.list()
        );

        return true;
    }

    /* ==========================================
       STORED RECORD VALIDATION
    ========================================== */

    _validateStoredRecord(item) {
        if (
            !item ||
            typeof item !== "object" ||
            typeof item.id !== "string" ||
            typeof item.deploymentId !== "string" ||
            typeof item.provider !== "string" ||
            typeof item.target !== "string" ||
            !Object.values(STATUSES).includes(item.status) ||
            typeof item.createdAt !== "number" ||
            !Number.isFinite(item.createdAt)
        ) {
            throw new VerifierError(
                "Invalid persisted verification record",
                "INVALID_STORED_RECORD"
            );
        }

        if (
            item.status !== STATUSES.VERIFYING &&
            (
                typeof item.finishedAt !== "number" ||
                !Number.isFinite(item.finishedAt)
            )
        ) {
            throw new VerifierError(
                "Invalid verification completion timestamp",
                "INVALID_STORED_RECORD"
            );
        }
    }

    /* ==========================================
       RECOVERY
    ========================================== */

    async initialize(options = {}) {
        return this._withMutation(async () => {
            if (this.initialized && !options.force) {
                return this.health();
            }

            if (
                !this.storage ||
                typeof this.storage.get !== "function"
            ) {
                throw new VerifierError(
                    "Storage.get() is required for recovery",
                    "STORAGE_UNAVAILABLE"
                );
            }

            const stored = await this.storage.get(
                STORAGE_KEY
            );

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new VerifierError(
                    "Invalid verification history",
                    "INVALID_STORAGE_DATA"
                );
            }

            const recovered = new Map();
            let interrupted = 0;

            for (const original of stored || []) {
                this._validateStoredRecord(original);

                if (recovered.has(original.id)) {
                    throw new VerifierError(
                        "Duplicate verification ID",
                        "DUPLICATE_VERIFICATION_ID"
                    );
                }

                const item = this._clone(original);

                /*
                 * A VERIFYING record from a previous process
                 * cannot be assumed to have succeeded.
                 */
                if (item.status === STATUSES.VERIFYING) {
                    item.status = STATUSES.FAILED;
                    item.finishedAt = Date.now();
                    item.error =
                        "Interrupted by process shutdown; reconciliation required";

                    interrupted++;
                }

                recovered.set(item.id, item);
            }

            this.verifications = recovered;

            this._recalculateMetrics();

            this.initialized = true;

            if (interrupted > 0) {
                await this.persist();
            }

            await this.warmCache();

            return this.health();
        });
    }

    _recalculateMetrics() {
        const records = Array.from(
            this.verifications.values()
        );

        this.metrics.created = records.length;

        this.metrics.verified = records.filter(
            item => item.status === STATUSES.VERIFIED
        ).length;

        this.metrics.failed = records.filter(
            item => item.status === STATUSES.FAILED
        ).length;
    }

    /* ==========================================
       STATISTICS
    ========================================== */

    statistics() {
        this._assertActive();

        return {
            total: this.verifications.size,
            created: this.metrics.created,
            verified: this.metrics.verified,
            failed: this.metrics.failed,
            signatures: this.metrics.signatures,
            checksums: this.metrics.checksums,
            active: this.activeVerifications.size
        };
    }

    /* ==========================================
       HEALTH
    ========================================== */

    health() {
        this._assertActive();

        return {
            online: true,
            service: "deploy-verifier",
            version: VERSION,
            initialized: this.initialized,
            verificationRecords: this.verifications.size,
            activeVerifications: this.activeVerifications.size,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    /* ==========================================
       DESTROY
    ========================================== */

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        if (this.destroyPromise) {
            return this.destroyPromise;
        }

        this.destroyPromise = (async () => {
            /*
             * Wait for provider verification calls and
             * persistence operations to finish.
             */
            await this._waitForActiveVerifications();
            await this.mutationQueue;

            this.verifications.clear();

            this.destroyed = true;

            return true;
        })();

        return this.destroyPromise;
    }
}

/* ==========================================
   EXPORTS
========================================== */

module.exports = Verifier;
module.exports.Verifier = Verifier;
module.exports.VerifierError = VerifierError;
module.exports.STATUSES = STATUSES;
module.exports.VERSION = VERSION;
