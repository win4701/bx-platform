
"use strict";

/*
====================================================
BXS NETWORK
MEMPOOL INDEX ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class MempoolIndex {

    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.transactions = new Map();

        this.bySender = new Map();
        this.byReceiver = new Map();
        this.byFee = [];

        this.metrics = {
            accepted: 0,
            rejected: 0,
            removed: 0,
            expired: 0,

            totalFees: 0n,
            totalValue: 0n
        };

        const mempoolConfig =
            this.config.MEMPOOL || {};

        this.maxSize =
            mempoolConfig.MAX_SIZE ?? 100000;

        this.ttl =
            mempoolConfig.TTL ?? 3600000;

        this.initializedAt = Date.now();

        this.validateConfiguration();
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    validateConfiguration() {
        if (
            !Number.isSafeInteger(this.maxSize) ||
            this.maxSize <= 0
        ) {
            throw new Error(
                "MEMPOOL.MAX_SIZE must be a positive safe integer."
            );
        }

        if (
            !Number.isSafeInteger(this.ttl) ||
            this.ttl <= 0
        ) {
            throw new Error(
                "MEMPOOL.TTL must be a positive safe integer."
            );
        }
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateTransaction(tx) {
        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            throw new Error("Invalid transaction object.");
        }

        if (
            typeof tx.hash !== "string" ||
            tx.hash.trim().length === 0
        ) {
            throw new Error("Transaction hash is required.");
        }

        if (
            tx.from !== undefined &&
            tx.from !== null &&
            typeof tx.from !== "string"
        ) {
            throw new Error("Invalid transaction sender.");
        }

        if (
            tx.to !== undefined &&
            tx.to !== null &&
            typeof tx.to !== "string"
        ) {
            throw new Error("Invalid transaction receiver.");
        }

        this.toAmount(tx.amount ?? 0);
        this.toAmount(tx.fee ?? 0);

        if (
            tx.timestamp !== undefined &&
            (
                !Number.isSafeInteger(tx.timestamp) ||
                tx.timestamp <= 0
            )
        ) {
            throw new Error("Invalid transaction timestamp.");
        }

        return true;
    }

    toAmount(value) {
        let amount;

        try {
            if (
                typeof value === "number" &&
                (!Number.isSafeInteger(value) || value < 0)
            ) {
                throw new Error("Invalid numeric amount.");
            }

            if (
                typeof value === "string" &&
                !/^\d+$/.test(value)
            ) {
                throw new Error("Invalid amount string.");
            }

            if (
                typeof value !== "string" &&
                typeof value !== "number" &&
                typeof value !== "bigint"
            ) {
                throw new Error("Unsupported amount type.");
            }

            amount = BigInt(value);
        } catch (error) {
            throw new Error(
                `Invalid amount: ${error.message}`
            );
        }

        if (amount < 0n) {
            throw new Error("Amounts cannot be negative.");
        }

        return amount;
    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(tx) {
        this.validateTransaction(tx);

        return {
            hash: tx.hash,

            from: tx.from ?? null,
            to: tx.to ?? null,

            amount: this.toAmount(
                tx.amount ?? 0
            ).toString(),

            fee: this.toAmount(
                tx.fee ?? 0
            ).toString(),

            nonce: tx.nonce ?? null,

            type: tx.type || "TRANSFER",

            timestamp: tx.timestamp ?? Date.now(),

            signature: tx.signature ?? null
        };
    }

    /*
    ==========================================
    ADD
    ==========================================
    */

    async add(tx) {
        let record;

        try {
            record = this.normalize(tx);
        } catch (error) {
            this.metrics.rejected++;
            throw error;
        }

        if (this.transactions.has(record.hash)) {
            this.metrics.rejected++;
            return false;
        }

        if (this.transactions.size >= this.maxSize) {
            this.metrics.rejected++;
            return false;
        }

        /*
         * Persist before modifying memory.
         * A storage failure must not leave a partial
         * in-memory transaction.
         */

        try {
            await this.persist(record);
        } catch (error) {
            this.metrics.rejected++;
            throw error;
        }

        this.transactions.set(
            record.hash,
            record
        );

        this.indexSender(record);
        this.indexReceiver(record);

        this.insertByFee(record);

        this.metrics.accepted++;

        this.metrics.totalFees +=
            BigInt(record.fee);

        this.metrics.totalValue +=
            BigInt(record.amount);

        return true;
    }

    /*
    ==========================================
    SENDER INDEX
    ==========================================
    */

    indexSender(tx) {
        if (!tx.from) {
            return;
        }

        if (!this.bySender.has(tx.from)) {
            this.bySender.set(tx.from, new Set());
        }

        this.bySender.get(tx.from).add(tx.hash);
    }

    /*
    ==========================================
    RECEIVER INDEX
    ==========================================
    */

    indexReceiver(tx) {
        if (!tx.to) {
            return;
        }

        if (!this.byReceiver.has(tx.to)) {
            this.byReceiver.set(tx.to, new Set());
        }

        this.byReceiver.get(tx.to).add(tx.hash);
    }

    /*
    ==========================================
    FEE INDEX
    ==========================================
    */

    insertByFee(tx) {
        this.byFee.push(tx);

        this.byFee.sort((a, b) => {
            const feeA = BigInt(a.fee);
            const feeB = BigInt(b.fee);

            if (feeA > feeB) return -1;
            if (feeA < feeB) return 1;

            /*
             * Stable deterministic ordering
             * for equal fees.
             */

            if (a.timestamp < b.timestamp) return -1;
            if (a.timestamp > b.timestamp) return 1;

            return a.hash.localeCompare(b.hash);
        });
    }

    /*
    ==========================================
    REMOVE INDEX REFERENCES
    ==========================================
    */

    removeFromIndex(index, address, hash) {
        if (!address || !index.has(address)) {
            return;
        }

        const hashes = index.get(address);

        hashes.delete(hash);

        if (hashes.size === 0) {
            index.delete(address);
        }
    }

    /*
    ==========================================
    INTERNAL REMOVE
    ==========================================
    */

    removeRecord(hash, reason = "removed") {
        const tx = this.transactions.get(hash);

        if (!tx) {
            return false;
        }

        this.transactions.delete(hash);

        this.removeFromIndex(
            this.bySender,
            tx.from,
            hash
        );

        this.removeFromIndex(
            this.byReceiver,
            tx.to,
            hash
        );

        this.byFee = this.byFee.filter(
            item => item.hash !== hash
        );

        this.metrics.totalFees -=
            BigInt(tx.fee);

        this.metrics.totalValue -=
            BigInt(tx.amount);

        if (reason === "expired") {
            this.metrics.expired++;
        } else {
            this.metrics.removed++;
        }

        return true;
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(hash) {
        if (typeof hash !== "string") {
            return false;
        }

        return this.removeRecord(hash, "removed");
    }

    /*
    ==========================================
    CONFIRM
    ==========================================
    */

    confirm(hash) {
        return this.remove(hash);
    }

    /*
    ==========================================
    EXPIRE
    ==========================================
    */

    cleanup() {
        const now = Date.now();

        let expiredCount = 0;

        for (const [hash, tx] of this.transactions) {
            if (
                now - tx.timestamp >= this.ttl
            ) {
                if (
                    this.removeRecord(hash, "expired")
                ) {
                    expiredCount++;
                }
            }
        }

        return expiredCount;
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(hash) {
        const tx = this.transactions.get(hash);

        return tx ? { ...tx } : null;
    }

    exists(hash) {
        return this.transactions.has(hash);
    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    all() {
        return Array.from(
            this.transactions.values(),
            tx => ({ ...tx })
        );
    }

    pending(limit = 100) {
        this.validateLimit(limit);

        return this.all().slice(0, limit);
    }

    highestFees(limit = 100) {
        this.validateLimit(limit);

        return this.byFee
            .slice(0, limit)
            .map(tx => ({ ...tx }));
    }

    validateLimit(limit) {
        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new Error(
                "Limit must be a non-negative safe integer."
            );
        }
    }

    /*
    ==========================================
    SENDER TRANSACTIONS
    ==========================================
    */

    senderTransactions(address) {
        if (typeof address !== "string") {
            return [];
        }

        const hashes =
            this.bySender.get(address);

        if (!hashes) {
            return [];
        }

        return Array.from(hashes)
            .map(hash => this.get(hash))
            .filter(Boolean);
    }

    /*
    ==========================================
    RECEIVER TRANSACTIONS
    ==========================================
    */

    receiverTransactions(address) {
        if (typeof address !== "string") {
            return [];
        }

        const hashes =
            this.byReceiver.get(address);

        if (!hashes) {
            return [];
        }

        return Array.from(hashes)
            .map(hash => this.get(hash))
            .filter(Boolean);
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(tx) {
        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== "function") {
            throw new Error(
                "Storage adapter must provide set()."
            );
        }

        await this.storage.set(
            `mempool:${tx.hash}`,
            { ...tx }
        );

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
            throw new Error(
                "Cache adapter must provide set()."
            );
        }

        await this.cache.set(
            "mempool.pending",
            this.pending()
        );

        await this.cache.set(
            "mempool.fees",
            this.highestFees()
        );

        return true;
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        if (typeof keyword !== "string") {
            return [];
        }

        const normalized =
            keyword.trim().toLowerCase();

        if (!normalized) {
            return [];
        }

        return this.all().filter(tx => {
            const hashMatch =
                tx.hash.toLowerCase().includes(normalized);

            const senderMatch =
                typeof tx.from === "string" &&
                tx.from.toLowerCase().includes(normalized);

            const receiverMatch =
                typeof tx.to === "string" &&
                tx.to.toLowerCase().includes(normalized);

            return (
                hashMatch ||
                senderMatch ||
                receiverMatch
            );
        });
    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {
        const count = this.transactions.size;

        this.transactions.clear();

        this.bySender.clear();
        this.byReceiver.clear();
        this.byFee = [];

        this.metrics.totalFees = 0n;
        this.metrics.totalValue = 0n;

        this.metrics.removed += count;

        return true;
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(tx) {
        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            throw new Error(
                "Invalid transaction for hash calculation."
            );
        }

        const serialized =
            JSON.stringify(tx);

        if (serialized === undefined) {
            throw new Error(
                "Transaction cannot be serialized."
            );
        }

        return crypto
            .createHash("sha256")
            .update(serialized)
            .digest("hex");
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        return {
            pending: this.transactions.size,

            accepted: this.metrics.accepted,
            rejected: this.metrics.rejected,

            removed: this.metrics.removed,
            expired: this.metrics.expired,

            totalFees:
                this.metrics.totalFees.toString(),

            totalValue:
                this.metrics.totalValue.toString(),

            maxSize: this.maxSize,

            utilization: Number(
                (
                    this.transactions.size *
                    100 /
                    this.maxSize
                ).toFixed(2)
            )
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        const stats = this.statistics();

        return {
            online: true,

            pending: stats.pending,
            maxSize: stats.maxSize,

            utilization: stats.utilization,

            full:
                stats.pending >= stats.maxSize,

            timestamp: Date.now()
        };
    }
}

module.exports = MempoolIndex;
