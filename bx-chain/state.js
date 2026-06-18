"use strict";

/*
====================================================
BXS NETWORK
STATE ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class State {

    constructor(options = {}) {

        this.accounts =
            new Map();

        this.validators =
            new Map();

        this.tokens =
            new Map();

        this.governance =
            new Map();

        this.metadata = {

            height: 0,

            stateRoot: null,

            updatedAt: Date.now()

        };

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize(
        genesis
    ) {

        if (
            !genesis
        ) {

            return true;

        }

        if (
            Array.isArray(
                genesis.accounts
            )
        ) {

            for (

                const account

                of

                genesis.accounts

            ) {

                this.accounts.set(

                    account.address,

                    {

                        balance:
                            account.balance,

                        nonce: 0

                    }

                );

            }

        }

        this.updateStateRoot();

        return true;

    }

    /*
    ==========================================
    ACCOUNT
    ==========================================
    */

    account(
        address
    ) {

        return (

            this.accounts.get(
                address
            ) ||

            {

                balance: 0,

                nonce: 0

            }

        );

    }

    createAccount(
        address
    ) {

        if (

            this.accounts.has(
                address
            )

        ) {

            return this.accounts.get(
                address
            );

        }

        const account = {

            balance: 0,

            nonce: 0

        };

        this.accounts.set(
            address,
            account
        );

        return account;

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        address
    ) {

        return this.account(
            address
        ).balance;

    }

    credit(
        address,
        amount
    ) {

        const account =

            this.createAccount(
                address
            );

        account.balance +=
            Number(amount);

        this.updateStateRoot();

        return account.balance;

    }

    debit(
        address,
        amount
    ) {

        const account =

            this.createAccount(
                address
            );

        if (

            account.balance <
            amount

        ) {

            throw new Error(
                "Insufficient balance"
            );

        }

        account.balance -=
            Number(amount);

        this.updateStateRoot();

        return account.balance;

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    nonce(
        address
    ) {

        return this.account(
            address
        ).nonce;

    }

    incrementNonce(
        address
    ) {

        const account =

            this.createAccount(
                address
            );

        account.nonce++;

        return account.nonce;

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validator(
        address
    ) {

        return this.validators.get(
            address
        );

    }

    registerValidator(
        validator
    ) {

        this.validators.set(

            validator.address,

            validator

        );

        this.updateStateRoot();

        return validator;

    }

    /*
    ==========================================
    TOKENS
    ==========================================
    */

    registerToken(
        token
    ) {

        this.tokens.set(

            token.symbol,

            token

        );

        this.updateStateRoot();

        return token;

    }

    token(
        symbol
    ) {

        return this.tokens.get(
            symbol
        );

    }

    /*
    ==========================================
    APPLY TRANSACTION
    ==========================================
    */

    async applyTransaction(
        tx
    ) {

        switch (

            tx.type

        ) {

            case "TRANSFER":

                this.debit(

                    tx.sender,

                    tx.amount +
                    tx.fee

                );

                this.credit(

                    tx.recipient,

                    tx.amount

                );

                this.incrementNonce(
                    tx.sender
                );

                break;

            case "REWARD":

                this.credit(

                    tx.recipient,

                    tx.amount

                );

                break;

            default:

                break;

        }

        this.updateStateRoot();

        return true;

    }

    /*
    ==========================================
    APPLY BLOCK
    ==========================================
    */

    async applyBlock(
        block
    ) {

        for (

            const tx

            of

            block.transactions

        ) {

            await this.applyTransaction(
                tx
            );

        }

        this.metadata.height =
            block.height;

        this.metadata.updatedAt =
            Date.now();

        this.updateStateRoot();

        return true;

    }

    /*
    ==========================================
    STATE ROOT
    ==========================================
    */

    updateStateRoot() {

        const snapshot = {

            accounts:

                [...this.accounts],

            validators:

                [...this.validators],

            tokens:

                [...this.tokens]

        };

        this.metadata.stateRoot =

            crypto

                .createHash(
                    "sha256"
                )

                .update(

                    JSON.stringify(
                        snapshot
                    )

                )

                .digest("hex");

        return this.metadata
            .stateRoot;

    }

    stateRoot() {

        return this.metadata
            .stateRoot;

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return {

            accounts:
                [...this.accounts],

            validators:
                [...this.validators],

            tokens:
                [...this.tokens],

            metadata:
                this.metadata

        };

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

            validators:
                this.validators.size,

            tokens:
                this.tokens.size,

            height:
                this.metadata.height,

            stateRoot:
                this.metadata
                    .stateRoot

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

            height:
                this.metadata.height,

            accounts:
                this.accounts.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = State;
