"use strict";

/*
====================================================
BXS NETWORK
DEPLOY VERIFIER
Version: 4.2.0
====================================================

Features:
- Fail-closed provider verification.
- Explicit verification result validation.
- SHA-256 checksums.
- Real asymmetric digital signatures.
- Public-key signature verification.
- Persistent verification history.
- Recovery and input validation.
- Registry synchronization tracking.
- Serialized state mutations.

IMPORTANT:
- SHA-256 checksum is not a digital signature.
- Digital signatures require trusted public/private keys.
- Provider.verify() must perform real deployment verification.
- This manager does not independently prove blockchain finality.
*/

const crypto = require("crypto");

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
    maxErrorLength: 1000
});

class Verifier {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.registry = options.registry || null;
        this.config = options.config || {};

        this.limits = {
            ...DEFAULTS,
            ...(this.config.limits || {})
        };

        this.verifications = new Map();

        this.metrics = {
            created: 0,
            verified: 0,
            failed: 0,
            signatures: 0,
            checksums: 0
        };

        this.mutationQueue = Promise.resolve();
        this.initialized = false;
        this.destroyed = false;
    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    _assertActive() {

        if (this.destroyed) {
            throw new Error("Verifier has been destroyed");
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

    _clone(value) {

        return JSON.parse(JSON.stringify(value));
    }

    _cloneMap(map) {

        return new Map(
            Array.from(map.entries()).map(([id, value]) => [
                id,
                this._clone(value)
            ])
        );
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

            throw error;
        }
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateDeployment(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new Error("Invalid verification request");
        }

        if (
            typeof data.deploymentId !== "string" ||
            !data.deploymentId.trim()
        ) {
            throw new Error("deploymentId is required");
        }

        if (
            typeof data.provider !== "string" ||
            !data.provider.trim()
        ) {
            throw new Error("provider is required");
        }

        if (
            typeof data.target !== "string" ||
            !data.target.trim()
        ) {
            throw new Error("target is required");
        }

        return {
            ...data,
            deploymentId: data.deploymentId.trim(),
            provider: data.provider.trim(),
            target: data.target.trim()
        };
    }

    _validateProviderResult(result) {

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result) ||
            typeof result.success !== "boolean"
        ) {
            throw new Error(
                "Provider must return an explicit boolean success field"
            );
        }

        const serialized = JSON.stringify(result);

        if (
            Buffer.byteLength(serialized, "utf8") >
            this.limits.maxResultBytes
        ) {
            throw new Error("Provider result exceeds size limit");
        }

        return this._clone(result);
    }

    _safeError(error) {

        const message = String(
            error?.message || "Verification failed"
        );

        return message.slice(
            0,
            this.limits.maxErrorLength
        );
    }

    /*
    ==========================================
    CANONICAL SERIALIZATION
    ==========================================
    */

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
                throw new Error("Non-finite numbers are not supported");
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
                throw new Error(
                    "Only plain objects can be canonicalized"
                );
            }

            const keys = Object.keys(value).sort();

            return "{" + keys.map(key =>
                JSON.stringify(key) + ":" +
                this._canonicalize(value[key])
            ).join(",") + "}";
        }

        throw new Error(
            "Unsupported value for canonical serialization"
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

    /*
    ==========================================
    VERIFY DEPLOYMENT
    ==========================================
    */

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

        await this._withMutation(async () => {

            await this._commit(async () => {

                if (
                    this.verifications.size >=
                    this.limits.maxRecords
                ) {
                    throw new Error(
                        "Maximum verification history reached"
                    );
                }

                this.verifications.set(
                    id,
                    verification
                );

                this.metrics.created++;
            });
        });

        let providerResult;

        try {

            const provider = this.providers?.get?.(
                request.provider
            );

            if (!provider) {
                throw new Error(
                    `Provider '${request.provider}' not found`
                );
            }

            if (typeof provider.verify !== "function") {
                throw new Error(
                    "Provider does not implement verify()"
                );
            }

            providerResult = await provider.verify({
                ...request,
                verificationId: id
            });

            providerResult = this._validateProviderResult(
                providerResult
            );

            if (providerResult.success !== true) {
                throw new Error(
                    providerResult.error ||
                    "Provider verification failed"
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
         * Persist verification outcome before registry sync.
         * A registry error must not turn an actual provider
         * verification into a false success or false failure.
         */

        await this._withMutation(async () => {

            await this._commit(async () => {

                this.verifications.set(
                    id,
                    verification
                );
            });
        });

        /*
        ==========================================
        REGISTRY SYNC
        ==========================================
        */

        if (
            verification.status === STATUSES.VERIFIED &&
            this.registry
        ) {

            try {

                if (typeof this.registry.update !== "function") {
                    throw new Error(
                        "Registry does not implement update()"
                    );
                }

                const registryResult = await this.registry.update(
                    verification.deploymentId,
                    {
                        verified: true,
                        verifiedAt: verification.finishedAt,
                        verificationId: verification.id
                    }
                );

                if (registryResult === null || registryResult === false) {
                    throw new Error(
                        "Registry record was not updated"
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
                        id,
                        verification
                    );
                });
            });
        }

        return this.get(id);
    }

    /*
    ==========================================
    CHECKSUM
    ==========================================
    */

    checksum(data) {

        this._assertActive();

        const digest = crypto
            .createHash("sha256")
            .update(this._toBuffer(data))
            .digest("hex");

        this.metrics.checksums++;

        return digest;
    }

    /*
    ==========================================
    DIGITAL SIGNATURE
    ==========================================
    */

    signature(data, privateKey, options = {}) {

        this._assertActive();

        if (!privateKey) {
            throw new Error("Private key is required");
        }

        const algorithm = options.algorithm || "sha256";

        if (algorithm !== "sha256" && algorithm !== "sha384" &&
            algorithm !== "sha512") {
            throw new Error("Unsupported signature digest algorithm");
        }

        const signature = crypto.sign(
            algorithm,
            this._toBuffer(data),
            privateKey
        );

        this.metrics.signatures++;

        return signature.toString("base64");
    }

    /*
    ==========================================
    VERIFY DIGITAL SIGNATURE
    ==========================================
    */

    verifySignature(data, signature, publicKey, options = {}) {

        this._assertActive();

        if (
            typeof signature !== "string" ||
            !signature
        ) {
            throw new Error("Signature is required");
        }

        if (!publicKey) {
            throw new Error("Trusted public key is required");
        }

        const algorithm = options.algorithm || "sha256";

        if (!["sha256", "sha384", "sha512"].includes(algorithm)) {
            throw new Error("Unsupported signature digest algorithm");
        }

        let signatureBuffer;

        try {

            signatureBuffer = Buffer.from(
                signature,
                "base64"
            );

            if (
                signatureBuffer.toString("base64") !== signature
            ) {
                return false;
            }

        } catch {
            return false;
        }

        try {

            return crypto.verify(
                algorithm,
                this._toBuffer(data),
                publicKey,
                signatureBuffer
            );

        } catch {
            return false;
        }
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        this._assertActive();

        const record = this.verifications.get(id);

        return record
            ? this._clone(record)
            : null;
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        this._assertActive();

        return this.verifications.has(id);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list(options = {}) {

        this._assertActive();

        let records = Array.from(
            this.verifications.values()
        );

        if (options.status) {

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
                !Number.isInteger(limit) ||
                limit < 0
            ) {
                throw new Error("Invalid list limit");
            }

            records = records.slice(0, limit);
        }

        return records.map(item => this._clone(item));
    }

    /*
    ==========================================
    VERIFIED
    ==========================================
    */

    verified() {

        return this.list({
            status: STATUSES.VERIFIED
        });
    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {

        return this.list({
            status: STATUSES.FAILED
        });
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword = "") {

        this._assertActive();

        keyword = String(keyword).toLowerCase();

        return this.list().filter(item =>

            item.provider.toLowerCase().includes(keyword) ||

            item.target.toLowerCase().includes(keyword) ||

            item.deploymentId.toLowerCase().includes(keyword)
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

        const snapshot = this.list();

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

            const stored = await this.storage.get(
                STORAGE_KEY
            );

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new Error(
                    "Invalid verification history"
                );
            }

            const recovered = new Map();

            for (const item of stored || []) {

                this._validateStoredRecord(item);

                if (recovered.has(item.id)) {
                    throw new Error(
                        "Duplicate verification ID"
                    );
                }

                recovered.set(
                    item.id,
                    this._clone(item)
                );
            }

            this.verifications = recovered;

            this._recalculateMetrics();

            this.initialized = true;

            await this.warmCache();

            return this.health();
        });
    }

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
            throw new Error(
                "Invalid persisted verification record"
            );
        }

        if (
            item.status !== STATUSES.VERIFYING &&
            (
                typeof item.finishedAt !== "number" ||
                !Number.isFinite(item.finishedAt)
            )
        ) {
            throw new Error(
                "Invalid verification completion timestamp"
            );
        }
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

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this._assertActive();

        return {
            total: this.verifications.size,
            created: this.metrics.created,
            verified: this.metrics.verified,
            failed: this.metrics.failed,
            signatures: this.metrics.signatures,
            checksums: this.metrics.checksums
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
            service: "deploy-verifier",
            version: "4.2.0",
            initialized: this.initialized,
            verificationRecords: this.verifications.size,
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

        this.verifications.clear();

        this.destroyed = true;

        return true;
    }

}

module.exports = Verifier;
