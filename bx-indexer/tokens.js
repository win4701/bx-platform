"use strict";

/*
====================================================
BXS NETWORK
TOKEN INDEX ENGINE
Version: 3.0.0
====================================================
*/

class TokensIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.tokens =
            new Map();

        this.holders =
            new Map();

        this.transfers =
            new Map();

        this.bySymbol =
            new Map();

        this.byOwner =
            new Map();

        this.metrics = {

            indexed: 0,

            holders: 0,

            transfers: 0,

            totalSupply: 0n

        };

    }

    /*
    ==========================================
    INDEX TOKEN
    ==========================================
    */

    async index(token) {

        if (!token?.address) {

            return false;

        }

        const record = {

            address:
                token.address,

            name:
                token.name,

            symbol:
                token.symbol,

            decimals:
                token.decimals,

            owner:
                token.owner,

            totalSupply:
                String(
                    token.totalSupply || 0
                ),

            circulatingSupply:
                String(
                    token.circulatingSupply ||
                    token.totalSupply ||
                    0
                ),

            holders:
                0,

            transfers:
                0,

            createdBlock:
                token.createdBlock || 0,

            createdAt:
                token.createdAt || Date.now(),

            metadata:
                token.metadata || {}

        };

        this.tokens.set(
            record.address,
            record
        );

        this.bySymbol.set(
            record.symbol,
            record.address
        );

        if (record.owner) {

            this.byOwner.set(
                record.owner,
                record.address
            );

        }

        this.metrics.indexed++;

        this.metrics.totalSupply +=
            BigInt(record.totalSupply);

        await this.persistToken(
            record
        );

        return record;

    }

    /*
    ==========================================
    HOLDER
    ==========================================
    */

    async updateHolder(

        token,

        address,

        balance

    ) {

        const key =
            `${token}:${address}`;

        this.holders.set(

            key,

            {

                token,

                address,

                balance:
                    String(balance),

                updatedAt:
                    Date.now()

            }

        );

        const tokenInfo =
            this.tokens.get(token);

        if (tokenInfo) {

            tokenInfo.holders =
                this.countHolders(
                    token
                );

        }

        this.metrics.holders =
            this.holders.size;

        return true;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async indexTransfer(
        transfer
    ) {

        this.transfers.set(

            transfer.hash,

            {

                hash:
                    transfer.hash,

                token:
                    transfer.token,

                from:
                    transfer.from,

                to:
                    transfer.to,

                amount:
                    String(
                        transfer.amount
                    ),

                block:
                    transfer.block,

                timestamp:

                    transfer.timestamp ||
                    Date.now()

            }

        );

        const token =
            this.tokens.get(
                transfer.token
            );

        if (token) {

            token.transfers++;

        }

        this.metrics.transfers++;

        return true;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(address) {

        return this.tokens.get(
            address
        ) || null;

    }

    getBySymbol(symbol) {

        const address =

            this.bySymbol.get(
                symbol
            );

        return address

            ? this.get(address)

            : null;

    }

    /*
    ==========================================
    HOLDERS
    ==========================================
    */

    holder(
        token,
        address
    ) {

        return this.holders.get(

            `${token}:${address}`

        ) || null;

    }

    holdersList(
        token
    ) {

        return Array.from(

            this.holders.values()

        )

        .filter(

            holder =>

                holder.token === token

        )

        .sort(

            (a, b) =>

                BigInt(
                    b.balance
                ) >

                BigInt(
                    a.balance
                )

                    ? 1

                    : -1

        );

    }

    countHolders(
        token
    ) {

        return this.holdersList(
            token
        ).length;

    }

    /*
    ==========================================
    TRANSFERS
    ==========================================
    */

    transfersList(
        token,
        limit = 100
    ) {

        return Array.from(

            this.transfers.values()

        )

        .filter(

            tx =>

                tx.token === token

        )

        .slice(-limit)

        .reverse();

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        keyword =
            keyword.toLowerCase();

        return Array.from(

            this.tokens.values()

        )

        .filter(

            token =>

                token.address
                    .toLowerCase()
                    .includes(keyword)

                ||

                token.symbol
                    .toLowerCase()
                    .includes(keyword)

                ||

                token.name
                    .toLowerCase()
                    .includes(keyword)

        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persistToken(
        token
    ) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `token:${token.address}`,

            token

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

            "tokens.list",

            this.list()

        );

        await this.cache.set(

            "tokens.stats",

            this.statistics()

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.tokens.values()

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(
        address
    ) {

        return this.tokens.delete(
            address
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            tokens:
                this.tokens.size,

            holders:
                this.holders.size,

            transfers:
                this.transfers.size,

            totalSupply:
                this.metrics
                    .totalSupply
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

            indexedTokens:
                this.tokens.size,

            holders:
                this.holders.size,

            transfers:
                this.transfers.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = TokensIndex;
