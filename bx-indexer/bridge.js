
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE INDEX ENGINE
Version: 4.2.0
====================================================
*/

class BridgeIndexError extends Error {
    constructor(message, code = "BRIDGE_INDEX_ERROR") {
        super(message);
        this.name = "BridgeIndexError";
        this.code = code;
    }
}

class BridgeIndex {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.transfers = new Map();
        this.chains = new Map();
        this.validators = new Map();
        this.liquidity = new Map();

        this.pending = new Map();
        this.destroyed = false;

        this.metrics = {
            transfers: 0,
            completed: 0,
            pending: 0,
            failed: 0,
            liquidity: 0n,
            volume: 0n,
            errors: 0,
            indexed: 0,
            updated: 0
        };
    }

    /*
    ==========================================
    CORE
    ==========================================
    */

    assertActive() {
        if (this.destroyed) {
            throw new BridgeIndexError(
                "BridgeIndex has been destroyed",
                "INDEXER_DESTROYED"
            );
        }
    }

    clone(value) {
        if (value === undefined || value === null) {
            return value;
        }

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    validateId(value, field = "id") {
        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new BridgeIndexError(
                `Invalid ${field}`,
                "INVALID_IDENTIFIER"
            );
        }

        return value;
    }

    validateText(value, field, optional = true) {
        if (
            value === undefined ||
            value === null
        ) {
            if (optional) return null;

            throw new BridgeIndexError(
                `Missing ${field}`,
                "MISSING_FIELD"
            );
        }

        if (typeof value !== "string" || !value.trim()) {
            throw new BridgeIndexError(
                `Invalid ${field}`,
                "INVALID_FIELD"
            );
        }

        return value;
    }

    toBigInt(value, field = "amount") {
        try {
            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error("Unsafe integer");
            }

            if (
                typeof value === "string" &&
                !/^\d+$/.test(value)
            ) {
                throw new Error("Invalid integer string");
            }

            const result = BigInt(value ?? 0);

            if (result < 0n) {
                throw new Error("Negative value");
            }

            return result;
        } catch {
            throw new BridgeIndexError(
                `Invalid ${field}`,
                "INVALID_AMOUNT"
            );
        }
    }

    validateNumber(value, field, fallback = 0) {
        const number = Number(value ?? fallback);

        if (!Number.isFinite(number) || number < 0) {
            throw new BridgeIndexError(
                `Invalid ${field}`,
                "INVALID_NUMBER"
            );
        }

        return number;
    }

    /*
    ==========================================
    CONCURRENT OPERATIONS
    ==========================================
    */

    async runExclusive(key, operation) {
        this.assertActive();

        if (this.pending.has(key)) {
            throw new BridgeIndexError(
                `Operation already pending: ${key}`,
                "OPERATION_PENDING"
            );
        }

        const task = Promise.resolve().then(operation);

        this.pending.set(key, task);

        try {
            return await task;
        } finally {
            if (this.pending.get(key) === task) {
                this.pending.delete(key);
            }
        }
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(type, id, value) {
        this.assertActive();

        if (!this.storage) {
            return true;
        }

        if (typeof this.storage.set !== "function") {
            throw new BridgeIndexError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `bridge:${type}:${id}`,
            this.clone(value)
        );

        return true;
    }

    async persistRecord(type, id, record) {
        return this.persist(type, id, record);
    }

    /*
    ==========================================
    NORMALIZATION
    ==========================================
    */

    normalizeChain(chain) {
        if (!chain || typeof chain !== "object") {
            throw new BridgeIndexError(
                "Invalid chain",
                "INVALID_CHAIN"
            );
        }

        const id = this.validateId(chain.id);

        return {
            id,
            name: this.validateText(chain.name, "name"),
            symbol: this.validateText(chain.symbol, "symbol"),
            protocol: this.validateText(chain.protocol, "protocol"),
            status: chain.status || "ONLINE",
            confirmations: this.validateNumber(
                chain.confirmations,
                "confirmations"
            ),
            lastBlock: this.validateNumber(
                chain.lastBlock,
                "lastBlock"
            ),
            updatedAt: Date.now()
        };
    }

    normalizeTransfer(transfer) {
        if (!transfer || typeof transfer !== "object") {
            throw new BridgeIndexError(
                "Invalid transfer",
                "INVALID_TRANSFER"
            );
        }

        const id = this.validateId(transfer.id);

        const amount = this.toBigInt(
            transfer.amount,
            "transfer amount"
        );

        const fee = this.toBigInt(
            transfer.fee ?? 0,
            "transfer fee"
        );

        const confirmations = this.validateNumber(
            transfer.confirmations,
            "confirmations"
        );

        const timestamp = this.validateNumber(
            transfer.timestamp,
            "timestamp",
            Date.now()
        );

        const status = transfer.status || "PENDING";

        if (
            !["PENDING", "COMPLETED", "FAILED"].includes(status)
        ) {
            throw new BridgeIndexError(
                "Unsupported transfer status",
                "INVALID_TRANSFER_STATUS"
            );
        }

        return {
            id,
            hash: this.validateText(transfer.hash, "hash"),
            sourceChain: this.validateText(
                transfer.sourceChain,
                "sourceChain"
            ),
            destinationChain: this.validateText(
                transfer.destinationChain,
                "destinationChain"
            ),
            sender: this.validateText(transfer.sender, "sender"),
            recipient: this.validateText(
                transfer.recipient,
                "recipient"
            ),
            token: this.validateText(transfer.token, "token"),
            amount: amount.toString(),
            fee: fee.toString(),
            status,
            confirmations,
            timestamp
        };
    }

    normalizeValidator(validator) {
        if (!validator || typeof validator !== "object") {
            throw new BridgeIndexError(
                "Invalid validator",
                "INVALID_VALIDATOR"
            );
        }

        const address = this.validateId(
            validator.address,
            "validator address"
        );

        return {
            address,
            name: this.validateText(validator.name, "name"),
            status: validator.status || "ACTIVE",
            signatures: this.validateNumber(
                validator.signatures,
                "signatures"
            ),
            uptime: this.validateNumber(
                validator.uptime,
                "uptime",
                100
            ),
            updatedAt: Date.now()
        };
    }

    normalizeLiquidity(pool) {
        if (!pool || typeof pool !== "object") {
            throw new BridgeIndexError(
                "Invalid liquidity pool",
                "INVALID_LIQUIDITY_POOL"
            );
        }

        const id = this.validateId(pool.id);

        const balance = this.toBigInt(
            pool.balance ?? 0,
            "balance"
        );

        const locked = this.toBigInt(
            pool.locked ?? 0,
            "locked"
        );

        const available = this.toBigInt(
            pool.available ?? 0,
            "available"
        );

        if (locked > balance) {
            throw new BridgeIndexError(
                "Locked liquidity exceeds pool balance",
                "INVALID_LIQUIDITY"
            );
        }

        if (available > balance) {
            throw new BridgeIndexError(
                "Available liquidity exceeds pool balance",
                "INVALID_LIQUIDITY"
            );
        }

        return {
            id,
            token: this.validateText(pool.token, "token"),
            chain: this.validateText(pool.chain, "chain"),
            balance: balance.toString(),
            locked: locked.toString(),
            available: available.toString(),
            updatedAt: Date.now()
        };
    }

    /*
    ==========================================
    CHAINS
    ==========================================
    */

    async indexChain(chain) {
        this.assertActive();

        const record = this.normalizeChain(chain);
        const key = `chain:${record.id}`;

        return this.runExclusive(key, async () => {
            const exists = this.chains.has(record.id);

            await this.persistRecord(
                "chain",
                record.id,
                record
            );

            this.chains.set(record.id, record);

            this.updateMetrics();

            if (exists) {
                this.metrics.updated++;
            } else {
                this.metrics.indexed++;
            }

            return this.clone(record);
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    TRANSFERS
    ==========================================
    */

    async indexTransfer(transfer) {
        this.assertActive();

        const record = this.normalizeTransfer(transfer);
        const key = `transfer:${record.id}`;

        return this.runExclusive(key, async () => {
            const exists = this.transfers.has(record.id);

            await this.persistRecord(
                "transfer",
                record.id,
                record
            );

            this.transfers.set(record.id, record);

            this.updateMetrics();

            if (exists) {
                this.metrics.updated++;
            } else {
                this.metrics.indexed++;
            }

            return this.clone(record);
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async indexValidator(validator) {
        this.assertActive();

        const record = this.normalizeValidator(validator);
        const key = `validator:${record.address}`;

        return this.runExclusive(key, async () => {
            const exists = this.validators.has(record.address);

            await this.persistRecord(
                "validator",
                record.address,
                record
            );

            this.validators.set(
                record.address,
                record
            );

            if (exists) {
                this.metrics.updated++;
            } else {
                this.metrics.indexed++;
            }

            return this.clone(record);
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    LIQUIDITY
    ==========================================
    */

    async indexLiquidity(pool) {
        this.assertActive();

        const record = this.normalizeLiquidity(pool);
        const key = `liquidity:${record.id}`;

        return this.runExclusive(key, async () => {
            const exists = this.liquidity.has(record.id);

            await this.persistRecord(
                "liquidity",
                record.id,
                record
            );

            this.liquidity.set(record.id, record);

            this.updateMetrics();

            if (exists) {
                this.metrics.updated++;
            } else {
                this.metrics.indexed++;
            }

            return this.clone(record);
        }).catch(error => {
            this.metrics.errors++;
            throw error;
        });
    }

    /*
    ==========================================
    LOOKUPS
    ==========================================
    */

    transfer(id) {
        this.assertActive();

        const record = this.transfers.get(id);

        return record ? this.clone(record) : null;
    }

    chain(id) {
        this.assertActive();

        const record = this.chains.get(id);

        return record ? this.clone(record) : null;
    }

    validator(address) {
        this.assertActive();

        const record = this.validators.get(address);

        return record ? this.clone(record) : null;
    }

    liquidityPool(id) {
        this.assertActive();

        const record = this.liquidity.get(id);

        return record ? this.clone(record) : null;
    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    transfersList() {
        this.assertActive();

        return Array.from(this.transfers.values())
            .map(record => this.clone(record));
    }

    chainsList() {
        this.assertActive();

        return Array.from(this.chains.values())
            .map(record => this.clone(record));
    }

    validatorsList() {
        this.assertActive();

        return Array.from(this.validators.values())
            .map(record => this.clone(record));
    }

    liquidityList() {
        this.assertActive();

        return Array.from(this.liquidity.values())
            .map(record => this.clone(record));
    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    pendingTransfers() {
        this.assertActive();

        return this.transfersList().filter(
            tx => tx.status === "PENDING"
        );
    }

    completedTransfers() {
        this.assertActive();

        return this.transfersList().filter(
            tx => tx.status === "COMPLETED"
        );
    }

    failedTransfers() {
        this.assertActive();

        return this.transfersList().filter(
            tx => tx.status === "FAILED"
        );
    }

    onlineChains() {
        this.assertActive();

        return this.chainsList().filter(
            chain => chain.status === "ONLINE"
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        this.assertActive();

        if (typeof keyword !== "string") {
            throw new BridgeIndexError(
                "Search keyword must be a string",
                "INVALID_SEARCH"
            );
        }

        const query = keyword.trim().toLowerCase();

        if (!query) {
            return [];
        }

        return this.transfersList().filter(tx => {
            const fields = [
                tx.hash,
                tx.sender,
                tx.recipient,
                tx.sourceChain,
                tx.destinationChain,
                tx.token,
                tx.id
            ];

            return fields.some(
                value =>
                    typeof value === "string" &&
                    value.toLowerCase().includes(query)
            );
        });
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    calculate() {
        this.assertActive();

        let liquidity = 0n;
        let volume = 0n;

        let completed = 0;
        let pending = 0;
        let failed = 0;

        for (const pool of this.liquidity.values()) {
            liquidity += this.toBigInt(
                pool.balance,
                "pool balance"
            );
        }

        for (const tx of this.transfers.values()) {
            volume += this.toBigInt(
                tx.amount,
                "transfer amount"
            );

            switch (tx.status) {
                case "COMPLETED":
                    completed++;
                    break;

                case "PENDING":
                    pending++;
                    break;

                case "FAILED":
                    failed++;
                    break;
            }
        }

        this.metrics.transfers = this.transfers.size;
        this.metrics.completed = completed;
        this.metrics.pending = pending;
        this.metrics.failed = failed;
        this.metrics.volume = volume;
        this.metrics.liquidity = liquidity;

        return {
            transfers: this.metrics.transfers,
            completed,
            pending,
            failed,
            liquidity: liquidity.toString(),
            volume: volume.toString()
        };
    }

    updateMetrics() {
        return this.calculate();
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        this.assertActive();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new BridgeIndexError(
                "Cache adapter must implement set()",
                "INVALID_CACHE_ADAPTER"
            );
        }

        await this.cache.set(
            "bridge.statistics",
            this.statistics()
        );

        await this.cache.set(
            "bridge.pending",
            this.pendingTransfers()
        );

        await this.cache.set(
            "bridge.chains",
            this.onlineChains()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this.assertActive();

        this.calculate();

        return {
            chains: this.chains.size,
            validators: this.validators.size,
            transfers: this.metrics.transfers,
            completed: this.metrics.completed,
            pending: this.metrics.pending,
            failed: this.metrics.failed,
            liquidity: this.metrics.liquidity.toString(),
            volume: this.metrics.volume.toString(),
            indexed: this.metrics.indexed,
            updated: this.metrics.updated,
            errors: this.metrics.errors,
            pendingOperations: this.pending.size
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: !this.destroyed,
            chains: this.chains.size,
            validators: this.validators.size,
            transfers: this.transfers.size,
            liquidityPools: this.liquidity.size,
            pending: this.metrics.pending,
            pendingOperations: this.pending.size,
            errors: this.metrics.errors,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.pending.size > 0) {
            throw new BridgeIndexError(
                "Cannot destroy while operations are pending",
                "OPERATIONS_PENDING"
            );
        }

        this.transfers.clear();
        this.chains.clear();
        this.validators.clear();
        this.liquidity.clear();

        this.metrics.transfers = 0;
        this.metrics.completed = 0;
        this.metrics.pending = 0;
        this.metrics.failed = 0;
        this.metrics.liquidity = 0n;
        this.metrics.volume = 0n;

        this.destroyed = true;

        return true;
    }
}

module.exports = BridgeIndex;
module.exports.BridgeIndexError = BridgeIndexError;
