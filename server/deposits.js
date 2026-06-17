"use strict";

/*
==================================================
BXS NETWORK
DEPOSIT ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXDeposits extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.wallets = dependencies.wallets;
        this.assets = dependencies.assets;
        this.bridge = dependencies.bridge;

        this.requiredConfirmations = {

            BXS: 6,
            BXC: 6,

            BTC: 3,
            ETH: 12,
            BNB: 15,
            DOGE: 12,
            TRON: 20

        };

    }

    /*
    ==========================================
    CREATE DEPOSIT
    ==========================================
    */

    async create(payload) {

        const deposit = {

            id: crypto.randomUUID(),

            txHash:
                payload.txHash,

            network:
                payload.network,

            asset:
                payload.asset,

            amount:
                Number(payload.amount),

            address:
                payload.address,

            sender:
                payload.sender,

            confirmations: 0,

            requiredConfirmations:

                this.requiredConfirmations[
                    payload.network
                ] || 6,

            status:
                "DETECTED",

            credited:
                false,

            createdAt:
                Date.now()

        };

        await this.db.deposits.insert(
            deposit
        );

        await this.auditLog(
            "DEPOSIT_DETECTED",
            deposit
        );

        return deposit;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return this.db.deposits.findOne({
            id
        });

    }

    /*
    ==========================================
    FIND BY TX HASH
    ==========================================
    */

    async findByHash(txHash) {

        return this.db.deposits.findOne({
            txHash
        });

    }

    /*
    ==========================================
    UPDATE CONFIRMATIONS
    ==========================================
    */

    async updateConfirmations(
        id,
        confirmations
    ) {

        const deposit =
            await this.get(id);

        if (!deposit) {

            throw new Error(
                "Deposit not found"
            );

        }

        await this.db.deposits.update(

            { id },

            { confirmations }

        );

        if (

            confirmations >=
            deposit.requiredConfirmations

        ) {

            await this.confirm(id);

        }

        return true;

    }

    /*
    ==========================================
    CONFIRM
    ==========================================
    */

    async confirm(id) {

        await this.db.deposits.update(

            { id },

            {
                status:
                    "CONFIRMED"
            }

        );

        await this.auditLog(
            "DEPOSIT_CONFIRMED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    CREDIT WALLET
    ==========================================
    */

    async credit(id) {

        const deposit =
            await this.get(id);

        if (!deposit) {

            throw new Error(
                "Deposit not found"
            );

        }

        if (

            deposit.status !==
            "CONFIRMED"

        ) {

            throw new Error(
                "Deposit not confirmed"
            );

        }

        if (

            deposit.credited

        ) {

            throw new Error(
                "Already credited"
            );

        }

        await this.db.wallet_balances.credit({

            address:
                deposit.address,

            asset:
                deposit.asset,

            amount:
                deposit.amount

        });

        await this.db.deposits.update(

            { id },

            {

                credited: true,

                status:
                    "CREDITED",

                creditedAt:
                    Date.now()

            }

        );

        await this.auditLog(
            "DEPOSIT_CREDITED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    async validate(payload) {

        const existing =

            await this.findByHash(
                payload.txHash
            );

        if (existing) {

            throw new Error(
                "Duplicate deposit"
            );

        }

        if (

            !this.wallets
                .validateAddress(
                    payload.address
                )

        ) {

            throw new Error(
                "Invalid address"
            );

        }

        return true;

    }

    /*
    ==========================================
    BRIDGE DEPOSIT
    ==========================================
    */

    async bridgeDeposit(payload) {

        const deposit =

            await this.create(
                payload
            );

        await this.auditLog(
            "BRIDGE_DEPOSIT",
            deposit
        );

        return deposit;

    }

    /*
    ==========================================
    RECOVERY
    ==========================================
    */

    async recovery(id) {

        const deposit =
            await this.get(id);

        await this.auditLog(
            "DEPOSIT_RECOVERY",
            deposit
        );

        return deposit;

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history(address) {

        return this.db.deposits.findMany({
            address
        });

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.db.deposits.findMany();

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const deposits =
            await this.list();

        return {

            totalDeposits:
                deposits.length,

            confirmed:

                deposits.filter(

                    d =>
                        d.status ===
                        "CONFIRMED"

                ).length,

            credited:

                deposits.filter(

                    d =>
                        d.status ===
                        "CREDITED"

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

            deposits:
                stats.totalDeposits,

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
                "DEPOSIT",

            action,

            severity:
                "MEDIUM",

            metadata

        });

    }

}

module.exports = BXDeposits;
