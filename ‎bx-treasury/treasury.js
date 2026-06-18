"use strict";

/*
====================================================
BXS NETWORK
TREASURY ENGINE
Version: 2.0.0
====================================================
*/

const EventEmitter = require("events");

class TreasuryEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.state =
            options.state;

        this.vault =
            options.vault;

        this.reserve =
            options.reserve;

        this.multisig =
            options.multisig;

        this.withdrawals =
            options.withdrawals;

        this.audit =
            options.audit;

        this.config =
            options.config;

        this.running = false;

    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    async start() {

        if (this.running) {

            return true;

        }

        this.running = true;

        await this.audit.record({

            type:
                "TREASURY_STARTED",

            timestamp:
                Date.now()

        });

        this.emit(
            "treasury.started"
        );

        return true;

    }

    async stop() {

        if (!this.running) {

            return true;

        }

        this.running = false;

        await this.audit.record({

            type:
                "TREASURY_STOPPED",

            timestamp:
                Date.now()

        });

        this.emit(
            "treasury.stopped"
        );

        return true;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async totalBalance() {

        return this.state
            .totalBalance();

    }

    async vaultBalance(
        vaultId
    ) {

        return this.vault
            .balance(
                vaultId
            );

    }

    /*
    ==========================================
    ALLOCATIONS
    ==========================================
    */

    async allocate(
        allocation,
        amount,
        metadata = {}
    ) {

        await this.state.allocate(

            allocation,

            amount,

            metadata

        );

        await this.audit.record({

            type:
                "TREASURY_ALLOCATION",

            allocation,

            amount,

            metadata,

            timestamp:
                Date.now()

        });

        return true;

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    async createReserve(
        name,
        amount
    ) {

        return this.reserve.allocate(

            name,

            amount

        );

    }

    async releaseReserve(
        name,
        amount
    ) {

        return this.reserve.release(

            name,

            amount

        );

    }

    async reserveBalance(
        name
    ) {

        return this.reserve.balance(
            name
        );

    }

    /*
    ==========================================
    WITHDRAWALS
    ==========================================
    */

    async requestWithdrawal(
        payload
    ) {

        const request =

            await this.withdrawals
                .request(
                    payload
                );

        await this.audit.record({

            type:
                "WITHDRAWAL_REQUEST",

            requestId:
                request.id,

            amount:
                request.amount,

            timestamp:
                Date.now()

        });

        return request;

    }

    async approveWithdrawal(
        requestId,
        signer
    ) {

        return this.multisig.approve(

            requestId,

            signer

        );

    }

    async executeWithdrawal(
        requestId
    ) {

        const ready =

            await this.multisig
                .ready(
                    requestId
                );

        if (!ready) {

            throw new Error(
                "Multisig threshold not reached"
            );

        }

        const result =

            await this.withdrawals
                .execute(
                    requestId
                );

        await this.audit.record({

            type:
                "WITHDRAWAL_EXECUTED",

            requestId,

            timestamp:
                Date.now()

        });

        return result;

    }

    /*
    ==========================================
    VAULTS
    ==========================================
    */

    async createVault(
        vault
    ) {

        return this.vault
            .createVault(
                vault
            );

    }

    async freezeVault(
        vaultId
    ) {

        return this.vault
            .freeze(
                vaultId
            );

    }

    async unfreezeVault(
        vaultId
    ) {

        return this.vault
            .unfreeze(
                vaultId
            );

    }

    /*
    ==========================================
    EMERGENCY
    ==========================================
    */

    async emergencyLock() {

        const vaults =

            this.vault.list();

        for (

            const vault

            of vaults

        ) {

            await this.vault.freeze(
                vault.id
            );

        }

        await this.audit.record({

            type:
                "TREASURY_EMERGENCY_LOCK",

            timestamp:
                Date.now()

        });

        this.emit(
            "treasury.locked"
        );

        return true;

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditTrail(
        filters = {}
    ) {

        return this.audit.search(
            filters
        );

    }

    /*
    ==========================================
    TREASURY HEALTH
    ==========================================
    */

    async health() {

        return {

            online:
                this.running,

            balance:

                await this
                    .totalBalance(),

            reserves:

                this.reserve
                    .statistics(),

            vaults:

                this.vault
                    .statistics(),

            withdrawals:

                this.withdrawals
                    .statistics(),

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    TREASURY STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            treasury:

                this.state
                    .statistics(),

            reserves:

                this.reserve
                    .statistics(),

            vaults:

                this.vault
                    .statistics(),

            withdrawals:

                this.withdrawals
                    .statistics(),

            multisig:

                this.multisig
                    .statistics()

        };

    }

}

module.exports = TreasuryEngine;
