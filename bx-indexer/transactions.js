"use strict";

/*
====================================================
BXS NETWORK
TRANSACTION INDEX ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class TransactionsIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.byHash =
            new Map();

        this.byBlock =
            new Map();

        this.byAddress =
            new Map();

        this.byStatus =
            new Map();

        this.pending =
            new Map();

        this.latest =
            [];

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
    INDEX
    ==========================================
    */

    async index(
        tx,
        block = null
    ) {

        const record =
            this.normalize(
                tx,
                block
            );

        this.byHash.set(
            record.hash,
            record
        );

        await this.indexBlock(
            record
        );

        await this.indexAddresses(
            record
        );

        await this.indexStatus(
            record
        );

        await this.updateLatest(
            record
        );

        await this.updateMetrics(
            record
        );

        await this.persist(
            record
        );

        return true;

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalize(
        tx,
        block
    ) {

        return {

            hash:
                tx.hash,

            from:
                tx.from,

            to:
                tx.to,

            amount:
                String(
                    tx.amount || 0
                ),

            fee:
                String(
                    tx.fee || 0
                ),

            nonce:
                tx.nonce,

            type:
                tx.type || "TRANSFER",

            status:

                tx.status ||

                (
                    block
                        ? "CONFIRMED"
                        : "PENDING"
                ),

            timestamp:

                tx.timestamp ||
                Date.now(),

            signature:
                tx.signature,

            memo:
                tx.memo || "",

            blockHeight:

                block
                    ? block.height
                    : null,

            blockHash:

                block
                    ? block.hash
                    : null,

            validator:

                block
                    ? block.validator
                    : null

        };

    }

    /*
    ==========================================
    BLOCK INDEX
    ==========================================
    */

    async indexBlock(
        tx
    ) {

        if (

            tx.blockHeight === null

        ) {

            return;
        }

        if (

            !this.byBlock.has(
                tx.blockHeight
            )

        ) {

            this.byBlock.set(

                tx.blockHeight,

                []

            );

        }

        this.byBlock
            .get(
                tx.blockHeight
            )
            .push(
                tx.hash
            );

    }

    /*
    ==========================================
    ADDRESS INDEX
    ==========================================
    */

    async indexAddresses(
        tx
    ) {

        for (

            const address of [

                tx.from,

                tx.to

            ]

        ) {

            if (!address) {

                continue;

            }

            if (

                !this.byAddress.has(
                    address
                )

            ) {

                this.byAddress.set(

                    address,

                    []

                );

            }

            this.byAddress
                .get(address)
                .push(
                    tx.hash
                );

        }

    }

    /*
    ==========================================
    STATUS INDEX
    ==========================================
    */

    async indexStatus(
        tx
    ) {

        if (

            !this.byStatus.has(
                tx.status
            )

        ) {

            this.byStatus.set(

                tx.status,

                []

            );

        }

        this.byStatus
            .get(tx.status)
            .push(
                tx.hash
            );

        if (

            tx.status ===
            "PENDING"

        ) {

            this.pending.set(
                tx.hash,
                tx
            );

        }

        else {

            this.pending.delete(
                tx.hash
            );

        }

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    async updateLatest(
        tx
    ) {

        this.latest.unshift(
            tx
        );

        const limit =

            this.config
                ?.INDEXER
                ?.LATEST_TRANSACTIONS ||

            100;

        if (

            this.latest.length >
            limit

        ) {

            this.latest.pop();

        }

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    async updateMetrics(
        tx
    ) {

        this.metrics.indexed++;

        this.metrics.totalFees +=

            BigInt(tx.fee);

        this.metrics.totalAmount +=

            BigInt(
                tx.amount
            );

        switch (

            tx.status

        ) {

            case "PENDING":

                this.metrics.pending++;

                break;

            case "CONFIRMED":

                this.metrics.confirmed++;

                break;

            case "FAILED":

                this.metrics.failed++;

                break;

        }

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        tx
    ) {

        if (
            !this.storage
        ) {

            return;
        }

        await this.storage.set(

            `tx:${tx.hash}`,

            tx

        );

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(
        hash
    ) {

        return this.byHash.get(
            hash
        ) || null;

    }

    exists(
        hash
    ) {

        return this.byHash.has(
            hash
        );

    }

    /*
    ==========================================
    BLOCK TXS
    ==========================================
    */

    blockTransactions(
        height
    ) {

        const hashes =

            this.byBlock.get(
                height
            ) || [];

        return hashes.map(

            hash =>

                this.get(hash)

        );

    }

    /*
    ==========================================
    ADDRESS TXS
    ==========================================
    */

    addressTransactions(

        address,

        limit = 100

    ) {

        const hashes =

            this.byAddress.get(
                address
            ) || [];

        return hashes

            .slice(-limit)

            .reverse()

            .map(

                hash =>

                    this.get(hash)

            );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    transactionsByStatus(
        status
    ) {

        const hashes =

            this.byStatus.get(
                status
            ) || [];

        return hashes.map(

            hash =>

                this.get(hash)

        );

    }

    pendingTransactions() {

        return Array.from(

            this.pending.values()

        );

    }

    latestTransactions(
        limit = 20
    ) {

        return this.latest.slice(
            0,
            limit
        );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        const value =

            String(keyword)
                .toLowerCase();

        return Array.from(

            this.byHash.values()

        ).filter(tx =>

            tx.hash
                .toLowerCase()
                .includes(value)

            ||

            tx.from
                ?.toLowerCase()
                .includes(value)

            ||

            tx.to
                ?.toLowerCase()
                .includes(value)

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        hash
    ) {

        const tx =
            this.get(hash);

        if (!tx) {

            return false;

        }

        this.byHash.delete(
            hash
        );

        this.pending.delete(
            hash
        );

        return true;

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (
            !this.cache
        ) {

            return;
        }

        await this.cache.set(

            "transactions.latest",

            this.latestTransactions(
                100
            )

        );

        await this.cache.set(

            "transactions.pending",

            this.pendingTransactions()

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(
        tx
    ) {

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                JSON.stringify(tx)

            )

            .digest("hex");

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            indexed:
                this.metrics.indexed,

            pending:
                this.pending.size,

            confirmed:
                this.metrics.confirmed,

            failed:
                this.metrics.failed,

            totalFees:
                this.metrics
                    .totalFees
                    .toString(),

            totalTransferred:
                this.metrics
                    .totalAmount
                    .toString(),

            addresses:
                this.byAddress.size,

            indexedBlocks:
                this.byBlock.size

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

            indexed:
                this.metrics.indexed,

            pending:
                this.pending.size,

            latest:
                this.latest.length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = TransactionsIndex;
