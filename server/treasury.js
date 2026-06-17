"use strict";

/*
==================================================
BXS NETWORK
TREASURY ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXTreasury extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;

        this.locked = false;

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {
            locked: this.locked,
            timestamp: Date.now()
        };

    }

    /*
    ==========================================
    BALANCES
    ==========================================
    */

    async balances() {

        return this.db.treasury.findMany();

    }

    async getBalance(asset) {

        return this.db.treasury.findOne({
            asset
        });

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    async reserves() {

        return this.db.reserves.findMany();

    }

    /*
    ==========================================
    INTERNAL TRANSFER
    ==========================================
    */

    async internalTransfer(payload) {

        this.ensureUnlocked();

        const transfer = {

            id: crypto.randomUUID(),

            type: "INTERNAL",

            asset: payload.asset,

            amount: payload.amount,

            from: payload.from,

            to: payload.to,

            status: "COMPLETED",

            createdAt: Date.now()

        };

        await this.db.transfers.insert(
            transfer
        );

        await this.auditLog(
            "TREASURY_INTERNAL_TRANSFER",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    EXTERNAL TRANSFER
    ==========================================
    */

    async externalTransfer(payload) {

        this.ensureUnlocked();

        const transfer = {

            id: crypto.randomUUID(),

            type: "EXTERNAL",

            asset: payload.asset,

            amount: payload.amount,

            destination:
                payload.destination,

            network:
                payload.network,

            status: "PENDING",

            createdAt: Date.now()

        };

        await this.db.transfers.insert(
            transfer
        );

        await this.auditLog(
            "TREASURY_EXTERNAL_TRANSFER",
            transfer
        );

        return transfer;

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async distributeRewards(payload) {

        this.ensureUnlocked();

        const reward = {

            id: crypto.randomUUID(),

            validator:
                payload.validator,

            amount:
                payload.amount,

            asset:
                payload.asset,

            createdAt:
                Date.now()

        };

        await this.db.rewards.insert(
            reward
        );

        await this.auditLog(
            "TREASURY_REWARD",
            reward
        );

        return reward;

    }

    /*
    ==========================================
    ALLOCATIONS
    ==========================================
    */

    async createAllocation(payload) {

        const allocation = {

            id: crypto.randomUUID(),

            category:
                payload.category,

            amount:
                payload.amount,

            description:
                payload.description,

            createdAt:
                Date.now()

        };

        await this.db.allocations.insert(
            allocation
        );

        await this.auditLog(
            "TREASURY_ALLOCATION",
            allocation
        );

        return allocation;

    }

    /*
    ==========================================
    LIQUIDITY
    ==========================================
    */

    async addLiquidity(payload) {

        const liquidity = {

            id: crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                payload.amount,

            pool:
                payload.pool,

            createdAt:
                Date.now()

        };

        await this.db.liquidity.insert(
            liquidity
        );

        await this.auditLog(
            "TREASURY_LIQUIDITY_ADD",
            liquidity
        );

        return liquidity;

    }

    async removeLiquidity(payload) {

        const liquidity = {

            id: crypto.randomUUID(),

            asset:
                payload.asset,

            amount:
                payload.amount,

            pool:
                payload.pool,

            removedAt:
                Date.now()

        };

        await this.db.liquidity_removed.insert(
            liquidity
        );

        await this.auditLog(
            "TREASURY_LIQUIDITY_REMOVE",
            liquidity
        );

        return liquidity;

    }

    /*
    ==========================================
    EMERGENCY FUND
    ==========================================
    */

    async emergencyFund() {

        return this.db.emergency.findMany();

    }

    async useEmergencyFund(payload) {

        const action = {

            id: crypto.randomUUID(),

            amount:
                payload.amount,

            reason:
                payload.reason,

            createdAt:
                Date.now()

        };

        await this.db.emergency_usage.insert(
            action
        );

        await this.auditLog(
            "TREASURY_EMERGENCY_USE",
            action
        );

        return action;

    }

    /*
    ==========================================
    LOCKS
    ==========================================
    */

    lock() {

        this.locked = true;

        return true;

    }

    unlock() {

        this.locked = false;

        return true;

    }

    ensureUnlocked() {

        if (this.locked) {

            throw new Error(
                "Treasury is locked"
            );

        }

    }

    /*
    ==========================================
    REPORTS
    ==========================================
    */

    async statistics() {

        const balances =
            await this.balances();

        return {

            assets:
                balances.length,

            locked:
                this.locked,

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
        payload
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "TREASURY",

            action,

            severity:
                "HIGH",

            metadata:
                payload

        });

    }

}

module.exports = BXTreasury;
