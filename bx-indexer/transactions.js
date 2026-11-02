
"use strict";

/*
====================================================
BXS NETWORK
TRANSACTION INDEX ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class TransactionsIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.byHash = new Map();
        this.byBlock = new Map();
        this.byAddress = new Map();
        this.byStatus = new Map();

        this.pending = new Map();
        this.latest = [];

        this.metrics = {
            indexed: 0,
            pending: 0,
            confirmed: 0,
            failed: 0,
            totalFees: 0n,
            totalAmount: 0n
        };
    }

    /*
    ==========================================
    CLONE
    ==========================================
    */

    clone(value) {

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(
            JSON.stringify(value)
        );
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateString(value, field) {

        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new Error(
                `Invalid transaction ${field}`
            );
        }

        return value;
    }

    toAmount(value, field) {

        try {

            if (
                typeof value !== "bigint" &&
                typeof value !== "string" &&
                typeof value !== "number"
            ) {
                throw new Error();
            }

            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error();
            }

            const input = String(value);

            if (!/^\d+$/.test(input)) {
                throw new Error();
            }

            return BigInt(input);

        } catch (error) {

            throw new Error(
                `Invalid transaction ${field}`
            );
        }
    }

    validateTimestamp(value) {

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error(
                "Invalid transaction timestamp"
            );
        }

        return value;
    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(tx, block = null) {

        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            throw new Error(
                "Invalid transaction"
            );
        }

        const hash =
            this.validateString(
                tx.hash,
                "hash"
            );

        const from =
            tx.from === null ||
            tx.from === undefined
                ? null
                : this.validateString(
                    tx.from,
                    "sender"
                );

        const to =
            tx.to === null ||
            tx.to === undefined
                ? null
                : this.validateString(
                    tx.to,
                    "receiver"
                );

        const amount =
            this.toAmount(
                tx.amount ?? 0,
                "amount"
            );

        const fee =
            this.toAmount(
                tx.fee ?? 0,
                "fee"
            );

        const timestamp =
            this.validateTimestamp(
                tx.timestamp ?? Date.now()
            );

        const status =
            tx.status ??
            (block ? "CONFIRMED" : "PENDING");

        const allowedStatuses = [
            "PENDING",
            "CONFIRMED",
            "FAILED"
        ];

        if (!allowedStatuses.includes(status)) {
            throw new Error(
                "Invalid transaction status"
            );
        }

        let blockHeight = null;
        let blockHash = null;
        let validator = null;

        if (block) {

            if (
                typeof block !== "object" ||
                Array.isArray(block)
            ) {
                throw new Error(
                    "Invalid transaction block"
                );
            }

            if (
                !Number.isSafeInteger(block.height) ||
                block.height < 1
            ) {
                throw new Error(
                    "Invalid block height"
                );
            }

            blockHeight = block.height;

            blockHash =
                this.validateString(
                    block.hash,
                    "block hash"
                );

            validator =
                block.validator ?? null;

        }

        return {

            hash,
            from,
            to,

            amount:
                amount.toString(),

            fee:
                fee.toString(),

            nonce:
                tx.nonce ?? null,

            type:
                tx.type || "TRANSFER",

            status,

            timestamp,

            signature:
                tx.signature ?? null,

            memo:
                tx.memo ?? "",

            blockHeight,
            blockHash,
            validator
        };
    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    async index(tx, block = null) {

        const record =
            this.normalize(tx, block);

        const previous =
            this.byHash.get(record.hash);

        /*
         * Persist before modifying memory.
         */

        await this.persist(record);

        /*
         * Remove old index references when
         * replacing an existing transaction.
         */

        if (previous) {
            this.removeFromIndexes(previous);
        }

        this.byHash.set(
            record.hash,
            record
        );

        this.addToIndexes(record);

        this.rebuildMetrics();

        this.updateLatest();

        return true;
    }

    /*
    ==========================================
    ADD INDEX REFERENCES
    ==========================================
    */

    addToIndexes(tx) {

        this.indexBlock(tx);

        this.indexAddresses(tx);

        this.indexStatus(tx);

    }

    /*
    ==========================================
    REMOVE INDEX REFERENCES
    ==========================================
    */

    removeFromIndexes(tx) {

        this.removeBlockIndex(tx);

        this.removeAddressIndex(tx);

        this.removeStatusIndex(tx);

    }

    /*
    ==========================================
    BLOCK INDEX
    ==========================================
    */

    indexBlock(tx) {

        if (tx.blockHeight === null) {
            return;
        }

        let hashes =
            this.byBlock.get(tx.blockHeight);

        if (!hashes) {

            hashes = new Set();

            this.byBlock.set(
                tx.blockHeight,
                hashes
            );
        }

        hashes.add(tx.hash);
    }

    removeBlockIndex(tx) {

        if (tx.blockHeight === null) {
            return;
        }

        const hashes =
            this.byBlock.get(tx.blockHeight);

        if (!hashes) {
            return;
        }

        hashes.delete(tx.hash);

        if (hashes.size === 0) {
            this.byBlock.delete(tx.blockHeight);
        }
    }

    /*
    ==========================================
    ADDRESS INDEX
    ==========================================
    */

    indexAddresses(tx) {

        const addresses = new Set([
            tx.from,
            tx.to
        ]);

        for (const address of addresses) {

            if (!address) {
                continue;
            }

            let hashes =
                this.byAddress.get(address);

            if (!hashes) {

                hashes = new Set();

                this.byAddress.set(
                    address,
                    hashes
                );
            }

            hashes.add(tx.hash);
        }
    }

    removeAddressIndex(tx) {

        const addresses = new Set([
            tx.from,
            tx.to
        ]);

        for (const address of addresses) {

            if (!address) {
                continue;
            }

            const hashes =
                this.byAddress.get(address);

            if (!hashes) {
                continue;
            }

            hashes.delete(tx.hash);

            if (hashes.size === 0) {
                this.byAddress.delete(address);
            }
        }
    }

    /*
    ==========================================
    STATUS INDEX
    ==========================================
    */

    indexStatus(tx) {

        let hashes =
            this.byStatus.get(tx.status);

        if (!hashes) {

            hashes = new Set();

            this.byStatus.set(
                tx.status,
                hashes
            );
        }

        hashes.add(tx.hash);

        if (tx.status === "PENDING") {

            this.pending.set(
                tx.hash,
                tx
            );

        } else {

            this.pending.delete(tx.hash);
        }
    }

    removeStatusIndex(tx) {

        const hashes =
            this.byStatus.get(tx.status);

        if (hashes) {

            hashes.delete(tx.hash);

            if (hashes.size === 0) {
                this.byStatus.delete(tx.status);
            }
        }

        this.pending.delete(tx.hash);
    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    updateLatest() {

        const configuredLimit =
            this.config?.INDEXER?.LATEST_TRANSACTIONS;

        const limit =
            configuredLimit === undefined
                ? 100
                : configuredLimit;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new Error(
                "Invalid LATEST_TRANSACTIONS configuration"
            );
        }

        this.latest = Array.from(
            this.byHash.values()
        )
        .sort((a, b) => {

            if (b.timestamp !== a.timestamp) {
                return b.timestamp - a.timestamp;
            }

            return a.hash.localeCompare(b.hash);
        })
        .slice(0, limit);
    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    rebuildMetrics() {

        const metrics = {
            indexed: this.byHash.size,
            pending: 0,
            confirmed: 0,
            failed: 0,
            totalFees: 0n,
            totalAmount: 0n
        };

        for (const tx of this.byHash.values()) {

            metrics.totalFees +=
                BigInt(tx.fee);

            metrics.totalAmount +=
                BigInt(tx.amount);

            switch (tx.status) {

                case "PENDING":
                    metrics.pending++;
                    break;

                case "CONFIRMED":
                    metrics.confirmed++;
                    break;

                case "FAILED":
                    metrics.failed++;
                    break;
            }
        }

        this.metrics = metrics;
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

        await this.storage.set(
            `tx:${tx.hash}`,
            this.clone(tx)
        );

        return true;
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(hash) {

        const tx =
            this.byHash.get(hash);

        return tx
            ? this.clone(tx)
            : null;
    }

    exists(hash) {

        return this.byHash.has(hash);
    }

    /*
    ==========================================
    BLOCK TRANSACTIONS
    ==========================================
    */

    blockTransactions(height) {

        const hashes =
            this.byBlock.get(height) ||
            new Set();

        return Array.from(hashes)
            .map(hash => this.get(hash))
            .filter(Boolean);
    }

    /*
    ==========================================
    ADDRESS TRANSACTIONS
    ==========================================
    */

    addressTransactions(address, limit = 100) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new Error(
                "Invalid address transaction limit"
            );
        }

        const hashes =
            this.byAddress.get(address) ||
            new Set();

        return Array.from(hashes)

            .map(hash =>
                this.byHash.get(hash)
            )

            .filter(Boolean)

            .sort((a, b) =>
                b.timestamp - a.timestamp
            )

            .slice(0, limit)

            .map(tx =>
                this.clone(tx)
            );
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    transactionsByStatus(status) {

        const hashes =
            this.byStatus.get(status) ||
            new Set();

        return Array.from(hashes)
            .map(hash => this.get(hash))
            .filter(Boolean);
    }

    pendingTransactions() {

        return Array.from(
            this.pending.values()
        ).map(tx =>
            this.clone(tx)
        );
    }

    /*
    ==========================================
    LATEST TRANSACTIONS
    ==========================================
    */

    latestTransactions(limit = 20) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new Error(
                "Invalid latest transaction limit"
            );
        }

        return this.latest
            .slice(0, limit)
            .map(tx => this.clone(tx));
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        const value =
            String(keyword ?? "")
                .trim()
                .toLowerCase();

        if (!value) {
            return [];
        }

        return Array.from(
            this.byHash.values()
        )
        .filter(tx => {

            return (
                tx.hash.toLowerCase().includes(value) ||

                tx.from?.toLowerCase().includes(value) ||

                tx.to?.toLowerCase().includes(value)
            );
        })
        .map(tx =>
            this.clone(tx)
        );
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(hash) {

        const tx =
            this.byHash.get(hash);

        if (!tx) {
            return false;
        }

        this.removeFromIndexes(tx);

        this.byHash.delete(hash);

        this.rebuildMetrics();

        this.updateLatest();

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

        await this.cache.set(
            "transactions.latest",
            this.latestTransactions(100)
        );

        await this.cache.set(
            "transactions.pending",
            this.pendingTransactions()
        );

        await this.cache.set(
            "transactions.statistics",
            this.statistics()
        );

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
            typeof tx !== "object"
        ) {
            throw new Error(
                "Invalid transaction hash input"
            );
        }

        return crypto
            .createHash("sha256")
            .update(JSON.stringify(tx))
            .digest("hex");
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            indexed: this.metrics.indexed,

            pending: this.metrics.pending,

            confirmed: this.metrics.confirmed,

            failed: this.metrics.failed,

            totalFees:
                this.metrics.totalFees.toString(),

            totalTransferred:
                this.metrics.totalAmount.toString(),

            addresses: this.byAddress.size,

            indexedBlocks: this.byBlock.size
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            indexed: this.metrics.indexed,

            pending: this.metrics.pending,

            latest: this.latest.length,

            timestamp: Date.now()
        };
    }
}

module.exports = TransactionsIndex;
