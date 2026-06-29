"use strict";

/*
====================================================
BXS NETWORK
BRIDGE TRANSFERS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Transfers {

    constructor(options = {}) {

        this.adapters =
            options.adapters;

        this.assets =
            options.assets;

        this.validators =
            options.validators;

        this.proof =
            options.proof;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.transfers =
            new Map();

        this.metrics = {

            total: 0,

            deposits: 0,

            withdrawals: 0,

            completed: 0,

            failed: 0

        };

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(request) {

        const {

            from,

            to,

            asset,

            amount,

            sender,

            recipient

        } = request;

        const adapter =

            this.adapters?.get(from);

        if (!adapter) {

            throw new Error(
                "SOURCE_NETWORK_NOT_FOUND"
            );

        }

        const id =
            crypto.randomUUID();

        const transfer = {

            id,

            from,

            to,

            asset,

            amount,

            sender,

            recipient,

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        this.transfers.set(
            id,
            transfer
        );

        this.metrics.total++;

        try {

            const tx =

                await adapter.transfer(

                    transfer

                );

            transfer.sourceTx =
                tx;

            transfer.status =
                "PROCESSING";

            await this.persist();

            return transfer;

        }

        catch (error) {

            transfer.status =
                "FAILED";

            transfer.error =
                error.message;

            this.metrics.failed++;

            throw error;

        }

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(request) {

        const transfer =

            await this.transfer(
                request
            );

        transfer.type =
            "DEPOSIT";

        this.metrics.deposits++;

        return transfer;

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(request) {

        const transfer =

            await this.transfer(
                request
            );

        transfer.type =
            "WITHDRAW";

        this.metrics.withdrawals++;

        return transfer;

    }

    /*
    ==========================================
    COMPLETE
    ==========================================
    */

    async complete(

        id,

        destinationTx

    ) {

        const transfer =
            this.get(id);

        if (!transfer) {

            return null;

        }

        transfer.destinationTx =
            destinationTx;

        transfer.status =
            "COMPLETED";

        transfer.completedAt =
            Date.now();

        this.metrics.completed++;

        await this.persist();

        return transfer;

    }

    /*
    ==========================================
    FAIL
    ==========================================
    */

    async fail(

        id,

        reason

    ) {

        const transfer =
            this.get(id);

        if (!transfer) {

            return null;

        }

        transfer.status =
            "FAILED";

        transfer.reason =
            reason;

        transfer.failedAt =
            Date.now();

        this.metrics.failed++;

        await this.persist();

        return transfer;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const transfer =
            this.get(id);

        if (!transfer) {

            return false;

        }

        return this.proof
            ?.verify?.(
                transfer
            ) || false;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.transfers.get(id)

            || null;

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

        return Array.from(

            this.transfers.values()

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {

        return this.list()

            .filter(

                tx =>

                    tx.status ===

                    "PENDING"

            );

    }

    /*
    ==========================================
    COMPLETED
    ==========================================
    */

    completed() {

        return this.list()

            .filter(

                tx =>

                    tx.status ===

                    "COMPLETED"

            );

    }

    /*
    ==========================================
    FAILED
    ==========================================
    */

    failed() {

        return this.list()

            .filter(

                tx =>

                    tx.status ===

                    "FAILED"

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            String(keyword)
                .toLowerCase();

        return this.list()

            .filter(

                tx =>

                    tx.id
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    tx.sender
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    tx.recipient
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    tx.asset
                        ?.toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "bridge.transfers",

            this.list()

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

            "bridge.transfers",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.metrics.total,

            pending:
                this.pending().length,

            completed:
                this.metrics.completed,

            failed:
                this.metrics.failed,

            deposits:
                this.metrics.deposits,

            withdrawals:
                this.metrics.withdrawals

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

            service:
                "bridge-transfers",

            transfers:
                this.transfers.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Transfers;
