"use strict";

/*
====================================================
BXS NETWORK
BRIDGE INDEX ENGINE
Version: 3.0.0
====================================================
*/

class BridgeIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.transfers =
            new Map();

        this.chains =
            new Map();

        this.validators =
            new Map();

        this.liquidity =
            new Map();

        this.metrics = {

            transfers: 0,

            completed: 0,

            pending: 0,

            failed: 0,

            liquidity: 0n,

            volume: 0n

        };

    }

    /*
    ==========================================
    CHAINS
    ==========================================
    */

    async indexChain(chain) {

        if (!chain?.id) {

            return false;

        }

        const record = {

            id:
                chain.id,

            name:
                chain.name,

            symbol:
                chain.symbol,

            protocol:
                chain.protocol,

            status:
                chain.status ||
                "ONLINE",

            confirmations:
                chain.confirmations ||
                0,

            lastBlock:
                chain.lastBlock ||
                0,

            updatedAt:
                Date.now()

        };

        this.chains.set(
            record.id,
            record
        );

        await this.persist(
            "chain",
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async indexTransfer(
        transfer
    ) {

        if (!transfer?.id) {

            return false;

        }

        const record = {

            id:
                transfer.id,

            hash:
                transfer.hash,

            sourceChain:
                transfer.sourceChain,

            destinationChain:
                transfer.destinationChain,

            sender:
                transfer.sender,

            recipient:
                transfer.recipient,

            token:
                transfer.token,

            amount:
                String(
                    transfer.amount
                ),

            fee:
                String(
                    transfer.fee || 0
                ),

            status:
                transfer.status ||
                "PENDING",

            confirmations:
                transfer.confirmations ||
                0,

            timestamp:
                transfer.timestamp ||
                Date.now()

        };

        this.transfers.set(
            record.id,
            record
        );

        await this.persist(
            "transfer",
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async indexValidator(
        validator
    ) {

        if (!validator?.address) {

            return false;

        }

        const record = {

            address:
                validator.address,

            name:
                validator.name,

            status:
                validator.status ||
                "ACTIVE",

            signatures:
                validator.signatures ||
                0,

            uptime:
                validator.uptime ||
                100,

            updatedAt:
                Date.now()

        };

        this.validators.set(
            record.address,
            record
        );

        await this.persist(
            "validator",
            record.address,
            record
        );

        return record;

    }

    /*
    ==========================================
    LIQUIDITY
    ==========================================
    */

    async indexLiquidity(
        pool
    ) {

        if (!pool?.id) {

            return false;

        }

        const record = {

            id:
                pool.id,

            token:
                pool.token,

            chain:
                pool.chain,

            balance:
                String(
                    pool.balance || 0
                ),

            locked:
                String(
                    pool.locked || 0
                ),

            available:
                String(
                    pool.available || 0
                ),

            updatedAt:
                Date.now()

        };

        this.liquidity.set(
            record.id,
            record
        );

        await this.persist(
            "liquidity",
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    LOOKUPS
    ==========================================
    */

    transfer(id) {

        return this.transfers.get(
            id
        ) || null;

    }

    chain(id) {

        return this.chains.get(
            id
        ) || null;

    }

    validator(address) {

        return this.validators.get(
            address
        ) || null;

    }

    liquidityPool(id) {

        return this.liquidity.get(
            id
        ) || null;

    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    transfersList() {

        return Array.from(
            this.transfers.values()
        );

    }

    chainsList() {

        return Array.from(
            this.chains.values()
        );

    }

    validatorsList() {

        return Array.from(
            this.validators.values()
        );

    }

    liquidityList() {

        return Array.from(
            this.liquidity.values()
        );

    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    pendingTransfers() {

        return this.transfersList()

            .filter(

                tx =>

                    tx.status ===
                    "PENDING"

            );

    }

    completedTransfers() {

        return this.transfersList()

            .filter(

                tx =>

                    tx.status ===
                    "COMPLETED"

            );

    }

    failedTransfers() {

        return this.transfersList()

            .filter(

                tx =>

                    tx.status ===
                    "FAILED"

            );

    }

    onlineChains() {

        return this.chainsList()

            .filter(

                chain =>

                    chain.status ===
                    "ONLINE"

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.transfersList()

            .filter(

                tx =>

                    tx.hash
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    tx.sender
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    tx.recipient
                        ?.toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        type,
        id,
        value
    ) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `bridge:${type}:${id}`,

            value

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;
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

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    calculate() {

        let liquidity = 0n;

        let volume = 0n;

        let completed = 0;

        let pending = 0;

        let failed = 0;

        for (

            const pool

            of

            this.liquidity.values()

        ) {

            liquidity +=

                BigInt(
                    pool.balance
                );

        }

        for (

            const tx

            of

            this.transfers.values()

        ) {

            volume +=

                BigInt(
                    tx.amount
                );

            switch (

                tx.status

            ) {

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

        this.metrics.transfers =
            this.transfers.size;

        this.metrics.completed =
            completed;

        this.metrics.pending =
            pending;

        this.metrics.failed =
            failed;

        this.metrics.volume =
            volume;

        this.metrics.liquidity =
            liquidity;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this.calculate();

        return {

            chains:
                this.chains.size,

            validators:
                this.validators.size,

            transfers:
                this.metrics.transfers,

            completed:
                this.metrics.completed,

            pending:
                this.metrics.pending,

            failed:
                this.metrics.failed,

            liquidity:
                this.metrics
                    .liquidity
                    .toString(),

            volume:
                this.metrics
                    .volume
                    .toString()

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

            chains:
                this.chains.size,

            transfers:
                this.transfers.size,

            pending:
                this.metrics.pending,

            timestamp:
                Date.now()

        };

    }

}

module.exports = BridgeIndex;
