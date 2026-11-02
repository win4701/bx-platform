
"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION VALIDATION ENGINE
Version: 4.2.0
=====================================================

Features:
- Transaction structure validation
- Transaction size limits
- Hash format validation
- Timestamp validation
- Amount and fee validation
- Nonce validation
- BXS wallet and contract prefix validation
- Asset validation
- Balance validation
- Blacklist validation
- Double-spend checks
- Optional cryptographic signature verification
- Safe hash generation
=====================================================
*/

const crypto = require("crypto");

class BXTransactionValidator {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new Error("INVALID_OPTIONS");
        }

        this.maxTransactionSize =
            options.maxTransactionSize ?? 65536;

        this.maxFutureTime =
            options.maxFutureTime ?? 300000;

        this.minFee =
            options.minFee ?? 0.0001;

        this.maxAmount =
            options.maxAmount ?? Number.MAX_SAFE_INTEGER;

        // Preserve compatibility with the original behavior.
        // Enable this when the caller supplies a real verifier.
        this.requireSignatureVerification =
            options.requireSignatureVerification ?? false;

        this.validateConfig();

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isSafeInteger(this.maxTransactionSize) ||
            this.maxTransactionSize < 1
        ) {
            throw new Error("INVALID_MAX_TRANSACTION_SIZE");
        }

        if (
            !Number.isSafeInteger(this.maxFutureTime) ||
            this.maxFutureTime < 0
        ) {
            throw new Error("INVALID_MAX_FUTURE_TIME");
        }

        if (
            typeof this.minFee !== "number" ||
            !Number.isFinite(this.minFee) ||
            this.minFee < 0
        ) {
            throw new Error("INVALID_MIN_FEE");
        }

        if (
            typeof this.maxAmount !== "number" ||
            !Number.isFinite(this.maxAmount) ||
            this.maxAmount <= 0
        ) {
            throw new Error("INVALID_MAX_AMOUNT");
        }

        if (
            typeof this.requireSignatureVerification !==
                "boolean"
        ) {
            throw new Error(
                "INVALID_SIGNATURE_VERIFICATION_OPTION"
            );
        }

        return true;

    }

    getConfig() {

        return {
            maxTransactionSize: this.maxTransactionSize,
            maxFutureTime: this.maxFutureTime,
            minFee: this.minFee,
            maxAmount: this.maxAmount,
            requireSignatureVerification:
                this.requireSignatureVerification
        };

    }

    /* =====================================================
       ERROR HELPER
    ===================================================== */

    createError(message, code) {

        const error = new Error(message);

        error.code = code;

        return error;

    }

    /* =====================================================
       NUMERIC HELPER
    ===================================================== */

    parseNumber(value) {

        if (
            typeof value !== "number" &&
            typeof value !== "string"
        ) {
            return NaN;
        }

        if (
            typeof value === "string" &&
            !value.trim()
        ) {
            return NaN;
        }

        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : NaN;

    }

    /* =====================================================
       MAIN VALIDATION
    ===================================================== */

    async validate(tx, context = {}) {

        try {

            this.validateStructure(tx);

            this.validateSize(tx);

            this.validateHash(tx);

            this.validateTimestamp(tx);

            this.validateAmount(tx);

            this.validateFee(tx);

            this.validateNonceFormat(tx);

            this.validateAddress(tx);

            this.validateAsset(tx, context);

            await this.validateNonce(tx, context);

            await this.validateBalance(tx, context);

            await this.validateBlacklist(tx, context);

            await this.validateDoubleSpend(tx, context);

            await this.validateSignature(tx, context);

            return {
                valid: true,
                code: "VALID",
                message: "Transaction is valid"
            };

        } catch (error) {

            return {
                valid: false,
                code: error.code || "INVALID",
                message:
                    error.message ||
                    "Transaction validation failed"
            };

        }

    }

    /* =====================================================
       STRUCTURE
    ===================================================== */

    validateStructure(tx) {

        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            throw this.createError(
                "Transaction must be an object",
                "INVALID_STRUCTURE"
            );
        }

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
                throw this.createError(
                    `Missing field: ${field}`,
                    "MISSING_FIELD"
                );
            }

        }

        return true;

    }

    /* =====================================================
       SIZE
    ===================================================== */

    validateSize(tx) {

        let serialized;

        try {

            serialized = JSON.stringify(tx);

        } catch {

            throw this.createError(
                "Transaction cannot be serialized",
                "INVALID_STRUCTURE"
            );

        }

        if (typeof serialized !== "string") {

            throw this.createError(
                "Invalid transaction serialization",
                "INVALID_STRUCTURE"
            );

        }

        const bytes = Buffer.byteLength(
            serialized,
            "utf8"
        );

        if (bytes > this.maxTransactionSize) {

            throw this.createError(
                "Transaction too large",
                "TX_TOO_LARGE"
            );

        }

        return true;

    }

    /* =====================================================
       HASH FORMAT
    ===================================================== */

    validateHash(tx) {

        if (
            typeof tx.hash !== "string" ||
            !/^[a-f0-9]{64}$/i.test(tx.hash)
        ) {
            throw this.createError(
                "Invalid transaction hash",
                "INVALID_HASH"
            );
        }

        return true;

    }

    /* =====================================================
       TIMESTAMP
    ===================================================== */

    validateTimestamp(tx) {

        if (
            typeof tx.timestamp !== "number" ||
            !Number.isSafeInteger(tx.timestamp) ||
            tx.timestamp <= 0
        ) {
            throw this.createError(
                "Invalid transaction timestamp",
                "INVALID_TIMESTAMP"
            );
        }

        const now = Date.now();

        if (
            tx.timestamp >
            now + this.maxFutureTime
        ) {
            throw this.createError(
                "Future timestamp detected",
                "INVALID_TIMESTAMP"
            );
        }

        return true;

    }

    /* =====================================================
       AMOUNT
    ===================================================== */

    validateAmount(tx) {

        const amount = this.parseNumber(tx.amount);

        if (
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            throw this.createError(
                "Invalid amount",
                "INVALID_AMOUNT"
            );
        }

        if (amount > this.maxAmount) {

            throw this.createError(
                "Amount exceeds limit",
                "AMOUNT_LIMIT"
            );

        }

        return true;

    }

    /* =====================================================
       FEE
    ===================================================== */

    validateFee(tx) {

        const fee = this.parseNumber(tx.fee);

        if (
            !Number.isFinite(fee) ||
            fee < this.minFee
        ) {
            throw this.createError(
                "Fee too low or invalid",
                "LOW_FEE"
            );
        }

        return true;

    }

    /* =====================================================
       NONCE FORMAT
    ===================================================== */

    validateNonceFormat(tx) {

        if (
            !Number.isSafeInteger(tx.nonce) ||
            tx.nonce < 0
        ) {
            throw this.createError(
                "Invalid nonce format",
                "INVALID_NONCE"
            );
        }

        return true;

    }

    /* =====================================================
       ADDRESS
    ===================================================== */

    validateAddress(tx) {

        /*
         * BXS address prefixes:
         * Wallet: bx
         * Smart contract: xb
         *
         * No address length or checksum is assumed here.
         */

        if (
            typeof tx.from !== "string" ||
            !tx.from.startsWith("bx") ||
            tx.from.trim() !== tx.from
        ) {
            throw this.createError(
                "Invalid sender wallet prefix",
                "INVALID_FROM"
            );
        }

        if (
            typeof tx.to !== "string" ||
            tx.to.trim() !== tx.to
        ) {
            throw this.createError(
                "Invalid receiver address",
                "INVALID_TO"
            );
        }

        const isWallet = tx.to.startsWith("bx");
        const isContract = tx.to.startsWith("xb");

        if (!isWallet && !isContract) {

            throw this.createError(
                "Invalid receiver address prefix",
                "INVALID_TO"
            );

        }

        return true;

    }

    /* =====================================================
       ASSET
    ===================================================== */

    validateAsset(tx, context) {

        const assets = context.assets ?? [];

        if (
            !Array.isArray(assets) ||
            typeof tx.asset !== "string" ||
            !tx.asset.trim() ||
            !assets.includes(tx.asset)
        ) {
            throw this.createError(
                "Unknown asset",
                "UNKNOWN_ASSET"
            );
        }

        return true;

    }

    /* =====================================================
       NONCE VALIDATION
    ===================================================== */

    async validateNonce(tx, context) {

        if (typeof context.getNonce !== "function") {
            return true;
        }

        const nonce = await context.getNonce(
            tx.from
        );

        if (
            nonce === undefined ||
            nonce === null
        ) {
            throw this.createError(
                "Confirmed nonce is unavailable",
                "NONCE_STATE_UNAVAILABLE"
            );
        }

        if (
            !Number.isSafeInteger(nonce) ||
            nonce < 0
        ) {
            throw this.createError(
                "Invalid confirmed nonce returned by context",
                "INVALID_NONCE_STATE"
            );
        }

        if (tx.nonce <= nonce) {

            throw this.createError(
                "Invalid nonce",
                "INVALID_NONCE"
            );

        }

        return true;

    }

    /* =====================================================
       BALANCE
    ===================================================== */

    async validateBalance(tx, context) {

        if (typeof context.getBalance !== "function") {
            return true;
        }

        const balance = await context.getBalance(
            tx.from,
            tx.asset
        );

        if (
            balance === undefined ||
            balance === null
        ) {
            throw this.createError(
                "Balance is unavailable",
                "BALANCE_UNAVAILABLE"
            );
        }

        const numericBalance =
            this.parseNumber(balance);

        const amount =
            this.parseNumber(tx.amount);

        const fee =
            this.parseNumber(tx.fee);

        const total = amount + fee;

        if (
            !Number.isFinite(numericBalance) ||
            numericBalance < 0
        ) {
            throw this.createError(
                "Invalid balance returned by context",
                "INVALID_BALANCE"
            );
        }

        if (
            !Number.isFinite(total) ||
            numericBalance < total
        ) {
            throw this.createError(
                "Insufficient balance",
                "INSUFFICIENT_FUNDS"
            );
        }

        return true;

    }

    /* =====================================================
       BLACKLIST
    ===================================================== */

    async validateBlacklist(tx, context) {

        if (typeof context.isBlacklisted !== "function") {
            return true;
        }

        const blocked = await context.isBlacklisted(
            tx.from
        );

        if (blocked !== false) {

            if (blocked !== true) {

                throw this.createError(
                    "Blacklist status is unavailable",
                    "BLACKLIST_CHECK_FAILED"
                );

            }

            throw this.createError(
                "Wallet blocked",
                "BLACKLISTED"
            );

        }

        return true;

    }

    /* =====================================================
       DOUBLE SPEND
    ===================================================== */

    async validateDoubleSpend(tx, context) {

        if (
            typeof context.hasPendingNonce !== "function"
        ) {
            return true;
        }

        const exists = await context.hasPendingNonce(
            tx.from,
            tx.nonce
        );

        if (exists !== false) {

            if (exists !== true) {

                throw this.createError(
                    "Pending nonce status is unavailable",
                    "DOUBLE_SPEND_CHECK_FAILED"
                );

            }

            throw this.createError(
                "Double spend attempt",
                "DOUBLE_SPEND"
            );

        }

        return true;

    }

    /* =====================================================
       SIGNATURE
    ===================================================== */

    async validateSignature(tx, context = {}) {

        if (
            typeof tx.signature !== "string" ||
            !tx.signature.trim()
        ) {
            throw this.createError(
                "Invalid signature",
                "INVALID_SIGNATURE"
            );
        }

        /*
         * A non-empty signature string does not prove
         * cryptographic validity.
         *
         * A real verifier must be supplied by the caller.
         */

        if (
            typeof context.verifySignature !== "function"
        ) {

            if (this.requireSignatureVerification) {

                throw this.createError(
                    "Signature verifier is required",
                    "SIGNATURE_VERIFIER_REQUIRED"
                );

            }

            return true;

        }

        const verified = await context.verifySignature(tx);

        if (verified !== true) {

            throw this.createError(
                "Cryptographic signature verification failed",
                "INVALID_SIGNATURE"
            );

        }

        return true;

    }

    /* =====================================================
       HASH GENERATOR
    ===================================================== */

    generateHash(payload) {

        if (
            payload === undefined ||
            payload === null
        ) {
            throw new TypeError(
                "Hash payload is required"
            );
        }

        let serialized;

        try {

            serialized = JSON.stringify(payload);

        } catch {

            throw new Error(
                "Payload cannot be serialized"
            );

        }

        if (typeof serialized !== "string") {

            throw new Error(
                "Invalid hash payload"
            );

        }

        return crypto
            .createHash("sha256")
            .update(serialized, "utf8")
            .digest("hex");

    }

}

/* =====================================================
   EXPORT
===================================================== */

const validator = new BXTransactionValidator();

module.exports = validator;

module.exports.BXTransactionValidator =
    BXTransactionValidator;
