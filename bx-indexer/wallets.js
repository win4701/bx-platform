
"use strict";

/*
====================================================
BXS NETWORK
WALLET INDEX ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Wallet indexing
- Balance tracking
- Transaction history
- Received and sent amounts
- Fee tracking
- Nonce tracking
- Rich list
- Persistence and cache

Note:
This module indexes wallet data.
It does NOT verify transaction signatures,
consensus finality, or blockchain execution.
====================================================
*/

class WalletsIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.wallets = new Map();

        this.richList = [];

        // Tracks transactions already applied to each wallet.
        this.appliedTransactions = new Map();

        this.locks = new Map();

        this.destroyed = false;

        this.metrics = {
            indexed: 0,
            active: 0,
            totalBalance: 0n,
            totalReceived: 0n,
            totalSent: 0n
        };

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    assertActive() {

        if (this.destroyed) {
            throw new Error(
                "WalletsIndex has been destroyed"
            );
        }

    }

    validateAddress(address) {

        if (
            typeof address !== "string" ||
            !address.trim()
        ) {
            throw new TypeError(
                "Invalid wallet address"
            );
        }

        return address.trim();

    }

    toAmount(value, field = "amount") {

        try {

            if (
                typeof value === "number" &&
                !Number.isSafeInteger(value)
            ) {
                throw new Error(
                    "Unsafe numeric amount"
                );
            }

            if (
                typeof value !== "string" &&
                typeof value !== "number" &&
                typeof value !== "bigint"
            ) {
                throw new Error(
                    "Unsupported amount type"
                );
            }

            const input = String(value);

            if (!/^\d+$/.test(input)) {
                throw new Error(
                    "Amount must be a non-negative integer"
                );
            }

            return BigInt(input).toString();

        } catch (error) {

            throw new TypeError(
                `Invalid ${field}: ${error.message}`
            );

        }

    }

    clone(value) {

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        if (
            value === null ||
            typeof value !== "object"
        ) {
            return value;
        }

        if (Array.isArray(value)) {
            return value.map(
                item => this.clone(item)
            );
        }

        const result = {};

        for (const [key, item] of Object.entries(value)) {
            result[key] = this.clone(item);
        }

        return result;

    }

    /*
    ==========================================
    CONCURRENCY
    ==========================================
    */

    async withLock(key, operation) {

        const previous =
            this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {

            this.assertActive();

            return await operation();

        } finally {

            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }

        }

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    createWallet(address) {

        address = this.validateAddress(address);

        const now = Date.now();

        return {

            address,

            balance: "0",

            received: "0",

            sent: "0",

            fees: "0",

            nonce: 0,

            transactions: [],

            firstSeen: now,

            updatedAt: now,

            lastTransaction: null

        };

    }

    /*
    ==========================================
    TRANSACTION VALIDATION
    ==========================================
    */

    normalizeTransaction(tx) {

        if (
            !tx ||
            typeof tx !== "object"
        ) {
            throw new TypeError(
                "Invalid transaction"
            );
        }

        if (
            typeof tx.hash !== "string" ||
            !tx.hash.trim()
        ) {
            throw new TypeError(
                "Transaction hash is required"
            );
        }

        const normalized = {

            hash: tx.hash.trim(),

            from:
                tx.from == null
                    ? null
                    : this.validateAddress(tx.from),

            to:
                tx.to == null
                    ? null
                    : this.validateAddress(tx.to),

            amount:
                this.toAmount(
                    tx.amount ?? 0,
                    "transaction amount"
                ),

            fee:
                this.toAmount(
                    tx.fee ?? 0,
                    "transaction fee"
                )

        };

        if (
            normalized.from === null &&
            normalized.to === null
        ) {
            throw new TypeError(
                "Transaction must have a sender or recipient"
            );
        }

        return normalized;

    }

    /*
    ==========================================
    APPLY TRANSACTION
    ==========================================
    */

    applyTransaction(wallet, tx) {

        const amount = BigInt(tx.amount);
        const fee = BigInt(tx.fee);

        const isRecipient =
            wallet.address === tx.to;

        const isSender =
            wallet.address === tx.from;

        if (!isRecipient && !isSender) {
            return false;
        }

        if (isRecipient) {

            wallet.balance = (
                BigInt(wallet.balance) + amount
            ).toString();

            wallet.received = (
                BigInt(wallet.received) + amount
            ).toString();

        }

        if (isSender) {

            const debit = amount + fee;

            const currentBalance =
                BigInt(wallet.balance);

            if (currentBalance < debit) {
                throw new Error(
                    `Insufficient indexed balance for wallet ${wallet.address}`
                );
            }

            wallet.balance = (
                currentBalance - debit
            ).toString();

            wallet.sent = (
                BigInt(wallet.sent) + amount
            ).toString();

            wallet.fees = (
                BigInt(wallet.fees) + fee
            ).toString();

            if (
                wallet.nonce >= Number.MAX_SAFE_INTEGER
            ) {
                throw new RangeError(
                    "Wallet nonce overflow"
                );
            }

            wallet.nonce++;

        }

        wallet.transactions.push(tx.hash);

        wallet.lastTransaction = tx.hash;

        wallet.updatedAt = Date.now();

        return true;

    }

    /*
    ==========================================
    INDEX
    ==========================================
    */

    async index(address, tx = null) {

        this.assertActive();

        address = this.validateAddress(address);

        const normalizedTx = tx
            ? this.normalizeTransaction(tx)
            : null;

        if (
            normalizedTx &&
            normalizedTx.from !== address &&
            normalizedTx.to !== address
        ) {
            throw new Error(
                "Transaction does not belong to this wallet"
            );
        }

        return this.withLock(
            address,
            async () => {

                const existing =
                    this.wallets.get(address);

                const wallet = existing
                    ? this.clone(existing)
                    : this.createWallet(address);

                const applied =
                    this.appliedTransactions.get(address) ||
                    new Set();

                const nextApplied = new Set(applied);

                if (
                    normalizedTx &&
                    !nextApplied.has(normalizedTx.hash)
                ) {

                    this.applyTransaction(
                        wallet,
                        normalizedTx
                    );

                    nextApplied.add(
                        normalizedTx.hash
                    );

                }

                wallet.updatedAt = Date.now();

                // Persist first, then update memory.
                await this.persist(wallet);

                this.wallets.set(
                    address,
                    wallet
                );

                this.appliedTransactions.set(
                    address,
                    nextApplied
                );

                this.recalculate();

                return this.clone(wallet);

            }
        );

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(address) {

        this.assertActive();

        if (typeof address !== "string") {
            return null;
        }

        const wallet =
            this.wallets.get(address);

        return wallet
            ? this.clone(wallet)
            : null;

    }

    exists(address) {

        this.assertActive();

        return this.wallets.has(address);

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(address) {

        const wallet = this.get(address);

        return wallet
            ? wallet.balance
            : "0";

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    history(address, limit = 100) {

        this.assertActive();

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                "Invalid history limit"
            );
        }

        const wallet = this.get(address);

        if (!wallet || limit === 0) {
            return [];
        }

        return wallet.transactions
            .slice(-limit)
            .reverse();

    }

    /*
    ==========================================
    RICH LIST
    ==========================================
    */

    async updateRichList() {

        this.assertActive();

        this.richList = Array.from(
            this.wallets.values()
        )
        .sort((a, b) => {

            const balanceA = BigInt(a.balance);
            const balanceB = BigInt(b.balance);

            if (balanceA > balanceB) return -1;
            if (balanceA < balanceB) return 1;

            return a.address.localeCompare(
                b.address
            );

        })
        .slice(0, 100);

        return this.richest(100);

    }

    richest(limit = 100) {

        this.assertActive();

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                "Invalid rich list limit"
            );
        }

        return this.clone(
            this.richList.slice(0, limit)
        );

    }

    /*
    ==========================================
    ACTIVE WALLETS
    ==========================================
    */

    activeWallets() {

        this.assertActive();

        return this.clone(
            Array.from(this.wallets.values())
                .filter(
                    wallet =>
                        wallet.transactions.length > 0
                )
        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(wallet) {

        if (!this.storage) {
            return false;
        }

        if (
            typeof this.storage.set !== "function"
        ) {
            throw new TypeError(
                "Storage adapter must implement set()"
            );
        }

        await this.storage.set(
            `wallet:${wallet.address}`,
            this.clone(wallet)
        );

        return true;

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

        if (
            typeof this.cache.set !== "function"
        ) {
            throw new TypeError(
                "Cache adapter must implement set()"
            );
        }

        await this.updateRichList();

        await this.cache.set(
            "wallets.richlist",
            this.richest()
        );

        await this.cache.set(
            "wallets.count",
            this.wallets.size
        );

        await this.cache.set(
            "wallets.statistics",
            this.statistics()
        );

        return true;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        this.assertActive();

        if (typeof keyword !== "string") {
            throw new TypeError(
                "Search keyword must be a string"
            );
        }

        const term = keyword
            .trim()
            .toLowerCase();

        if (!term) {
            return [];
        }

        return this.clone(
            Array.from(this.wallets.values())
                .filter(wallet =>
                    wallet.address
                        .toLowerCase()
                        .includes(term)
                )
        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(address) {

        this.assertActive();

        address = this.validateAddress(address);

        const removed =
            this.wallets.delete(address);

        if (!removed) {
            return false;
        }

        this.appliedTransactions.delete(address);

        this.recalculate();

        return true;

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    recalculate() {

        let totalBalance = 0n;
        let totalReceived = 0n;
        let totalSent = 0n;

        let active = 0;

        for (const wallet of this.wallets.values()) {

            totalBalance += BigInt(wallet.balance);

            totalReceived += BigInt(wallet.received);

            totalSent += BigInt(wallet.sent);

            if (wallet.transactions.length > 0) {
                active++;
            }

        }

        this.metrics = {

            indexed: this.wallets.size,

            active,

            totalBalance,

            totalReceived,

            totalSent

        };

        this.richList = Array.from(
            this.wallets.values()
        )
        .sort((a, b) => {

            const balanceA = BigInt(a.balance);
            const balanceB = BigInt(b.balance);

            if (balanceA > balanceB) return -1;
            if (balanceA < balanceB) return 1;

            return a.address.localeCompare(
                b.address
            );

        })
        .slice(0, 100);

        return this.metrics;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this.assertActive();

        this.recalculate();

        return {

            wallets:
                this.wallets.size,

            active:
                this.metrics.active,

            richList:
                this.richList.length,

            totalBalance:
                this.metrics.totalBalance.toString(),

            totalReceived:
                this.metrics.totalReceived.toString(),

            totalSent:
                this.metrics.totalSent.toString()

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        this.assertActive();

        this.recalculate();

        return {

            online: true,

            wallets:
                this.wallets.size,

            active:
                this.metrics.active,

            timestamp: Date.now()

        };

    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {

        if (this.destroyed) {
            return false;
        }

        while (this.locks.size > 0) {

            await Promise.all(
                Array.from(this.locks.values())
            );

        }

        this.wallets.clear();
        this.richList = [];

        this.appliedTransactions.clear();
        this.locks.clear();

        this.recalculate();

        this.destroyed = true;

        return true;

    }

}

module.exports = WalletsIndex;
