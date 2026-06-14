"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION VALIDATION ENGINE
Version: 2.0.0
=====================================================
*/

const crypto = require("crypto");

class BXTransactionValidator {

    constructor(options = {}) {

        this.maxTransactionSize =
            options.maxTransactionSize || 65536;

        this.maxFutureTime =
            options.maxFutureTime || 300000;

        this.minFee =
            options.minFee || 0.0001;

        this.maxAmount =
            options.maxAmount || Number.MAX_SAFE_INTEGER;

    }

    /* =====================================================
       MAIN VALIDATION
    ===================================================== */

    async validate(tx, context = {}) {

        try {

            this.validateStructure(tx);

            this.validateHash(tx);

            this.validateTimestamp(tx);

            this.validateAmount(tx);

            this.validateFee(tx);

            this.validateAddress(tx);

            this.validateAsset(tx, context);

            await this.validateNonce(tx, context);

            await this.validateBalance(tx, context);

            await this.validateBlacklist(tx, context);

            await this.validateDoubleSpend(tx, context);

            await this.validateSignature(tx);

            return {

                valid: true,
                code: "VALID"

            };

        } catch (error) {

            return {

                valid: false,
                code: error.code || "INVALID",
                message: error.message

            };

        }

    }

    /* =====================================================
       STRUCTURE
    ===================================================== */

    validateStructure(tx) {

        const required = [

            "hash",
            "from",
            "to",
            "asset",
            "amount",
            "fee",
            "nonce",
            "timestamp",
            "signature"

        ];

        for (const field of required) {

            if (
                tx[field] === undefined ||
                tx[field] === null
            ) {

                const err =
                    new Error(
                        `Missing field: ${field}`
                    );

                err.code = "MISSING_FIELD";

                throw err;

            }

        }

    }

    /* =====================================================
       HASH
    ===================================================== */

    validateHash(tx) {

        if (

            !/^[a-f0-9]{64}$/i.test(
                tx.hash
            )

        ) {

            const err =
                new Error(
                    "Invalid transaction hash"
                );

            err.code = "INVALID_HASH";

            throw err;

        }

    }

    /* =====================================================
       TIMESTAMP
    ===================================================== */

    validateTimestamp(tx) {

        const now =
            Date.now();

        if (
            tx.timestamp >
            now + this.maxFutureTime
        ) {

            const err =
                new Error(
                    "Future timestamp detected"
                );

            err.code =
                "INVALID_TIMESTAMP";

            throw err;

        }

    }

    /* =====================================================
       AMOUNT
    ===================================================== */

    validateAmount(tx) {

        if (

            Number(tx.amount) <= 0

        ) {

            const err =
                new Error(
                    "Invalid amount"
                );

            err.code =
                "INVALID_AMOUNT";

            throw err;

        }

        if (

            Number(tx.amount) >
            this.maxAmount

        ) {

            const err =
                new Error(
                    "Amount exceeds limit"
                );

            err.code =
                "AMOUNT_LIMIT";

            throw err;

        }

    }

    /* =====================================================
       FEE
    ===================================================== */

    validateFee(tx) {

        if (

            Number(tx.fee) <
            this.minFee

        ) {

            const err =
                new Error(
                    "Fee too low"
                );

            err.code =
                "LOW_FEE";

            throw err;

        }

    }

    /* =====================================================
       ADDRESS
    ===================================================== */

    validateAddress(tx) {

        const pattern =
            /^BXS[a-zA-Z0-9]{30,80}$/;

        if (

            !pattern.test(tx.from)

        ) {

            const err =
                new Error(
                    "Invalid sender"
                );

            err.code =
                "INVALID_FROM";

            throw err;

        }

        if (

            !pattern.test(tx.to)

        ) {

            const err =
                new Error(
                    "Invalid receiver"
                );

            err.code =
                "INVALID_TO";

            throw err;

        }

    }

    /* =====================================================
       ASSET
    ===================================================== */

    validateAsset(tx, context) {

        const assets =
            context.assets || [];

        if (

            !assets.includes(
                tx.asset
            )

        ) {

            const err =
                new Error(
                    "Unknown asset"
                );

            err.code =
                "UNKNOWN_ASSET";

            throw err;

        }

    }

    /* =====================================================
       NONCE
    ===================================================== */

    async validateNonce(tx, context) {

        const nonce =
            await context.getNonce?.(
                tx.from
            );

        if (

            nonce !== undefined &&
            tx.nonce <= nonce

        ) {

            const err =
                new Error(
                    "Invalid nonce"
                );

            err.code =
                "INVALID_NONCE";

            throw err;

        }

    }

    /* =====================================================
       BALANCE
    ===================================================== */

    async validateBalance(tx, context) {

        const balance =
            await context.getBalance?.(

                tx.from,
                tx.asset

            );

        const total =
            Number(tx.amount) +
            Number(tx.fee);

        if (

            balance !== undefined &&
            balance < total

        ) {

            const err =
                new Error(
                    "Insufficient balance"
                );

            err.code =
                "INSUFFICIENT_FUNDS";

            throw err;

        }

    }

    /* =====================================================
       BLACKLIST
    ===================================================== */

    async validateBlacklist(tx, context) {

        const blocked =
            await context.isBlacklisted?.(

                tx.from

            );

        if (blocked) {

            const err =
                new Error(
                    "Wallet blocked"
                );

            err.code =
                "BLACKLISTED";

            throw err;

        }

    }

    /* =====================================================
       DOUBLE SPEND
    ===================================================== */

    async validateDoubleSpend(tx, context) {

        const exists =
            await context.hasPendingNonce?.(

                tx.from,
                tx.nonce

            );

        if (exists) {

            const err =
                new Error(
                    "Double spend attempt"
                );

            err.code =
                "DOUBLE_SPEND";

            throw err;

        }

    }

    /* =====================================================
       SIGNATURE
    ===================================================== */

    async validateSignature(tx) {

        if (

            !tx.signature ||
            tx.signature.length < 64

        ) {

            const err =
                new Error(
                    "Invalid signature"
                );

            err.code =
                "INVALID_SIGNATURE";

            throw err;

        }

        return true;

    }

    /* =====================================================
       SIZE
    ===================================================== */

    validateSize(tx) {

        const bytes =
            Buffer.byteLength(

                JSON.stringify(tx)

            );

        if (

            bytes >
            this.maxTransactionSize

        ) {

            const err =
                new Error(
                    "Transaction too large"
                );

            err.code =
                "TX_TOO_LARGE";

            throw err;

        }

    }

    /* =====================================================
       HASH GENERATOR
    ===================================================== */

    generateHash(payload) {

        return crypto
            .createHash("sha256")
            .update(
                JSON.stringify(payload)
            )
            .digest("hex");

    }

}

/* =====================================================
   EXPORT
=====================================================
*/

module.exports =
    new BXTransactionValidator();
