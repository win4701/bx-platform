
"use strict";

/*
====================================================
BXS NETWORK
TRON BRIDGE ADAPTER
Version: 4.2.0
====================================================

Client contract:
- height()
- balance(address)
- validateAddress(address)
- transfer(data)
- broadcast(transaction)
- send(message)
- transaction(txid)
- block(height)
- receipt(txid)
- token(address)
- nft(id)
- estimateFee(transaction)
- proof(txid)

Optional:
- ping()
- disconnect()
- validateTransactionId(txid)
====================================================
*/

const Adapter = require("./adapter");

class TronAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                chainId: 728126428,
                rpc: "https://api.trongrid.io",
                explorer: "https://tronscan.org"
            },
            nile: {
                chainId: 3448148188,
                rpc: "https://nile.trongrid.io",
                explorer: "https://nile.tronscan.org"
            },
            shasta: {
                chainId: 2494104990,
                rpc: "https://api.shasta.trongrid.io",
                explorer: "https://shasta.tronscan.org"
            }
        };

        if (!networks[network] && !options.rpc) {
            throw new Error(`Unsupported TRON network: ${network}`);
        }

        const selected = networks[network] || {};

        super({
            id: "tron",
            name: "TRON",
            chainId: options.chainId ?? selected.chainId ?? null,
            rpc: options.rpc || selected.rpc,
            explorer: options.explorer || selected.explorer
        });

        this.client = options.client || null;
        this.network = network;

        this.confirmationDepth =
            options.confirmationDepth ?? 20;

        if (
            !Number.isInteger(this.confirmationDepth) ||
            this.confirmationDepth < 1
        ) {
            throw new Error("Invalid TRON confirmationDepth");
        }

        this.metrics = this.metrics || {};
        this.metrics.requests ??= 0;
        this.metrics.transfers ??= 0;
        this.metrics.deposits ??= 0;
        this.metrics.withdrawals ??= 0;
        this.metrics.broadcasts ??= 0;
        this.metrics.failures ??= 0;
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    _assertReady() {
        if (!this.client) {
            throw new Error("TRON client is not configured");
        }

        if (typeof this._assertConnected === "function") {
            this._assertConnected();
        } else if (!this.connected) {
            throw new Error("TRON adapter is not connected");
        }
    }

    async _call(method, ...args) {
        this._assertReady();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `TRON client method not implemented: ${method}`
            );
        }

        this.metrics.requests++;

        try {
            return await this.client[method](...args);
        } catch (error) {
            this.metrics.failures++;
            throw error;
        }
    }

    _validateAddressFormat(address) {
        if (typeof address !== "string") {
            throw new TypeError("TRON address must be a string");
        }

        // TRON Base58Check addresses normally begin with T.
        if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
            throw new Error("Invalid TRON address format");
        }

        return address;
    }

    async _validateAddress(address) {
        this._validateAddressFormat(address);

        const result = await this._call(
            "validateAddress",
            address
        );

        if (result !== true && result?.valid !== true) {
            throw new Error("TRON address validation failed");
        }

        return address;
    }

    _validateTransactionId(txid) {
        if (
            typeof txid !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(txid)
        ) {
            throw new Error("Invalid TRON transaction ID");
        }

        return txid.toLowerCase();
    }

    _validateAmount(amount) {
        const value = String(amount);

        // Native TRX has 6 decimal places.
        if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value)) {
            throw new Error("Invalid TRX amount precision");
        }

        if (Number(value) <= 0) {
            throw new Error("Amount must be greater than zero");
        }

        return value;
    }

    _validateHeight(height) {
        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new Error("Invalid TRON block height");
        }

        return height;
    }

    _normalizeTransactionResult(result) {
        if (!result || typeof result !== "object") {
            throw new Error("Invalid TRON transaction result");
        }

        const txid =
            result.txid ||
            result.txID ||
            result.transactionHash ||
            result.hash;

        if (!txid) {
            throw new Error("TRON transaction result has no txid");
        }

        this._validateTransactionId(txid);

        return {
            ...result,
            txid: txid.toLowerCase()
        };
    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {
        const result = await this._call("height");

        const height = Number(
            typeof result === "object"
                ? result.height ?? result.blockNumber
                : result
        );

        if (!Number.isSafeInteger(height) || height < 0) {
            throw new Error("Invalid TRON block height response");
        }

        return height;
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address) {
        await this._validateAddress(address);

        const result = await this._call("balance", address);

        if (
            result === null ||
            result === undefined
        ) {
            throw new Error("TRON balance response is empty");
        }

        return result;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(data = {}) {
        if (!data || typeof data !== "object") {
            throw new TypeError("Transfer data is required");
        }

        await this._validateAddress(data.to);

        const amount = this._validateAmount(data.amount);

        const payload = {
            ...data,
            amount
        };

        const result = await this._call("transfer", payload);
        const normalized = this._normalizeTransactionResult(result);

        this.metrics.transfers++;

        return normalized;
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {
        if (!data || typeof data !== "object") {
            throw new TypeError("Deposit data is required");
        }

        // Deposit is an on-chain transfer in this adapter.
        const result = await this.transfer(data);

        this.metrics.deposits++;

        return result;
    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(data = {}) {
        if (!data || typeof data !== "object") {
            throw new TypeError("Withdrawal data is required");
        }

        const result = await this.transfer(data);

        this.metrics.withdrawals++;

        return result;
    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(transaction) {
        if (
            typeof transaction !== "string" ||
            transaction.length === 0
        ) {
            throw new Error("Serialized TRON transaction is required");
        }

        const result = await this._call(
            "broadcast",
            transaction
        );

        const normalized = this._normalizeTransactionResult(result);

        this.metrics.broadcasts++;

        return normalized;
    }

    /*
    ==========================================
    SEND BRIDGE MESSAGE
    ==========================================
    */

    async send(message) {
        if (!message || typeof message !== "object") {
            throw new TypeError("Bridge message is required");
        }

        if (!message.id || !message.hash) {
            throw new Error("Bridge message id and hash are required");
        }

        return this._call("send", message);
    }

    /*
    ==========================================
    RECEIVE BRIDGE MESSAGE
    ==========================================
    */

    async receive(message) {
        if (!message || typeof message !== "object") {
            throw new TypeError("Bridge message is required");
        }

        if (!message.id || !message.hash) {
            throw new Error("Bridge message id and hash are required");
        }

        // Receiving must be handled by the bridge message
        // verification and replay-protection layer.
        throw new Error(
            "TRON receive is not implemented. " +
            "Use the BXS message verification pipeline."
        );
    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(txid) {
        this._validateTransactionId(txid);

        return this._call("transaction", txid);
    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(height) {
        this._validateHeight(height);

        return this._call("block", height);
    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(txid) {
        this._validateTransactionId(txid);

        const result = await this._call("receipt", txid);

        if (!result || typeof result !== "object") {
            return null;
        }

        const confirmations = Number(result.confirmations);

        const hasConfirmations =
            Number.isSafeInteger(confirmations) &&
            confirmations >= 0;

        return {
            ...result,
            txid: txid.toLowerCase(),
            confirmations: hasConfirmations
                ? confirmations
                : null,
            confirmed:
                hasConfirmations &&
                confirmations >= this.confirmationDepth,
            confirmationDepth: this.confirmationDepth
        };
    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token(address) {
        await this._validateAddress(address);

        return this._call("token", address);
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(id) {
        if (
            typeof id !== "string" &&
            typeof id !== "number"
        ) {
            throw new TypeError("Invalid TRON NFT identifier");
        }

        return this._call("nft", id);
    }

    /*
    ==========================================
    ESTIMATE FEE
    ==========================================
    */

    async estimateFee(transaction) {
        if (!transaction || typeof transaction !== "object") {
            throw new TypeError("Transaction data is required");
        }

        const result = await this._call(
            "estimateFee",
            transaction
        );

        if (
            result === null ||
            result === undefined
        ) {
            throw new Error("TRON fee estimate is unavailable");
        }

        return result;
    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof(txid) {
        this._validateTransactionId(txid);

        const result = await this._call("proof", txid);

        if (!result || typeof result !== "object") {
            throw new Error("TRON proof is unavailable");
        }

        // This retrieves a proof only.
        // Cryptographic proof verification must happen
        // in the BXS verification layer.
        return result;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {
        const baseStatus =
            typeof super.status === "function"
                ? super.status()
                : {};

        return {
            ...baseStatus,
            adapter: "tron",
            network: this.network,
            chainId: this.chainId,
            confirmationDepth: this.confirmationDepth,
            clientConfigured: Boolean(this.client),
            connected: Boolean(this.connected)
        };
    }
}

module.exports = TronAdapter;
