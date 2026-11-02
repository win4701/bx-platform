
"use strict";

/*
====================================================
BXS NETWORK
TOKEN INDEX ENGINE
Version: 4.2.0
====================================================
*/

class TokensIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.tokens = new Map();
        this.holders = new Map();
        this.transfers = new Map();

        this.bySymbol = new Map();
        this.byOwner = new Map();

        this.transferIdsByToken = new Map();
        this.holderIdsByToken = new Map();

        this.metrics = {
            indexed: 0,
            holders: 0,
            transfers: 0,
            totalSupply: 0n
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

    validateAddress(address, field = "address") {

        if (
            typeof address !== "string" ||
            !address.trim()
        ) {
            throw new Error(
                `Invalid ${field}`
            );
        }

        return address;
    }

    toAmount(value, field = "amount") {

        let amount;

        try {

            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error();
            }

            if (
                typeof value !== "bigint" &&
                typeof value !== "number" &&
                typeof value !== "string"
            ) {
                throw new Error();
            }

            const input = String(value);

            if (!/^\d+$/.test(input)) {
                throw new Error();
            }

            amount = BigInt(input);

        } catch (error) {

            throw new Error(
                `Invalid ${field}`
            );
        }

        if (amount < 0n) {
            throw new Error(
                `${field} cannot be negative`
            );
        }

        return amount;
    }

    validateDecimals(value) {

        if (
            !Number.isSafeInteger(value) ||
            value < 0 ||
            value > 255
        ) {
            throw new Error(
                "Invalid token decimals"
            );
        }

        return value;
    }

    /*
    ==========================================
    INDEX TOKEN
    ==========================================
    */

    async index(token) {

        if (
            !token ||
            typeof token !== "object" ||
            Array.isArray(token)
        ) {
            throw new Error(
                "Invalid token"
            );
        }

        const address =
            this.validateAddress(token.address);

        if (
            typeof token.name !== "string" ||
            !token.name.trim()
        ) {
            throw new Error(
                "Invalid token name"
            );
        }

        if (
            typeof token.symbol !== "string" ||
            !token.symbol.trim()
        ) {
            throw new Error(
                "Invalid token symbol"
            );
        }

        const decimals =
            this.validateDecimals(token.decimals);

        const totalSupply =
            this.toAmount(
                token.totalSupply ?? 0,
                "totalSupply"
            );

        const circulatingSupply =
            this.toAmount(
                token.circulatingSupply ?? totalSupply,
                "circulatingSupply"
            );

        const owner =
            token.owner === undefined ||
            token.owner === null
                ? null
                : this.validateAddress(
                    token.owner,
                    "owner"
                );

        const metadata =
            token.metadata ?? {};

        if (
            typeof metadata !== "object" ||
            metadata === null ||
            Array.isArray(metadata)
        ) {
            throw new Error(
                "Invalid token metadata"
            );
        }

        const createdBlock =
            token.createdBlock ?? 0;

        if (
            !Number.isSafeInteger(createdBlock) ||
            createdBlock < 0
        ) {
            throw new Error(
                "Invalid token createdBlock"
            );
        }

        const previous =
            this.tokens.get(address);

        const record = {

            address,
            name: token.name,
            symbol: token.symbol,
            decimals,
            owner,

            totalSupply:
                totalSupply.toString(),

            circulatingSupply:
                circulatingSupply.toString(),

            holders:
                previous?.holders ?? 0,

            transfers:
                previous?.transfers ?? 0,

            createdBlock,

            createdAt:
                previous?.createdAt ??
                token.createdAt ??
                Date.now(),

            metadata:
                this.clone(metadata)
        };

        /*
         * Persist before modifying memory.
         */

        if (this.storage) {

            await this.storage.set(
                `token:${address}`,
                this.clone(record)
            );
        }

        /*
         * Remove previous symbol/owner mappings
         * only when they still point to this token.
         */

        if (
            previous &&
            this.bySymbol.get(previous.symbol) === address
        ) {
            this.bySymbol.delete(previous.symbol);
        }

        if (
            previous?.owner &&
            this.byOwner.get(previous.owner) === address
        ) {
            this.byOwner.delete(previous.owner);
        }

        if (previous) {

            this.metrics.totalSupply -=
                BigInt(previous.totalSupply);
        }

        this.tokens.set(address, record);

        this.bySymbol.set(
            record.symbol,
            address
        );

        if (record.owner) {

            this.byOwner.set(
                record.owner,
                address
            );
        }

        this.metrics.totalSupply +=
            totalSupply;

        if (!previous) {
            this.metrics.indexed++;
        }

        return this.clone(record);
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

        this.validateAddress(token, "token");
        this.validateAddress(address, "holder address");

        const tokenInfo =
            this.tokens.get(token);

        if (!tokenInfo) {
            throw new Error(
                "Token not found"
            );
        }

        const amount =
            this.toAmount(
                balance,
                "holder balance"
            );

        const key =
            `${token}:${address}`;

        const record = {

            token,
            address,

            balance:
                amount.toString(),

            updatedAt:
                Date.now()
        };

        if (this.storage) {

            await this.storage.set(
                `token-holder:${key}`,
                this.clone(record)
            );
        }

        this.holders.set(
            key,
            record
        );

        let ids =
            this.holderIdsByToken.get(token);

        if (!ids) {

            ids = new Set();

            this.holderIdsByToken.set(
                token,
                ids
            );
        }

        ids.add(key);

        tokenInfo.holders =
            this.countHolders(token);

        this.metrics.holders =
            this.holders.size;

        return true;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async indexTransfer(transfer) {

        if (
            !transfer ||
            typeof transfer !== "object" ||
            Array.isArray(transfer)
        ) {
            throw new Error(
                "Invalid transfer"
            );
        }

        const hash =
            this.validateAddress(
                transfer.hash,
                "transfer hash"
            );

        const tokenAddress =
            this.validateAddress(
                transfer.token,
                "transfer token"
            );

        const token =
            this.tokens.get(tokenAddress);

        if (!token) {
            throw new Error(
                "Transfer token not found"
            );
        }

        const from =
            this.validateAddress(
                transfer.from,
                "transfer sender"
            );

        const to =
            this.validateAddress(
                transfer.to,
                "transfer receiver"
            );

        const amount =
            this.toAmount(
                transfer.amount,
                "transfer amount"
            );

        const block =
            this.validateHeight(
                transfer.block,
                "transfer block"
            );

        const timestamp =
            transfer.timestamp ?? Date.now();

        if (
            !Number.isSafeInteger(timestamp) ||
            timestamp < 0
        ) {
            throw new Error(
                "Invalid transfer timestamp"
            );
        }

        const previous =
            this.transfers.get(hash);

        const record = {

            hash,
            token: tokenAddress,
            from,
            to,

            amount:
                amount.toString(),

            block,
            timestamp
        };

        if (this.storage) {

            await this.storage.set(
                `token-transfer:${hash}`,
                this.clone(record)
            );
        }

        this.transfers.set(
            hash,
            record
        );

        let ids =
            this.transferIdsByToken.get(tokenAddress);

        if (!ids) {

            ids = new Set();

            this.transferIdsByToken.set(
                tokenAddress,
                ids
            );
        }

        ids.add(hash);

        if (!previous) {
            token.transfers++;
            this.metrics.transfers++;
        }

        return true;
    }

    validateHeight(value, field) {

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error(
                `Invalid ${field}`
            );
        }

        return value;
    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(address) {

        const token =
            this.tokens.get(address);

        return token
            ? this.clone(token)
            : null;
    }

    getBySymbol(symbol) {

        const address =
            this.bySymbol.get(symbol);

        return address
            ? this.get(address)
            : null;
    }

    getByOwner(owner) {

        const address =
            this.byOwner.get(owner);

        return address
            ? this.get(address)
            : null;
    }

    /*
    ==========================================
    HOLDERS
    ==========================================
    */

    holder(token, address) {

        const record =
            this.holders.get(
                `${token}:${address}`
            );

        return record
            ? this.clone(record)
            : null;
    }

    holdersList(token) {

        const ids =
            this.holderIdsByToken.get(token) ||
            new Set();

        return Array.from(ids)

            .map(id =>
                this.holders.get(id)
            )

            .filter(Boolean)

            .sort((a, b) => {

                const left =
                    BigInt(a.balance);

                const right =
                    BigInt(b.balance);

                if (left === right) {
                    return a.address.localeCompare(
                        b.address
                    );
                }

                return left > right ? -1 : 1;
            })

            .map(holder =>
                this.clone(holder)
            );
    }

    countHolders(token) {

        const ids =
            this.holderIdsByToken.get(token);

        if (!ids) {
            return 0;
        }

        let count = 0;

        for (const id of ids) {

            const holder =
                this.holders.get(id);

            if (
                holder &&
                BigInt(holder.balance) > 0n
            ) {
                count++;
            }
        }

        return count;
    }

    /*
    ==========================================
    TRANSFERS
    ==========================================
    */

    transfersList(token, limit = 100) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new Error(
                "Invalid transfer limit"
            );
        }

        const ids =
            this.transferIdsByToken.get(token) ||
            new Set();

        return Array.from(ids)

            .map(id =>
                this.transfers.get(id)
            )

            .filter(Boolean)

            .sort((a, b) => {

                if (b.block !== a.block) {
                    return b.block - a.block;
                }

                return b.timestamp - a.timestamp;
            })

            .slice(0, limit)

            .map(transfer =>
                this.clone(transfer)
            );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        const query =
            String(keyword ?? "")
                .trim()
                .toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(token => {

            return (
                token.address.toLowerCase().includes(query) ||
                token.symbol.toLowerCase().includes(query) ||
                token.name.toLowerCase().includes(query)
            );
        });
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persistToken(token) {

        if (!this.storage) {
            return false;
        }

        await this.storage.set(
            `token:${token.address}`,
            this.clone(token)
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

        await this.cache.set(
            "tokens.list",
            this.list()
        );

        await this.cache.set(
            "tokens.stats",
            this.statistics()
        );

        return true;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(
            this.tokens.values()
        ).map(token =>
            this.clone(token)
        );
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(address) {

        const token =
            this.tokens.get(address);

        if (!token) {
            return false;
        }

        this.tokens.delete(address);

        if (
            this.bySymbol.get(token.symbol) === address
        ) {
            this.bySymbol.delete(token.symbol);
        }

        if (
            token.owner &&
            this.byOwner.get(token.owner) === address
        ) {
            this.byOwner.delete(token.owner);
        }

        this.metrics.totalSupply -=
            BigInt(token.totalSupply);

        const holderIds =
            this.holderIdsByToken.get(address) ||
            new Set();

        for (const id of holderIds) {
            this.holders.delete(id);
        }

        this.holderIdsByToken.delete(address);

        const transferIds =
            this.transferIdsByToken.get(address) ||
            new Set();

        for (const id of transferIds) {
            this.transfers.delete(id);
        }

        this.transferIdsByToken.delete(address);

        this.metrics.holders =
            this.holders.size;

        this.metrics.transfers =
            this.transfers.size;

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            tokens: this.tokens.size,

            holders: this.metrics.holders,

            transfers: this.metrics.transfers,

            totalSupply:
                this.metrics.totalSupply.toString()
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

            indexedTokens: this.tokens.size,

            holders: this.holders.size,

            transfers: this.transfers.size,

            timestamp: Date.now()
        };
    }
}

module.exports = TokensIndex;
