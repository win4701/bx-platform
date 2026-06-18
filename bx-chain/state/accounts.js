"use strict";

/*
====================================================
BXS NETWORK
STATE ACCOUNTS
Version: 1.0.0
====================================================
*/

class AccountsState {

    constructor() {

        this.accounts =
            new Map();

    }

    /*
    ==========================================
    CREATE ACCOUNT
    ==========================================
    */

    create(
        address,
        metadata = {}
    ) {

        if (
            this.accounts.has(address)
        ) {

            return this.accounts.get(
                address
            );

        }

        const account = {

            address,

            balance: "0",

            frozen: false,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now(),

            metadata

        };

        this.accounts.set(
            address,
            account
        );

        return account;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        address
    ) {

        return this.accounts.has(
            address
        );

    }

    /*
    ==========================================
    GET ACCOUNT
    ==========================================
    */

    get(
        address
    ) {

        return (

            this.accounts.get(
                address
            ) ||

            null

        );

    }

    /*
    ==========================================
    GET OR CREATE
    ==========================================
    */

    getOrCreate(
        address
    ) {

        return (

            this.get(
                address
            ) ||

            this.create(
                address
            )

        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        address
    ) {

        const account =

            this.get(
                address
            );

        return account
            ? account.balance
            : "0";

    }

    /*
    ==========================================
    CREDIT
    ==========================================
    */

    credit(
        address,
        amount
    ) {

        const account =

            this.getOrCreate(
                address
            );

        account.balance =

            (
                BigInt(
                    account.balance
                ) +

                BigInt(
                    amount
                )

            ).toString();

        account.updatedAt =
            Date.now();

        return account.balance;

    }

    /*
    ==========================================
    DEBIT
    ==========================================
    */

    debit(
        address,
        amount
    ) {

        const account =

            this.getOrCreate(
                address
            );

        if (
            account.frozen
        ) {

            throw new Error(
                "Account frozen"
            );

        }

        const balance =

            BigInt(
                account.balance
            );

        const value =

            BigInt(
                amount
            );

        if (
            balance < value
        ) {

            throw new Error(
                "Insufficient balance"
            );

        }

        account.balance =

            (
                balance - value
            ).toString();

        account.updatedAt =
            Date.now();

        return account.balance;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    transfer(
        from,
        to,
        amount
    ) {

        this.debit(
            from,
            amount
        );

        this.credit(
            to,
            amount
        );

        return true;

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    freeze(
        address
    ) {

        const account =

            this.get(
                address
            );

        if (!account) {

            return false;

        }

        account.frozen = true;

        account.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    UNFREEZE
    ==========================================
    */

    unfreeze(
        address
    ) {

        const account =

            this.get(
                address
            );

        if (!account) {

            return false;

        }

        account.frozen = false;

        account.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    METADATA
    ==========================================
    */

    updateMetadata(
        address,
        metadata
    ) {

        const account =

            this.get(
                address
            );

        if (!account) {

            return null;

        }

        account.metadata = {

            ...account.metadata,

            ...metadata

        };

        account.updatedAt =
            Date.now();

        return account;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.accounts.values()

        );

    }

    /*
    ==========================================
    TOTAL BALANCE
    ==========================================
    */

    totalSupply() {

        let total = 0n;

        for (

            const account

            of

            this.accounts.values()

        ) {

            total += BigInt(
                account.balance
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            accounts:
                this.accounts.size,

            totalSupply:
                this.totalSupply()

        };

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return Array.from(

            this.accounts.entries()

        );

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    restore(
        snapshot
    ) {

        this.accounts =

            new Map(
                snapshot
            );

        return true;

    }

}

module.exports =
    AccountsState;
