"use strict";

/*
====================================================
BXS NETWORK
VAULT ENGINE
Version: 2.0.0
====================================================
*/

const EventEmitter = require("events");

class VaultEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.vaults =
            new Map();

        this.config =
            options.config;

    }

    /*
    ==========================================
    CREATE VAULT
    ==========================================
    */

    createVault(
        vault = {}
    ) {

        if (
            !vault.id
        ) {

            throw new Error(
                "Vault id required"
            );

        }

        if (
            this.vaults.has(
                vault.id
            )
        ) {

            throw new Error(
                "Vault already exists"
            );

        }

        const record = {

            id:
                vault.id,

            name:
                vault.name ||
                vault.id,

            type:
                vault.type ||
                "MAIN",

            balance:
                String(
                    vault.balance || 0
                ),

            frozen:
                false,

            maxBalance:
                String(
                    vault.maxBalance ||
                    "0"
                ),

            metadata:
                vault.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.vaults.set(
            record.id,
            record
        );

        return record;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        vaultId
    ) {

        return this.vaults.get(
            vaultId
        ) || null;

    }

    exists(
        vaultId
    ) {

        return this.vaults.has(
            vaultId
        );

    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    deposit(
        vaultId,
        amount
    ) {

        const vault =
            this.get(
                vaultId
            );

        if (!vault) {

            throw new Error(
                "Vault not found"
            );

        }

        vault.balance = (

            BigInt(
                vault.balance
            ) +

            BigInt(
                amount
            )

        ).toString();

        vault.updatedAt =
            Date.now();

        this.emit(
            "vault.deposit",
            {
                vaultId,
                amount
            }
        );

        return vault.balance;

    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    withdraw(
        vaultId,
        amount
    ) {

        const vault =
            this.get(
                vaultId
            );

        if (!vault) {

            throw new Error(
                "Vault not found"
            );

        }

        if (
            vault.frozen
        ) {

            throw new Error(
                "Vault frozen"
            );

        }

        const balance =
            BigInt(
                vault.balance
            );

        const value =
            BigInt(
                amount
            );

        if (
            value > balance
        ) {

            throw new Error(
                "Insufficient vault balance"
            );

        }

        vault.balance = (

            balance -
            value

        ).toString();

        vault.updatedAt =
            Date.now();

        this.emit(
            "vault.withdraw",
            {
                vaultId,
                amount
            }
        );

        return vault.balance;

    }

    /*
    ==========================================
    INTERNAL TRANSFER
    ==========================================
    */

    transfer(
        fromVault,
        toVault,
        amount
    ) {

        this.withdraw(
            fromVault,
            amount
        );

        this.deposit(
            toVault,
            amount
        );

        this.emit(
            "vault.transfer",
            {
                fromVault,
                toVault,
                amount
            }
        );

        return true;

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    freeze(
        vaultId
    ) {

        const vault =
            this.get(
                vaultId
            );

        if (!vault) {

            return false;

        }

        vault.frozen =
            true;

        vault.updatedAt =
            Date.now();

        return true;

    }

    unfreeze(
        vaultId
    ) {

        const vault =
            this.get(
                vaultId
            );

        if (!vault) {

            return false;

        }

        vault.frozen =
            false;

        vault.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        vaultId
    ) {

        const vault =
            this.get(
                vaultId
            );

        return vault
            ? vault.balance
            : "0";

    }

    /*
    ==========================================
    TOTAL BALANCE
    ==========================================
    */

    totalBalance() {

        let total = 0n;

        for (

            const vault

            of

            this.vaults.values()

        ) {

            total += BigInt(
                vault.balance
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.vaults.values()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            vaults:
                this.vaults.size,

            totalBalance:
                this.totalBalance(),

            frozen:

                this.list()

                    .filter(
                        vault =>
                            vault.frozen
                    )

                    .length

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

            balance:
                this.totalBalance(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = VaultEngine;
