
"use strict";

/*
====================================================
BXS NETWORK
TREASURY INDEX ENGINE
Version: 4.2.0
====================================================

Responsibilities:
- Vault indexing
- Reserve indexing
- Withdrawal indexing
- Multisig proposal indexing
- Financial metrics
- Persistence
- Cache warmup

Note:
This module indexes treasury data.
It does NOT execute transfers, verify signatures,
or enforce on-chain multisig authorization.
====================================================
*/

class TreasuryIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.vaults = new Map();
        this.reserves = new Map();
        this.withdrawals = new Map();
        this.proposals = new Map();

        this.locks = new Map();

        this.destroyed = false;

        this.metrics = {
            totalBalance: 0n,
            totalReserved: 0n,
            totalWithdrawn: 0n,

            totalVaults: 0,
            totalReserves: 0,
            totalWithdrawals: 0,
            totalProposals: 0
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
                "TreasuryIndex has been destroyed"
            );
        }

    }

    validateId(id, field = "id") {

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            throw new TypeError(
                `Invalid ${field}`
            );
        }

        return id.trim();

    }

    toAmount(value, field = "amount") {

        let amount;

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
                typeof value !== "bigint" &&
                typeof value !== "number" &&
                typeof value !== "string"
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

            amount = BigInt(input);

        } catch (error) {

            throw new TypeError(
                `Invalid ${field}: ${error.message}`
            );

        }

        if (amount < 0n) {
            throw new RangeError(
                `${field} cannot be negative`
            );
        }

        return amount.toString();

    }

    validateText(value, field, optional = false) {

        if (
            optional &&
            (value === undefined || value === null)
        ) {
            return null;
        }

        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new TypeError(
                `Invalid ${field}`
            );
        }

        return value.trim();

    }

    validateTimestamp(value, field) {

        const timestamp =
            value === undefined || value === null
                ? Date.now()
                : value;

        if (
            !Number.isSafeInteger(timestamp) ||
            timestamp < 0
        ) {
            throw new TypeError(
                `Invalid ${field}`
            );
        }

        return timestamp;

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
    CONCURRENCY CONTROL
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
    PERSISTENCE
    ==========================================
    */

    async persist(type, id, data) {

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
            `treasury:${type}:${id}`,
            this.clone(data)
        );

        return true;

    }

    async saveRecord(type, id, record, collection) {

        return this.withLock(
            `${type}:${id}`,
            async () => {

                await this.persist(
                    type,
                    id,
                    record
                );

                collection.set(
                    id,
                    this.clone(record)
                );

                this.calculate();

                return this.clone(record);

            }
        );

    }

    /*
    ==========================================
    VAULTS
    ==========================================
    */

    async indexVault(vault) {

        this.assertActive();

        if (!vault || typeof vault !== "object") {
            throw new TypeError(
                "Invalid vault"
            );
        }

        const id = this.validateId(
            vault.id,
            "vault id"
        );

        const record = {

            id,

            name:
                this.validateText(
                    vault.name || id,
                    "vault name"
                ),

            type:
                this.validateText(
                    vault.type || "GENERAL",
                    "vault type"
                ),

            balance:
                this.toAmount(
                    vault.balance ?? 0,
                    "vault balance"
                ),

            status:
                this.validateText(
                    vault.status || "ACTIVE",
                    "vault status"
                ),

            createdAt:
                this.validateTimestamp(
                    vault.createdAt,
                    "vault createdAt"
                ),

            updatedAt: Date.now()

        };

        return this.saveRecord(
            "vault",
            id,
            record,
            this.vaults
        );

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    async indexReserve(reserve) {

        this.assertActive();

        if (!reserve || typeof reserve !== "object") {
            throw new TypeError(
                "Invalid reserve"
            );
        }

        const id = this.validateId(
            reserve.id,
            "reserve id"
        );

        const record = {

            id,

            type:
                this.validateText(
                    reserve.type || "GENERAL",
                    "reserve type"
                ),

            balance:
                this.toAmount(
                    reserve.balance ?? 0,
                    "reserve balance"
                ),

            locked:
                reserve.locked ?? true,

            updatedAt: Date.now()

        };

        if (typeof record.locked !== "boolean") {
            throw new TypeError(
                "Reserve locked must be boolean"
            );
        }

        return this.saveRecord(
            "reserve",
            id,
            record,
            this.reserves
        );

    }

    /*
    ==========================================
    WITHDRAWALS
    ==========================================
    */

    async indexWithdrawal(withdrawal) {

        this.assertActive();

        if (
            !withdrawal ||
            typeof withdrawal !== "object"
        ) {
            throw new TypeError(
                "Invalid withdrawal"
            );
        }

        const id = this.validateId(
            withdrawal.id,
            "withdrawal id"
        );

        const record = {

            id,

            vaultId:
                this.validateId(
                    withdrawal.vaultId,
                    "withdrawal vaultId"
                ),

            recipient:
                this.validateText(
                    withdrawal.recipient,
                    "withdrawal recipient"
                ),

            amount:
                this.toAmount(
                    withdrawal.amount,
                    "withdrawal amount"
                ),

            status:
                this.validateText(
                    withdrawal.status || "PENDING",
                    "withdrawal status"
                ),

            createdAt:
                this.validateTimestamp(
                    withdrawal.createdAt,
                    "withdrawal createdAt"
                ),

            executedAt:
                withdrawal.executedAt ?? null

        };

        if (record.executedAt !== null) {

            record.executedAt =
                this.validateTimestamp(
                    record.executedAt,
                    "withdrawal executedAt"
                );

        }

        return this.saveRecord(
            "withdrawal",
            id,
            record,
            this.withdrawals
        );

    }

    /*
    ==========================================
    MULTISIG PROPOSALS
    ==========================================
    */

    async indexProposal(proposal) {

        this.assertActive();

        if (
            !proposal ||
            typeof proposal !== "object"
        ) {
            throw new TypeError(
                "Invalid proposal"
            );
        }

        const id = this.validateId(
            proposal.id,
            "proposal id"
        );

        const approvals =
            proposal.approvals ?? [];

        if (!Array.isArray(approvals)) {
            throw new TypeError(
                "Proposal approvals must be an array"
            );
        }

        const threshold =
            proposal.threshold ?? 0;

        if (
            !Number.isSafeInteger(threshold) ||
            threshold < 0
        ) {
            throw new TypeError(
                "Invalid proposal threshold"
            );
        }

        const record = {

            id,

            type:
                this.validateText(
                    proposal.type,
                    "proposal type"
                ),

            status:
                this.validateText(
                    proposal.status,
                    "proposal status"
                ),

            approvals:
                this.clone(approvals),

            threshold,

            createdAt:
                this.validateTimestamp(
                    proposal.createdAt,
                    "proposal createdAt"
                )

        };

        return this.saveRecord(
            "proposal",
            id,
            record,
            this.proposals
        );

    }

    /*
    ==========================================
    LOOKUPS
    ==========================================
    */

    vault(id) {

        this.assertActive();

        return this.getRecord(
            this.vaults,
            id
        );

    }

    reserve(id) {

        this.assertActive();

        return this.getRecord(
            this.reserves,
            id
        );

    }

    withdrawal(id) {

        this.assertActive();

        return this.getRecord(
            this.withdrawals,
            id
        );

    }

    proposal(id) {

        this.assertActive();

        return this.getRecord(
            this.proposals,
            id
        );

    }

    getRecord(collection, id) {

        if (typeof id !== "string") {
            return null;
        }

        const record = collection.get(id);

        return record
            ? this.clone(record)
            : null;

    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    vaultList() {

        this.assertActive();

        return this.clone(
            Array.from(this.vaults.values())
        );

    }

    reserveList() {

        this.assertActive();

        return this.clone(
            Array.from(this.reserves.values())
        );

    }

    withdrawalList() {

        this.assertActive();

        return this.clone(
            Array.from(this.withdrawals.values())
        );

    }

    proposalList() {

        this.assertActive();

        return this.clone(
            Array.from(this.proposals.values())
        );

    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    pendingWithdrawals() {

        return this.withdrawalList().filter(
            item => item.status === "PENDING"
        );

    }

    activeVaults() {

        return this.vaultList().filter(
            vault => vault.status === "ACTIVE"
        );

    }

    lockedReserves() {

        return this.reserveList().filter(
            reserve => reserve.locked === true
        );

    }

    executedWithdrawals() {

        return this.withdrawalList().filter(
            item => item.status === "EXECUTED"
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
            throw new TypeError(
                "Search keyword must be a string"
            );
        }

        const term = keyword
            .trim()
            .toLowerCase();

        if (!term) {
            return {
                vaults: [],
                reserves: []
            };
        }

        return {

            vaults: this.vaultList().filter(
                vault =>
                    vault.id.toLowerCase().includes(term) ||
                    vault.name.toLowerCase().includes(term)
            ),

            reserves: this.reserveList().filter(
                reserve =>
                    reserve.id.toLowerCase().includes(term) ||
                    reserve.type.toLowerCase().includes(term)
            )

        };

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    calculate() {

        let balance = 0n;
        let reserve = 0n;
        let withdrawn = 0n;

        for (const vault of this.vaults.values()) {

            balance += BigInt(vault.balance);

        }

        for (const item of this.reserves.values()) {

            reserve += BigInt(item.balance);

        }

        for (const item of this.withdrawals.values()) {

            if (item.status === "EXECUTED") {

                withdrawn += BigInt(item.amount);

            }

        }

        this.metrics = {

            totalBalance: balance,

            totalReserved: reserve,

            totalWithdrawn: withdrawn,

            totalVaults: this.vaults.size,

            totalReserves: this.reserves.size,

            totalWithdrawals: this.withdrawals.size,

            totalProposals: this.proposals.size

        };

        return this.metrics;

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

            vaults:
                this.metrics.totalVaults,

            reserves:
                this.metrics.totalReserves,

            withdrawals:
                this.metrics.totalWithdrawals,

            proposals:
                this.metrics.totalProposals,

            treasuryBalance:
                this.metrics.totalBalance.toString(),

            reservedBalance:
                this.metrics.totalReserved.toString(),

            withdrawn:
                this.metrics.totalWithdrawn.toString()

        };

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
            throw new TypeError(
                "Cache adapter must implement set()"
            );
        }

        await this.cache.set(
            "treasury.statistics",
            this.statistics()
        );

        await this.cache.set(
            "treasury.vaults",
            this.activeVaults()
        );

        await this.cache.set(
            "treasury.withdrawals",
            this.pendingWithdrawals()
        );

        await this.cache.set(
            "treasury.reserves",
            this.lockedReserves()
        );

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        this.assertActive();

        this.calculate();

        return {

            online: true,

            vaults:
                this.vaults.size,

            reserves:
                this.reserves.size,

            withdrawals:
                this.withdrawals.size,

            proposals:
                this.proposals.size,

            pendingWithdrawals:
                this.pendingWithdrawals().length,

            lockedReserves:
                this.lockedReserves().length,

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

        // Wait for operations already holding locks.
        while (this.locks.size > 0) {

            await Promise.all(
                Array.from(this.locks.values())
            );

        }

        this.vaults.clear();
        this.reserves.clear();
        this.withdrawals.clear();
        this.proposals.clear();

        this.locks.clear();

        this.calculate();

        this.destroyed = true;

        return true;

    }

}

module.exports = TreasuryIndex;
