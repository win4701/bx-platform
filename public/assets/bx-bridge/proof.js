
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE PROOF ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class BridgeProof {

    constructor(options = {}) {
        this.storage = options.storage;
        this.cache = options.cache;
        this.config = options.config || {};

        this.proofs = new Map();

        this.initialized = false;
        this.initializing = null;

        this.storageKey = "bridge.proofs";
        this.cacheKey = "bridge.proofs";

        this.metrics = {
            created: 0,
            verified: 0,
            failed: 0,
            revoked: 0
        };
    }

    /*
    ==========================================
    HELPERS
    ==========================================
    */

    clone(value) {
        if (value === undefined || value === null) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    createError(code, message = code) {
        const error = new Error(message);
        error.code = code;
        return error;
    }

    /*
     * Canonical JSON serialization.
     * Object keys are sorted recursively so that
     * equivalent objects produce the same hash.
     */
    canonicalize(value) {
        if (value === null || typeof value !== "object") {
            if (typeof value === "number" && !Number.isFinite(value)) {
                throw this.createError("INVALID_PROOF_DATA");
            }

            if (typeof value === "bigint" ||
                typeof value === "function" ||
                typeof value === "symbol" ||
                typeof value === "undefined") {
                throw this.createError("UNSUPPORTED_PROOF_DATA_TYPE");
            }

            return JSON.stringify(value);
        }

        if (Array.isArray(value)) {
            return "[" + value.map(item => this.canonicalize(item)).join(",") + "]";
        }

        const keys = Object.keys(value).sort();

        const entries = keys.map(key => {
            const item = value[key];

            if (
                typeof item === "undefined" ||
                typeof item === "function" ||
                typeof item === "symbol"
            ) {
                throw this.createError("UNSUPPORTED_PROOF_DATA_TYPE");
            }

            return JSON.stringify(key) + ":" + this.canonicalize(item);
        });

        return "{" + entries.join(",") + "}";
    }

    /*
     * Only immutable proof statement fields are hashed.
     * Mutable lifecycle metadata is deliberately excluded.
     */
    getProofPayload(proof) {
        return {
            id: proof.id,
            sourceNetwork: proof.sourceNetwork,
            destinationNetwork: proof.destinationNetwork,
            transactionHash: proof.transactionHash,
            blockHash: proof.blockHash,
            blockHeight: proof.blockHeight,
            merkleRoot: proof.merkleRoot,
            receiptHash: proof.receiptHash,
            validatorSignatures: proof.validatorSignatures || [],
            createdAt: proof.createdAt
        };
    }

    validateInput(data) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw this.createError("INVALID_PROOF_INPUT");
        }

        const fields = [
            "sourceNetwork",
            "destinationNetwork",
            "transactionHash",
            "blockHash",
            "merkleRoot",
            "receiptHash"
        ];

        for (const field of fields) {
            const value = data[field];

            if (
                value !== undefined &&
                value !== null &&
                typeof value !== "string"
            ) {
                throw this.createError("INVALID_PROOF_FIELD_" + field.toUpperCase());
            }
        }

        if (
            data.blockHeight !== undefined &&
            data.blockHeight !== null &&
            (
                !Number.isSafeInteger(data.blockHeight) ||
                data.blockHeight < 0
            )
        ) {
            throw this.createError("INVALID_PROOF_BLOCK_HEIGHT");
        }

        if (
            data.validatorSignatures !== undefined &&
            !Array.isArray(data.validatorSignatures)
        ) {
            throw this.createError("INVALID_VALIDATOR_SIGNATURES");
        }

        return this.clone(data);
    }

    /*
    ==========================================
    INITIALIZATION
    ==========================================
    */

    async initialize() {
        if (this.initialized) {
            return this.statistics();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = this._initialize();

        try {
            return await this.initializing;
        } finally {
            this.initializing = null;
        }
    }

    async _initialize() {
        let stored = [];

        if (this.storage) {
            if (typeof this.storage.get !== "function") {
                throw this.createError("INVALID_PROOF_STORAGE");
            }

            stored = await this.storage.get(this.storageKey);
        }

        if (
            stored !== null &&
            stored !== undefined &&
            !Array.isArray(stored)
        ) {
            throw this.createError("INVALID_STORED_PROOFS");
        }

        const restored = new Map();

        for (const item of stored || []) {
            if (
                !item ||
                typeof item.id !== "string" ||
                !item.id ||
                typeof item.hash !== "string"
            ) {
                throw this.createError("INVALID_STORED_PROOF");
            }

            if (restored.has(item.id)) {
                throw this.createError("DUPLICATE_STORED_PROOF");
            }

            if (!["VALID", "REVOKED"].includes(item.status)) {
                throw this.createError("INVALID_STORED_PROOF_STATUS");
            }

            const proof = this.clone(item);

            // Verify integrity without changing lifecycle state.
            const expectedHash = this.hash(
                this.getProofPayload(proof)
            );

            if (expectedHash !== proof.hash) {
                throw this.createError("STORED_PROOF_INTEGRITY_FAILURE");
            }

            restored.set(proof.id, proof);
        }

        this.proofs = restored;

        this.recalculateMetrics();

        this.initialized = true;

        await this.warmCache();

        return this.statistics();
    }

    recalculateMetrics() {
        const list = Array.from(this.proofs.values());

        this.metrics.created = list.length;

        this.metrics.revoked = list.filter(
            proof => proof.status === "REVOKED"
        ).length;
    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {
        const input = this.validateInput(data);

        const proof = {
            id: crypto.randomUUID(),

            sourceNetwork: input.sourceNetwork,
            destinationNetwork: input.destinationNetwork,

            transactionHash: input.transactionHash,
            blockHash: input.blockHash,
            blockHeight: input.blockHeight,

            merkleRoot: input.merkleRoot,
            receiptHash: input.receiptHash,

            validatorSignatures: input.validatorSignatures || [],

            status: "VALID",

            createdAt: Date.now(),

            verifiedAt: null,
            revokedAt: null
        };

        proof.hash = this.hash(
            this.getProofPayload(proof)
        );

        this.proofs.set(proof.id, proof);

        try {
            await this.persist();
        } catch (error) {
            this.proofs.delete(proof.id);
            throw error;
        }

        this.metrics.created++;

        return this.clone(proof);
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(input) {
        let proof;

        if (typeof input === "string") {
            proof = this.proofs.get(input);
        } else if (input && typeof input === "object") {
            proof = input;
        }

        if (!proof) {
            this.metrics.failed++;
            return false;
        }

        if (proof.status === "REVOKED") {
            this.metrics.failed++;
            return false;
        }

        if (
            typeof proof.id !== "string" ||
            typeof proof.hash !== "string"
        ) {
            this.metrics.failed++;
            return false;
        }

        let valid = false;

        try {
            const expectedHash = this.hash(
                this.getProofPayload(proof)
            );

            valid = expectedHash === proof.hash;
        } catch {
            valid = false;
        }

        if (!valid) {
            this.metrics.failed++;
            return false;
        }

        if (this.proofs.has(proof.id)) {
            const stored = this.proofs.get(proof.id);

            if (stored.status === "REVOKED") {
                this.metrics.failed++;
                return false;
            }

            // Ensure supplied data matches the stored proof.
            if (stored.hash !== proof.hash) {
                this.metrics.failed++;
                return false;
            }

            stored.verifiedAt = Date.now();

            await this.persist();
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
        const proof = this.proofs.get(id);

        if (!proof) {
            return false;
        }

        if (proof.status === "REVOKED") {
            return true;
        }

        const previous = this.clone(proof);

        proof.status = "REVOKED";
        proof.revokedAt = Date.now();

        try {
            await this.persist();
        } catch (error) {
            this.proofs.set(id, previous);
            throw error;
        }

        this.metrics.revoked++;

        return true;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    hash(data) {
        const payload = this.canonicalize(data);

        return crypto
            .createHash("sha256")
            .update(payload, "utf8")
            .digest("hex");
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {
        return this.proofs.has(id);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {
        return this.clone(this.proofs.get(id) || null);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(this.proofs.values())
            .map(proof => this.clone(proof));
    }

    /*
    ==========================================
    VALID
    ==========================================
    */

    valid() {
        return this.list().filter(
            proof => proof.status === "VALID"
        );
    }

    /*
    ==========================================
    REVOKED
    ==========================================
    */

    revoked() {
        return this.list().filter(
            proof => proof.status === "REVOKED"
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        const query = String(keyword ?? "").toLowerCase().trim();

        if (!query) {
            return [];
        }

        return this.list().filter(proof =>
            proof.id.toLowerCase().includes(query) ||
            String(proof.transactionHash || "").toLowerCase().includes(query) ||
            String(proof.blockHash || "").toLowerCase().includes(query) ||
            String(proof.sourceNetwork || "").toLowerCase().includes(query) ||
            String(proof.destinationNetwork || "").toLowerCase().includes(query)
        );
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {
        const data = this.list();

        if (this.storage) {
            if (typeof this.storage.set !== "function") {
                throw this.createError("INVALID_PROOF_STORAGE");
            }

            await this.storage.set(this.storageKey, data);
        }

        if (this.cache && typeof this.cache.set === "function") {
            await this.cache.set(this.cacheKey, data);
        }

        return true;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw this.createError("INVALID_PROOF_CACHE");
        }

        await this.cache.set(this.cacheKey, this.list());

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        const list = this.list();

        return {
            total: list.length,

            valid: list.filter(
                proof => proof.status === "VALID"
            ).length,

            revoked: list.filter(
                proof => proof.status === "REVOKED"
            ).length,

            created: this.metrics.created,
            verified: this.metrics.verified,
            failed: this.metrics.failed
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: this.initialized,

            service: "bridge-proof",

            version: "4.2.0",

            proofs: this.proofs.size,

            storage: Boolean(this.storage),
            cache: Boolean(this.cache),

            statistics: this.statistics(),

            timestamp: Date.now()
        };
    }

}

module.exports = BridgeProof;
