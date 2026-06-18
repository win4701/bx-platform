"use strict";

/*
====================================================
BXS NETWORK
TREASURY STATE ENGINE
Version: 1.0.0
====================================================
*/

class TreasuryState {

    constructor() {

        this.accounts =
            new Map();

        this.reserves =
            new Map();

        this.allocations =
            new Map();

    }

    /*
    ==========================================
    TREASURY ACCOUNT
    ==========================================
    */

    createAccount(
        id,
        options = {}
    ) {

        if (
            this.accounts.has(id)
        ) {

            return this.accounts.get(id);

        }

        const account = {

            id,

            name:
                options.name || id,

            balance:
                String(
                    options.balance || 0
                ),

            frozen:
                false,

            metadata:
                options.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.accounts.set(
            id,
            account
        );

        return account;

    }

    /*
    ==========================================
    ACCOUNT
    ==========================================
    */

    getAccount(
        id
    ) {

        return this.accounts.get(id)
            || null;

    }

    exists(
        id
    ) {

        return this.accounts.has(id);

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        id
    ) {

        const account =
            this.getAccount(id);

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
        id,
        amount
    ) {

        const account =
            this.getAccount(id);

        if (!account) {

            throw new Error(
                "Treasury account not found"
            );

        }

        account.balance = (

            BigInt(account.balance) +

            BigInt(amount)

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
        id,
        amount
    ) {

        const account =
            this.getAccount(id);

        if (!account) {

            throw new Error(
                "Treasury account not found"
            );

        }

        if (
            account.frozen
        ) {

            throw new Error(
                "Treasury account frozen"
            );

        }

        const current =
            BigInt(account.balance);

        const value =
            BigInt(amount);

        if (
            value > current
        ) {

            throw new Error(
                "Insufficient treasury balance"
            );

        }

        account.balance = (

            current - value

        ).toString();

        account.updatedAt =
            Date.now();

        return account.balance;

    }

    /*
    ==========================================
    RESERVES
    ==========================================
    */

    setReserve(
        name,
        amount
    ) {

        this.reserves.set(

            name,

            {

                name,

                amount:
                    String(amount),

                updatedAt:
                    Date.now()

            }

        );

        return true;

    }

    getReserve(
        name
    ) {

        return this.reserves.get(name)
            || null;

    }

    reservesList() {

        return Array.from(
            this.reserves.values()
        );

    }

    /*
    ==========================================
    ALLOCATIONS
    ==========================================
    */

    allocate(
        name,
        amount,
        metadata = {}
    ) {

        this.allocations.set(

            name,

            {

                name,

                amount:
                    String(amount),

                metadata,

                createdAt:
                    Date.now()

            }

        );

        return true;

    }

    allocation(
        name
    ) {

        return this.allocations.get(name)
            || null;

    }

    allocationsList() {

        return Array.from(
            this.allocations.values()
        );

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    freeze(
        id
    ) {

        const account =
            this.getAccount(id);

        if (!account) {

            return false;

        }

        account.frozen = true;

        account.updatedAt =
            Date.now();

        return true;

    }

    unfreeze(
        id
    ) {

        const account =
            this.getAccount(id);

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
    TOTAL BALANCE
    ==========================================
    */

    totalBalance() {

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
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return {

            accounts:

                Array.from(
                    this.accounts.entries()
                ),

            reserves:

                Array.from(
                    this.reserves.entries()
                ),

            allocations:

                Array.from(
                    this.allocations.entries()
                )

        };

    }

    restore(
        snapshot
    ) {

        this.accounts =
            new Map(
                snapshot.accounts || []
            );

        this.reserves =
            new Map(
                snapshot.reserves || []
            );

        this.allocations =
            new Map(
                snapshot.allocations || []
            );

        return true;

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

            reserves:
                this.reserves.size,

            allocations:
                this.allocations.size,

            totalBalance:
                this.totalBalance()

        };

    }

}

module.exports =
    TreasuryState;
