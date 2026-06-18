"use strict";

/*
====================================================
BXS NETWORK
RESERVE ENGINE
Version: 2.0.0
====================================================
*/

const EventEmitter = require("events");

class ReserveEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.reserves =
            new Map();

        this.config =
            options.config;

    }

    /*
    ==========================================
    CREATE RESERVE
    ==========================================
    */

    allocate(
        reserveId,
        amount,
        metadata = {}
    ) {

        const reserve = {

            id:
                reserveId,

            balance:
                String(amount),

            locked:
                true,

            metadata,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.reserves.set(
            reserveId,
            reserve
        );

        this.emit(
            "reserve.created",
            reserve
        );

        return reserve;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        reserveId
    ) {

        return this.reserves.get(
            reserveId
        ) || null;

    }

    exists(
        reserveId
    ) {

        return this.reserves.has(
            reserveId
        );

    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    balance(
        reserveId
    ) {

        const reserve =
            this.get(
                reserveId
            );

        return reserve
            ? reserve.balance
            : "0";

    }

    /*
    ==========================================
    ADD FUNDS
    ==========================================
    */

    deposit(
        reserveId,
        amount
    ) {

        const reserve =
            this.get(
                reserveId
            );

        if (!reserve) {

            throw new Error(
                "Reserve not found"
            );

        }

        reserve.balance = (

            BigInt(
                reserve.balance
            ) +

            BigInt(
                amount
            )

        ).toString();

        reserve.updatedAt =
            Date.now();

        this.emit(
            "reserve.deposit",
            {
                reserveId,
                amount
            }
        );

        return reserve.balance;

    }

    /*
    ==========================================
    RELEASE FUNDS
    ==========================================
    */

    release(
        reserveId,
        amount
    ) {

        const reserve =
            this.get(
                reserveId
            );

        if (!reserve) {

            throw new Error(
                "Reserve not found"
            );

        }

        if (
            reserve.locked
        ) {

            throw new Error(
                "Reserve locked"
            );

        }

        const current =
            BigInt(
                reserve.balance
            );

        const value =
            BigInt(
                amount
            );

        if (
            value > current
        ) {

            throw new Error(
                "Insufficient reserve balance"
            );

        }

        reserve.balance = (

            current -
            value

        ).toString();

        reserve.updatedAt =
            Date.now();

        this.emit(
            "reserve.release",
            {
                reserveId,
                amount
            }
        );

        return reserve.balance;

    }

    /*
    ==========================================
    LOCK
    ==========================================
    */

    lock(
        reserveId
    ) {

        const reserve =
            this.get(
                reserveId
            );

        if (!reserve) {

            return false;

        }

        reserve.locked =
            true;

        reserve.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    UNLOCK
    ==========================================
    */

    unlock(
        reserveId
    ) {

        const reserve =
            this.get(
                reserveId
            );

        if (!reserve) {

            return false;

        }

        reserve.locked =
            false;

        reserve.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    transfer(
        fromReserve,
        toReserve,
        amount
    ) {

        this.release(
            fromReserve,
            amount
        );

        this.deposit(
            toReserve,
            amount
        );

        return true;

    }

    /*
    ==========================================
    TOTAL RESERVES
    ==========================================
    */

    totalBalance() {

        let total = 0n;

        for (

            const reserve

            of

            this.reserves.values()

        ) {

            total += BigInt(
                reserve.balance
            );

        }

        return total.toString();

    }

    /*
    ==========================================
    RESERVE RATIO
    ==========================================
    */

    reserveRatio(
        reserveId,
        treasuryBalance
    ) {

        const reserve =
            this.get(
                reserveId
            );

        if (
            !reserve
        ) {

            return 0;
        }

        const reserveBalance =
            BigInt(
                reserve.balance
            );

        const treasury =
            BigInt(
                treasuryBalance
            );

        if (
            treasury === 0n
        ) {

            return 0;
        }

        return Number(

            reserveBalance *
            10000n /

            treasury

        ) / 100;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.reserves.values()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            reserves:
                this.reserves.size,

            totalBalance:
                this.totalBalance(),

            locked:

                this.list()

                    .filter(
                        reserve =>
                            reserve.locked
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

            reserves:
                this.reserves.size,

            balance:
                this.totalBalance(),

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    ReserveEngine;
