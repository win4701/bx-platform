
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE TRANSFERS ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Transfers {

    constructor(options = {}) {
        this.adapters = options.adapters;
        this.assets = options.assets;
        this.validators = options.validators;
        this.proof = options.proof;
        this.storage = options.storage;
        this.cache = options.cache;
        this.config = options.config || {};

        this.transfers = new Map();

        this.initialized = false;
        this.initializing = null;

        this.storageKey = "bridge.transfers";
        this.cacheKey = "bridge.transfers";

        this.metrics = {
            total: 0,
            deposits: 0,
            withdrawals: 0,
            completed: 0,
            failed: 0
        };

        this.idempotencyKeys = new Map();
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    clone(value) {
        return value == null
            ? value
            : structuredClone(value);
    }

    createError(code, message = code) {
        const error = new Error(message);
        error.code = code;
        return error;
    }

    normalizeIdentifier(value, code) {
        if (typeof value !== "string" || !value.trim()) {
            throw this.createError(code);
        }

        return value.trim();
    }

    normalizeAmount(amount, decimals) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number"
        ) {
            throw this.createError("INVALID_TRANSFER_AMOUNT");
        }

        if (
            typeof amount === "number" &&
            !Number.isFinite(amount)
        ) {
            throw this.createError("INVALID_TRANSFER_AMOUNT");
        }

        const normalized = String(amount).trim();

        if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized)) {
            throw this.createError("INVALID_TRANSFER_AMOUNT");
        }

        const parts = normalized.split(".");
        const integerPart = parts[0];
        const fractionPart = parts[1] || "";

        if (Number(integerPart) === 0 && Number(fractionPart) === 0) {
            throw this.createError("TRANSFER_AMOUNT_MUST_BE_POSITIVE");
        }

        if (fractionPart.length > decimals) {
            throw this.createError("TRANSFER_AMOUNT_EXCEEDS_DECIMALS");
        }

        const maxAmount = this.config.MAX_AMOUNT;

        if (maxAmount !== undefined) {
            const max = String(maxAmount);

            if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(max)) {
                throw this.createError("INVALID_MAX_TRANSFER_AMOUNT_CONFIG");
            }

            const toUnits = (value) => {
                const [whole, fraction = ""] = value.split(".");
                return BigInt(whole + fraction.padEnd(decimals, "0"));
            };

            if (toUnits(normalized) > toUnits(max)) {
                throw this.createError("TRANSFER_AMOUNT_EXCEEDS_MAXIMUM");
            }
        }

        if (this.config.MIN_AMOUNT !== undefined) {
            const min = String(this.config.MIN_AMOUNT);

            if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(min)) {
                throw this.createError("INVALID_MIN_TRANSFER_AMOUNT_CONFIG");
            }

            const toUnits = (value) => {
                const [whole, fraction = ""] = value.split(".");
                return BigInt(whole + fraction.padEnd(decimals, "0"));
            };

            if (toUnits(normalized) < toUnits(min)) {
                throw this.createError("TRANSFER_AMOUNT_BELOW_MINIMUM");
            }
        }

        return normalized;
    }

    getAssetDecimals(symbol) {
        if (typeof this.assets?.get !== "function") {
            return this.config.DEFAULT_DECIMALS ?? 18;
        }

        const asset = this.assets.get(symbol);

        if (!asset) {
            if (this.config.REQUIRE_REGISTERED_ASSET === true) {
                throw this.createError("ASSET_NOT_REGISTERED");
            }

            return this.config.DEFAULT_DECIMALS ?? 18;
        }

        if (asset.enabled === false) {
            throw this.createError("ASSET_DISABLED");
        }

        return asset.decimals ?? 18;
    }

    validateRequest(request) {
        if (
            !request ||
            typeof request !== "object" ||
            Array.isArray(request)
        ) {
            throw this.createError("INVALID_TRANSFER_REQUEST");
        }

        const from = this.normalizeIdentifier(
            request.from,
            "INVALID_SOURCE_NETWORK"
        );

        const to = this.normalizeIdentifier(
            request.to,
            "INVALID_DESTINATION_NETWORK"
        );

        if (from === to) {
            throw this.createError("SOURCE_AND_DESTINATION_MUST_DIFFER");
        }

        const asset = this.normalizeIdentifier(
            request.asset,
            "INVALID_TRANSFER_ASSET"
        );

        const decimals = this.getAssetDecimals(asset);

        if (
            !Number.isInteger(decimals) ||
            decimals < 0 ||
            decimals > 255
        ) {
            throw this.createError("INVALID_ASSET_DECIMALS");
        }

        const amount = this.normalizeAmount(
            request.amount,
            decimals
        );

        const sender = this.normalizeIdentifier(
            request.sender,
            "INVALID_TRANSFER_SENDER"
        );

        const recipient = this.normalizeIdentifier(
            request.recipient,
            "INVALID_TRANSFER_RECIPIENT"
        );

        return {
            ...request,
            from,
            to,
            asset,
            amount,
            sender,
            recipient
        };
    }

    getAdapter(network) {
        if (typeof this.adapters?.get !== "function") {
            throw this.createError("ADAPTER_REGISTRY_UNAVAILABLE");
        }

        const adapter = this.adapters.get(network);

        if (!adapter) {
            throw this.createError("SOURCE_NETWORK_NOT_FOUND");
        }

        return adapter;
    }

    recalculateMetrics() {
        const list = Array.from(this.transfers.values());

        this.metrics.total = list.length;

        this.metrics.deposits = list.filter(
            tx => tx.type === "DEPOSIT"
        ).length;

        this.metrics.withdrawals = list.filter(
            tx => tx.type === "WITHDRAW"
        ).length;

        this.metrics.completed = list.filter(
            tx => tx.status === "COMPLETED"
        ).length;

        this.metrics.failed = list.filter(
            tx => tx.status === "FAILED"
        ).length;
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
                throw this.createError("INVALID_TRANSFER_STORAGE");
            }

            await this.storage.set(this.storageKey, data);
        }

        if (this.cache && typeof this.cache.set === "function") {
            await this.cache.set(this.cacheKey, data);
        }

        return true;
    }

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
        try {
            let stored = [];

            if (this.storage) {
                if (typeof this.storage.get !== "function") {
                    throw this.createError("TRANSFER_STORAGE_GET_UNAVAILABLE");
                }

                stored = await this.storage.get(this.storageKey);
            }

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw this.createError("INVALID_STORED_TRANSFER_DATA");
            }

            const restored = new Map();
            const idempotency = new Map();

            for (const item of stored || []) {
                if (
                    !item ||
                    typeof item !== "object" ||
                    typeof item.id !== "string" ||
                    !item.id
                ) {
                    throw this.createError("INVALID_STORED_TRANSFER");
                }

                if (restored.has(item.id)) {
                    throw this.createError("DUPLICATE_STORED_TRANSFER");
                }

                const allowedStatuses = [
                    "PENDING",
                    "PROCESSING",
                    "COMPLETED",
                    "FAILED"
                ];

                if (!allowedStatuses.includes(item.status)) {
                    throw this.createError("INVALID_STORED_TRANSFER_STATUS");
                }

                const transfer = this.clone(item);

                restored.set(transfer.id, transfer);

                if (transfer.idempotencyKey) {
                    if (idempotency.has(transfer.idempotencyKey)) {
                        throw this.createError("DUPLICATE_STORED_IDEMPOTENCY_KEY");
                    }

                    idempotency.set(
                        transfer.idempotencyKey,
                        transfer.id
                    );
                }
            }

            this.transfers = restored;
            this.idempotencyKeys = idempotency;

            this.recalculateMetrics();

            this.initialized = true;

            await this.warmCache();

            return this.statistics();

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    async save() {
        return this.persist();
    }

    async warmCache() {
        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw this.createError("INVALID_TRANSFER_CACHE");
        }

        await this.cache.set(this.cacheKey, this.list());

        return true;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(request) {
        return this._createTransfer(request, "TRANSFER");
    }

    async _createTransfer(request, type) {
        const data = this.validateRequest(request);

        const adapter = this.getAdapter(data.from);

        if (typeof adapter.transfer !== "function") {
            throw this.createError("ADAPTER_TRANSFER_UNAVAILABLE");
        }

        const idempotencyKey = request.idempotencyKey
            ? this.normalizeIdentifier(
                request.idempotencyKey,
                "INVALID_IDEMPOTENCY_KEY"
            )
            : null;

        if (
            this.config.IDEMPOTENCY_REQUIRED === true &&
            !idempotencyKey
        ) {
            throw this.createError("IDEMPOTENCY_KEY_REQUIRED");
        }

        if (idempotencyKey) {
            const existingId = this.idempotencyKeys.get(idempotencyKey);

            if (existingId) {
                const existing = this.transfers.get(existingId);

                if (existing) {
                    return this.clone(existing);
                }
            }
        }

        const transfer = {
            id: crypto.randomUUID(),

            from: data.from,
            to: data.to,
            asset: data.asset,
            amount: data.amount,

            sender: data.sender,
            recipient: data.recipient,

            type,
            status: "PENDING",

            idempotencyKey,

            createdAt: Date.now(),
            updatedAt: null,

            sourceTx: null,
            destinationTx: null,

            error: null,
            reason: null
        };

        this.transfers.set(transfer.id, transfer);

        if (idempotencyKey) {
            this.idempotencyKeys.set(idempotencyKey, transfer.id);
        }

        try {
            // Persist intent before calling the external network.
            await this.persist();

        } catch (error) {
            this.transfers.delete(transfer.id);

            if (idempotencyKey) {
                this.idempotencyKeys.delete(idempotencyKey);
            }

            this.recalculateMetrics();
            throw error;
        }

        try {
            const tx = await adapter.transfer(
                this.clone(transfer)
            );

            if (tx === null || tx === undefined || tx === false) {
                throw this.createError("SOURCE_TRANSACTION_NOT_SUBMITTED");
            }

            transfer.sourceTx = this.clone(tx);
            transfer.status = "PROCESSING";
            transfer.updatedAt = Date.now();

            try {
                await this.persist();
            } catch (error) {
                // The source transaction may already exist.
                // Keep PROCESSING in memory and expose its ID for reconciliation.
                error.code = "TRANSFER_PERSISTENCE_AFTER_SUBMISSION_FAILED";
                error.transferId = transfer.id;
                error.sourceTx = tx;
                throw error;
            }

            this.recalculateMetrics();

            return this.clone(transfer);

        } catch (error) {
            if (
                error.code === "TRANSFER_PERSISTENCE_AFTER_SUBMISSION_FAILED"
            ) {
                throw error;
            }

            transfer.status = "FAILED";
            transfer.error = error.message;
            transfer.failedAt = Date.now();
            transfer.updatedAt = Date.now();

            this.recalculateMetrics();

            try {
                await this.persist();
            } catch (persistenceError) {
                error.persistenceError = persistenceError.message;
            }

            throw error;
        }
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(request) {
        return this._createTransfer(request, "DEPOSIT");
    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(request) {
        return this._createTransfer(request, "WITHDRAW");
    }

    /*
    ==========================================
    COMPLETE
    ==========================================
    */

    async complete(id, destinationTx) {
        const transfer = this.transfers.get(id);

        if (!transfer) {
            return null;
        }

        if (transfer.status === "COMPLETED") {
            return this.clone(transfer);
        }

        if (transfer.status === "FAILED") {
            throw this.createError("FAILED_TRANSFER_CANNOT_BE_COMPLETED");
        }

        if (
            transfer.status !== "PROCESSING" &&
            transfer.status !== "PENDING"
        ) {
            throw this.createError("INVALID_TRANSFER_STATE");
        }

        if (
            destinationTx === undefined ||
            destinationTx === null ||
            destinationTx === ""
        ) {
            throw this.createError("DESTINATION_TRANSACTION_REQUIRED");
        }

        const previous = this.clone(transfer);

        transfer.destinationTx = this.clone(destinationTx);
        transfer.status = "COMPLETED";
        transfer.completedAt = Date.now();
        transfer.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();

            return this.clone(transfer);

        } catch (error) {
            this.transfers.set(id, previous);
            this.recalculateMetrics();
            throw error;
        }
    }

    /*
    ==========================================
    FAIL
    ==========================================
    */

    async fail(id, reason) {
        const transfer = this.transfers.get(id);

        if (!transfer) {
            return null;
        }

        if (transfer.status === "FAILED") {
            return this.clone(transfer);
        }

        if (transfer.status === "COMPLETED") {
            throw this.createError("COMPLETED_TRANSFER_CANNOT_BE_FAILED");
        }

        const previous = this.clone(transfer);

        transfer.status = "FAILED";
        transfer.reason = String(reason || "TRANSFER_FAILED");
        transfer.failedAt = Date.now();
        transfer.updatedAt = Date.now();

        try {
            await this.persist();
            this.recalculateMetrics();

            return this.clone(transfer);

        } catch (error) {
            this.transfers.set(id, previous);
            this.recalculateMetrics();
            throw error;
        }
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {
        const transfer = this.transfers.get(id);

        if (!transfer) {
            return false;
        }

        if (typeof this.proof?.verify !== "function") {
            throw this.createError("PROOF_VERIFIER_UNAVAILABLE");
        }

        return Boolean(
            await this.proof.verify(this.clone(transfer))
        );
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {
        return this.clone(this.transfers.get(id) || null);
    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {
        return this.transfers.has(id);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        return Array.from(this.transfers.values())
            .map(transfer => this.clone(transfer));
    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {
        return this.list().filter(
            tx => tx.status === "PENDING"
        );
    }

    /*
    ==========================================
    PROCESSING
    ==========================================
    */

    processing() {
        return this.list().filter(
            tx => tx.status === "PROCESSING"
        );
    }

    /*
    ==========================================
    COMPLETED
    ==========================================
    */

    completed() {
        return this.list().filter(
            tx => tx.status === "COMPLETED"
        );
    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {
        return this.list().filter(
            tx => tx.status === "FAILED"
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        const query = String(keyword ?? "").toLowerCase();

        if (!query.trim()) {
            return [];
        }

        return this.list().filter(tx =>
            tx.id.toLowerCase().includes(query) ||
            tx.sender?.toLowerCase().includes(query) ||
            tx.recipient?.toLowerCase().includes(query) ||
            tx.asset?.toLowerCase().includes(query) ||
            tx.from?.toLowerCase().includes(query) ||
            tx.to?.toLowerCase().includes(query)
        );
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

            pending: list.filter(
                tx => tx.status === "PENDING"
            ).length,

            processing: list.filter(
                tx => tx.status === "PROCESSING"
            ).length,

            completed: list.filter(
                tx => tx.status === "COMPLETED"
            ).length,

            failed: list.filter(
                tx => tx.status === "FAILED"
            ).length,

            deposits: list.filter(
                tx => tx.type === "DEPOSIT"
            ).length,

            withdrawals: list.filter(
                tx => tx.type === "WITHDRAW"
            ).length,

            initialized: this.initialized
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
            service: "bridge-transfers",
            version: "4.2.0",

            transfers: this.transfers.size,

            storage: Boolean(this.storage),
            cache: Boolean(this.cache),

            statistics: this.statistics(),

            timestamp: Date.now()
        };
    }

}

module.exports = Transfers;
