
"use strict";

/*
====================================================
BXS NETWORK
BITCOIN BRIDGE ADAPTER
Version: 4.2.0
====================================================

Bitcoin adapter.

Requirements:
- Real Bitcoin client required.
- No generated transaction hashes.
- No fake confirmations.
- No automatic message acceptance.
- Transaction IDs are validated.
- Address validation delegated to the
  configured Bitcoin client.

Expected client methods:
  ping()
  height()
  balance(address)
  validateAddress(address)
  transfer(data)
  broadcast(transaction)
  send(message)
  receive(message)
  transaction(txid)
  block(height)
  receipt(txid)
  estimateFee(transaction)
  proof(txid)
====================================================
*/

const Adapter = require("./adapter");

class BitcoinAdapter extends Adapter {

    constructor(options = {}) {

        super({

            id: "bitcoin",

            name: "Bitcoin",

            chainId: options.chainId ?? 0,

            rpc:
                options.rpc ||
                "https://blockstream.info/api",

            explorer:
                options.explorer ||
                "https://blockstream.info",

            client: options.client

        });

        this.network =
            options.network || "mainnet";

        this.minimumConfirmations =
            options.minimumConfirmations ?? 6;

        if (
            !Number.isSafeInteger(this.minimumConfirmations) ||
            this.minimumConfirmations < 1
        ) {

            throw new Error(
                "INVALID_MINIMUM_CONFIRMATIONS"
            );

        }

        if (
            !["mainnet", "testnet", "signet", "regtest"]
                .includes(this.network)
        ) {

            throw new Error(
                "INVALID_BITCOIN_NETWORK"
            );

        }

    }

    // ==============================================
    // INTERNAL HELPERS
    // ==============================================

    _assertBitcoinNetwork() {

        this._assertConnected();

        this._assertClient();

    }

    _validateTxid(txid) {

        if (
            typeof txid !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(txid)
        ) {

            throw new Error(
                "INVALID_BITCOIN_TXID"
            );

        }

        return txid.toLowerCase();

    }

    _validateBlockHeight(height) {

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {

            throw new Error(
                "INVALID_BITCOIN_BLOCK_HEIGHT"
            );

        }

        return height;

    }

    async _validateBitcoinAddress(address) {

        this._validateAddress(address);

        this._assertClient();

        if (
            typeof this.client.validateAddress !== "function"
        ) {

            throw new Error(
                "BITCOIN_ADDRESS_VALIDATOR_REQUIRED"
            );

        }

        const result =
            await this.client.validateAddress(address);

        const valid =
            result === true ||
            result?.valid === true ||
            result?.isvalid === true;

        if (!valid) {

            throw new Error(
                "INVALID_BITCOIN_ADDRESS"
            );

        }

        if (
            result?.network &&
            result.network !== this.network
        ) {

            throw new Error(
                "BITCOIN_ADDRESS_NETWORK_MISMATCH"
            );

        }

        return address;

    }

    _normalizeTransactionResult(result) {

        if (typeof result === "string") {

            return {

                txid: this._validateTxid(result),

                status: "SUBMITTED"

            };

        }

        this._validateObject(
            result,
            "transaction result"
        );

        const txid =
            result.txid || result.hash;

        return {

            ...result,

            txid: this._validateTxid(txid)

        };

    }

    // ==============================================
    // HEIGHT
    // ==============================================

    async height() {

        this._assertBitcoinNetwork();

        const result =
            await this._execute("height");

        const height = Number(result);

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {

            throw new Error(
                "INVALID_BITCOIN_HEIGHT_RESPONSE"
            );

        }

        return height;

    }

    // ==============================================
    // BALANCE
    // ==============================================

    async balance(address) {

        this._assertBitcoinNetwork();

        await this._validateBitcoinAddress(address);

        const result =
            await this._execute("balance", address);

        if (
            typeof result !== "string" &&
            typeof result !== "number"
        ) {

            throw new Error(
                "INVALID_BITCOIN_BALANCE_RESPONSE"
            );

        }

        const value = String(result);

        if (
            !/^\d+(?:\.\d+)?$/.test(value)
        ) {

            throw new Error(
                "INVALID_BITCOIN_BALANCE_VALUE"
            );

        }

        return value;

    }

    // ==============================================
    // TRANSFER
    // ==============================================

    async transfer(data) {

        this._assertBitcoinNetwork();

        this._validateObject(data);

        await this._validateBitcoinAddress(data.to);

        this._validateAmount(data.amount);

        this.metrics.transfers++;

        try {

            const result =
                await this._execute("transfer", data);

            return this._normalizeTransactionResult(
                result
            );

        } catch (error) {

            this.metrics.failures++;

            throw error;

        }

    }

    // ==============================================
    // DEPOSIT
    // ==============================================

    async deposit(data) {

        this._assertBitcoinNetwork();

        this._validateObject(data);

        this._validateAddress(
            data.address,
            "deposit address"
        );

        await this._validateBitcoinAddress(
            data.address
        );

        this.metrics.deposits++;

        return this._execute(
            "deposit",
            data
        );

    }

    // ==============================================
    // WITHDRAW
    // ==============================================

    async withdraw(data) {

        this._assertBitcoinNetwork();

        this._validateObject(data);

        await this._validateBitcoinAddress(data.to);

        this._validateAmount(data.amount);

        this.metrics.withdrawals++;

        const result =
            await this._execute("withdraw", data);

        return this._normalizeTransactionResult(
            result
        );

    }

    // ==============================================
    // BROADCAST
    // ==============================================

    async broadcast(transaction) {

        this._assertBitcoinNetwork();

        if (
            typeof transaction !== "string" ||
            !transaction.trim()
        ) {

            throw new Error(
                "INVALID_RAW_BITCOIN_TRANSACTION"
            );

        }

        this.metrics.broadcasts++;

        const result =
            await this._execute(
                "broadcast",
                transaction
            );

        return this._validateTxid(
            typeof result === "string"
                ? result
                : result?.txid || result?.hash
        );

    }

    // ==============================================
    // SEND MESSAGE
    // ==============================================

    async send(message) {

        this._assertBitcoinNetwork();

        this._validateObject(message, "message");

        return this._execute(
            "send",
            message
        );

    }

    // ==============================================
    // RECEIVE MESSAGE
    // ==============================================

    async receive(message) {

        this._assertBitcoinNetwork();

        this._validateObject(message, "message");

        return this._execute(
            "receive",
            message
        );

    }

    // ==============================================
    // TRANSACTION
    // ==============================================

    async transaction(hash) {

        this._assertBitcoinNetwork();

        const txid =
            this._validateTxid(hash);

        return this._execute(
            "transaction",
            txid
        );

    }

    // ==============================================
    // BLOCK
    // ==============================================

    async block(height) {

        this._assertBitcoinNetwork();

        const blockHeight =
            this._validateBlockHeight(height);

        return this._execute(
            "block",
            blockHeight
        );

    }

    // ==============================================
    // RECEIPT
    // ==============================================

    async receipt(hash) {

        this._assertBitcoinNetwork();

        const txid =
            this._validateTxid(hash);

        const result =
            await this._execute(
                "receipt",
                txid
            );

        if (
            !result ||
            typeof result !== "object"
        ) {

            throw new Error(
                "INVALID_BITCOIN_RECEIPT"
            );

        }

        const confirmations =
            Number(result.confirmations ?? 0);

        if (
            !Number.isSafeInteger(confirmations) ||
            confirmations < 0
        ) {

            throw new Error(
                "INVALID_BITCOIN_CONFIRMATIONS"
            );

        }

        return {

            ...result,

            txid,

            confirmations,

            confirmed:
                confirmations >= this.minimumConfirmations

        };

    }

    // ==============================================
    // ESTIMATE FEE
    // ==============================================

    async estimateFee(transaction) {

        this._assertBitcoinNetwork();

        this._validateObject(
            transaction,
            "transaction"
        );

        const result =
            await this._execute(
                "estimateFee",
                transaction
            );

        const fee = Number(result);

        if (
            !Number.isFinite(fee) ||
            fee < 0
        ) {

            throw new Error(
                "INVALID_BITCOIN_FEE_ESTIMATE"
            );

        }

        return String(result);

    }

    // ==============================================
    // PROOF
    // ==============================================

    async proof(hash) {

        this._assertBitcoinNetwork();

        const txid =
            this._validateTxid(hash);

        const result =
            await this._execute(
                "proof",
                txid
            );

        if (
            !result ||
            typeof result !== "object"
        ) {

            throw new Error(
                "INVALID_BITCOIN_PROOF"
            );

        }

        return result;

    }

    // ==============================================
    // NETWORK STATUS
    // ==============================================

    status() {

        return {

            ...super.status(),

            network: this.network,

            minimumConfirmations:
                this.minimumConfirmations

        };

    }

}

// ================================================
// EXPORT
// ================================================

module.exports = BitcoinAdapter;
