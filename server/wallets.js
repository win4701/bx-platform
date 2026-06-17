"use strict";

/*
==================================================
BXS NETWORK
WALLET MANAGEMENT ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXWallets extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.assets = dependencies.assets;
        this.bridge = dependencies.bridge;

    }

    /*
    ==========================================
    CREATE WALLET
    ==========================================
    */

    async create(payload) {

        const wallet = {

            id: crypto.randomUUID(),

            address:
                payload.address,

            owner:
                payload.owner,

            status:
                "ACTIVE",

            type:
                payload.type || "STANDARD",

            createdAt:
                Date.now()

        };

        await this.db.wallets.insert(
            wallet
        );

        await this.auditLog(
            "WALLET_CREATED",
            wallet
        );

        return wallet;

    }

    /*
    ==========================================
    GET WALLET
    ==========================================
    */

    async get(address) {

        return this.db.wallets.findOne({
            address
        });

    }

    /*
    ==========================================
    LIST WALLETS
    ==========================================
    */

    async list() {

        return this.db.wallets.findMany();

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {

        return this.db.balances.findMany({
            address
        });

    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    async assetsOf(address) {

        return this.db.balances.findMany({
            address
        });

    }

    /*
    ==========================================
    INTERNAL TRANSFER
    ==========================================
    */

    async transfer(payload) {

        const transaction = {

            id:
                crypto.randomUUID(),

            type:
                "TRANSFER",

            asset:
                payload.asset,

            amount:
                payload.amount,

            from:
                payload.from,

            to:
                payload.to,

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        await this.db.transactions.insert(
            transaction
        );

        await this.auditLog(
            "WALLET_TRANSFER",
            transaction
        );

        return transaction;

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(payload) {

        const deposit = {

            id:
                crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                payload.amount,

            address:
                payload.address,

            txHash:
                payload.txHash,

            createdAt:
                Date.now()

        };

        await this.db.deposits.insert(
            deposit
        );

        await this.auditLog(
            "WALLET_DEPOSIT",
            deposit
        );

        return deposit;

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(payload) {

        const withdrawal = {

            id:
                crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                payload.amount,

            destination:
                payload.destination,

            network:
                payload.network,

            status:
                "PENDING",

            createdAt:
                Date.now()

        };

        await this.db.withdrawals.insert(
            withdrawal
        );

        await this.auditLog(
            "WALLET_WITHDRAW",
            withdrawal
        );

        return withdrawal;

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    async freeze(address) {

        await this.db.wallets.update(

            { address },

            {
                status:
                    "FROZEN"
            }

        );

        await this.auditLog(
            "WALLET_FROZEN",
            { address }
        );

        return true;

    }

    async unfreeze(address) {

        await this.db.wallets.update(

            { address },

            {
                status:
                    "ACTIVE"
            }

        );

        await this.auditLog(
            "WALLET_UNFROZEN",
            { address }
        );

        return true;

    }

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    async lock(address) {

        return this.freeze(address);

    }

    async unlock(address) {

        return this.unfreeze(address);

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateAddress(address) {

        return (

            typeof address ===
            "string" &&

            address.length > 20

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.db.transactions.findMany({
            address
        });

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const wallets =
            await this.list();

        return {

            totalWallets:
                wallets.length,

            activeWallets:

                wallets.filter(

                    w =>
                        w.status ===
                        "ACTIVE"

                ).length,

            frozenWallets:

                wallets.filter(

                    w =>
                        w.status ===
                        "FROZEN"

                ).length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const stats =
            await this.statistics();

        return {

            online: true,

            wallets:
                stats.totalWallets,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "WALLET",

            action,

            severity:
                "MEDIUM",

            metadata

        });

    }

}

module.exports = BXWallets;
