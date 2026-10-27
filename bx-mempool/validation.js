"use strict";

/*
=====================================================
BXS NETWORK
TRANSACTION VALIDATION ENGINE
Version: 3.0.0
=====================================================
*/

const crypto = require("crypto");

class BXTransactionValidator {

    constructor(options = {}) {

        this.maxTransactionSize =
            options.maxTransactionSize ?? 65536;

        this.maxFutureTime =
            options.maxFutureTime ?? 300000;

        this.minFee =
            options.minFee ?? 0.0001;

        this.maxAmount =
            options.maxAmount ?? Number.MAX_SAFE_INTEGER;

        this.validateConfig();
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const validPositiveNumber = (value) =>
            Number.isFinite(value) && value > 0;

        if (!validPositiveNumber(this.maxTransactionSize)) {
            throw new Error("Invalid maxTransactionSize");
        }

        if (!validPositiveNumber(this.maxFutureTime)) {
            throw new Error("Invalid maxFutureTime");
        }

        if (!Number.isFinite(this.minFee) || this.minFee < 0) {
            throw new Error("Invalid minFee");
        }

        if (!validPositiveNumber(this.maxAmount)) {
            throw new Error("Invalid maxAmount");
        }

        return true;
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
                message: error.message || "Transaction validation failed"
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

        if (tx.timestamp > now + this.maxFutureTime) {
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

        const amount = Number(tx.amount);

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

        const fee = Number(tx.fee);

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

        const pattern = /^BXS[a-zA-Z0-9]{30,80}$/;

        if (
            typeof tx.from !== "string" ||
            !pattern.test(tx.from)
        ) {
            throw this.createError(
                "Invalid sender",
                "INVALID_FROM"
            );
        }

        if (
            typeof tx.to !== "string" ||
            !pattern.test(tx.to)
        ) {
            throw this.createError(
                "Invalid receiver",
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

        const nonce = await context.getNonce(tx.from);

        if (nonce === undefined || nonce === null) {
            return true;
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

        if (balance === undefined || balance === null) {
            return true;
        }

        const numericBalance = Number(balance);
        const amount = Number(tx.amount);
        const fee = Number(tx.fee);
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

        if (blocked) {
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

        if (typeof context.hasPendingNonce !== "function") {
            return true;
        }

        const exists = await context.hasPendingNonce(
            tx.from,
            tx.nonce
        );

        if (exists) {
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
            tx.signature.length < 64
        ) {
            throw this.createError(
                "Invalid signature",
                "INVALID_SIGNATURE"
            );
        }

        /*
         * Optional cryptographic verification.
         *
         * The application must provide a real verifier.
         * This validator does not assume a signature
         * algorithm or public-key format.
         */

        if (typeof context.verifySignature === "function") {

            const verified = await context.verifySignature(tx);

            if (verified !== true) {
                throw this.createError(
                    "Cryptographic signature verification failed",
                    "INVALID_SIGNATURE"
                );
            }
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

    /* =====================================================
       CONFIGURATION ACCESS
    ===================================================== */

    getConfig() {

        return {
            maxTransactionSize: this.maxTransactionSize,
            maxFutureTime: this.maxFutureTime,
            minFee: this.minFee,
            maxAmount: this.maxAmount
        };
    }

}

/* =====================================================
   EXPORT
=====================================================
*/

const validator = new BXTransactionValidator();

module.exports = validator;

// Preserve access to the constructor for custom instances.
module.exports.BXTransactionValidator = BXTransactionValidator;
