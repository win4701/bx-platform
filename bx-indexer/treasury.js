"use strict";

/*
====================================================
BXS NETWORK
TREASURY INDEX ENGINE
Version: 3.0.0
====================================================
*/

class TreasuryIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.vaults =
            new Map();

        this.reserves =
            new Map();

        this.withdrawals =
            new Map();

        this.proposals =
            new Map();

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
    VAULTS
    ==========================================
    */

    async indexVault(vault) {

        if (!vault?.id) {

            return false;

        }

        const record = {

            id:
                vault.id,

            name:
                vault.name ||

                vault.id,

            type:
                vault.type ||

                "GENERAL",

            balance:
                String(
                    vault.balance || 0
                ),

            status:
                vault.status ||

                "ACTIVE",

            createdAt:

                vault.createdAt ||

                Date.now(),

            updatedAt:
                Date.now()

        };

        this.vaults.set(
            record.id,
            record
        );

        await this.persist(
            "vault",
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    async indexReserve(reserve) {

        if (!reserve?.id) {

            return false;

        }

        const record = {

            id:
                reserve.id,

            type:
                reserve.type ||

                "GENERAL",

            balance:
                String(
                    reserve.balance || 0
                ),

            locked:
                reserve.locked ??

                true,

            updatedAt:
                Date.now()

        };

        this.reserves.set(
            record.id,
            record
        );

        await this.persist(
            "reserve",
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    WITHDRAWALS
    ==========================================
    */

    async indexWithdrawal(
        withdrawal
    ) {

        if (!withdrawal?.id) {

            return false;

        }

        const record = {

            id:
                withdrawal.id,

            vaultId:
                withdrawal.vaultId,

            recipient:
                withdrawal.recipient,

            amount:
                String(
                    withdrawal.amount
                ),

            status:

                withdrawal.status ||

                "PENDING",

            createdAt:

                withdrawal.createdAt ||

                Date.now(),

            executedAt:

                withdrawal.executedAt ||

                null

        };

        this.withdrawals.set(

            record.id,

            record

        );

        await this.persist(

            "withdrawal",

            record.id,

            record

        );

        return record;

    }

    /*
    ==========================================
    MULTISIG PROPOSALS
    ==========================================
    */

    async indexProposal(
        proposal
    ) {

        if (!proposal?.id) {

            return false;

        }

        const record = {

            id:
                proposal.id,

            type:
                proposal.type,

            status:
                proposal.status,

            approvals:

                proposal.approvals ||

                [],

            threshold:

                proposal.threshold ||

                0,

            createdAt:

                proposal.createdAt ||

                Date.now()

        };

        this.proposals.set(

            record.id,

            record

        );

        await this.persist(

            "proposal",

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

    vault(id) {

        return this.vaults.get(
            id
        ) || null;

    }

    reserve(id) {

        return this.reserves.get(
            id
        ) || null;

    }

    withdrawal(id) {

        return this.withdrawals.get(
            id
        ) || null;

    }

    proposal(id) {

        return this.proposals.get(
            id
        ) || null;

    }

    /*
    ==========================================
    LISTS
    ==========================================
    */

    vaultList() {

        return Array.from(

            this.vaults.values()

        );

    }

    reserveList() {

        return Array.from(

            this.reserves.values()

        );

    }

    withdrawalList() {

        return Array.from(

            this.withdrawals.values()

        );

    }

    proposalList() {

        return Array.from(

            this.proposals.values()

        );

    }

    /*
    ==========================================
    FILTERS
    ==========================================
    */

    pendingWithdrawals() {

        return this.withdrawalList()

            .filter(

                item =>

                    item.status ===
                    "PENDING"

            );

    }

    activeVaults() {

        return this.vaultList()

            .filter(

                vault =>

                    vault.status ===
                    "ACTIVE"

            );

    }

    lockedReserves() {

        return this.reserveList()

            .filter(

                reserve =>

                    reserve.locked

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

        return {

            vaults:

                this.vaultList()

                    .filter(

                        vault =>

                            vault.id

                                .toLowerCase()

                                .includes(
                                    keyword
                                )

                    ),

            reserves:

                this.reserveList()

                    .filter(

                        reserve =>

                            reserve.id

                                .toLowerCase()

                                .includes(
                                    keyword
                                )

                    )

        };

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        type,
        id,
        data
    ) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `treasury:${type}:${id}`,

            data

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

        for (

            const vault

            of

            this.vaults.values()

        ) {

            balance +=

                BigInt(
                    vault.balance
                );

        }

        for (

            const item

            of

            this.reserves.values()

        ) {

            reserve +=

                BigInt(
                    item.balance
                );

        }

        for (

            const item

            of

            this.withdrawals.values()

        ) {

            if (

                item.status ===
                "EXECUTED"

            ) {

                withdrawn +=

                    BigInt(
                        item.amount
                    );

            }

        }

        this.metrics.totalBalance =
            balance;

        this.metrics.totalReserved =
            reserve;

        this.metrics.totalWithdrawn =
            withdrawn;

        this.metrics.totalVaults =
            this.vaults.size;

        this.metrics.totalReserves =
            this.reserves.size;

        this.metrics.totalWithdrawals =
            this.withdrawals.size;

        this.metrics.totalProposals =
            this.proposals.size;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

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

                this.metrics
                    .totalBalance
                    .toString(),

            reservedBalance:

                this.metrics
                    .totalReserved
                    .toString(),

            withdrawn:

                this.metrics
                    .totalWithdrawn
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

            vaults:
                this.vaults.size,

            reserves:
                this.reserves.size,

            withdrawals:
                this.withdrawals.size,

            proposals:
                this.proposals.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = TreasuryIndex;
