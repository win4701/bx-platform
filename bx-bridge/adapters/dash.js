
"use strict";

/*
====================================================
BXS NETWORK
DASH BRIDGE ADAPTER
Version: 4.2.0
====================================================

Client contract:
- height()
- balance(address)
- validateAddress(address)
- transfer(data)
- broadcast(rawTransaction)
- transaction(txid)
- block(height)
- receipt(txid)
- estimateFee(transaction)
- proof(txid)

Optional:
- ping()
- disconnect()
- send(message)

DASH:
1 DASH = 100,000,000 duffs.
Use integer duffs / BigInt in signing operations.
====================================================
*/

const Adapter = require("./adapter");

class DashAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                chainId: 5,
                rpc: null,
                explorer: "https://explorer.dash.org"
            },
            testnet: {
                chainId: 6,
                rpc: null,
                explorer: "https://testnet-insight.dash.org"
            },
            regtest: {
                chainId: 7,
                rpc: null,
                explorer: null
            }
        };

        if (!networks[network] && !options.rpc) {
            throw new Error(`Unsupported Dash network: ${network}`);
        }

        const selected = networks[network] || {};

        super({
            id: "dash",
            name: "Dash",
            chainId: options.chainId ?? selected.chainId ?? null,
            rpc: options.rpc || selected.rpc,
            explorer: options.explorer || selected.explorer
        });

        this.client = options.client || null;
        this.network = network;

        this.confirmationDepth =
            options.confirmationDepth ?? 6;

        if (
            !Number.isInteger(this.confirmationDepth) ||
            this.confirmationDepth < 1
        ) {
            throw new Error("Invalid Dash confirmationDepth");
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
            throw new Error("Dash client is not configured");
        }

        if (typeof this._assertConnected === "function") {
            this._assertConnected();
        } else if (!this.connected) {
            throw new Error("Dash adapter is not connected");
        }
    }

    async _call(method, ...args) {
        this._assertReady();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `Dash client method not implemented: ${method}`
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

    async _validateAddress(address) {
        if (
            typeof address !== "string" ||
            address.length < 26 ||
            address.length > 64
        ) {
            throw new Error("Invalid Dash address format");
        }

        const result = await this._call(
            "validateAddress",
            address
        );

        if (result !== true && result?.valid !== true) {
            throw new Error("Dash address validation failed");
        }

        if (
            result?.network &&
            result.network !== this.network
        ) {
            throw new Error("Dash address network mismatch");
        }

        return address;
    }

    _validateTransactionId(txid) {
        if (
            typeof txid !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(txid)
        ) {
            throw new Error("Invalid Dash transaction ID");
        }

        return txid.toLowerCase();
    }

    _validateAmount(amount) {
        const value = String(amount);

        // DASH supports up to 8 decimal places.
        if (!/^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(value)) {
            throw new Error("Invalid DASH amount precision");
        }

        const [whole, fraction = ""] = value.split(".");

        const duffs =
            BigInt(whole) * 100000000n +
            BigInt(fraction.padEnd(8, "0"));

        if (duffs <= 0n) {
            throw new Error("Amount must be greater than zero");
        }

        return value;
    }

    _validateHeight(height) {
        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new Error("Invalid Dash block height");
        }

        return height;
    }

    _normalizeTransactionResult(result) {
        if (!result || typeof result !== "object") {
            throw new Error("Invalid Dash transaction result");
        }

        const txid =
            result.txid ||
            result.txId ||
            result.transactionHash ||
            result.hash;

        if (!txid) {
            throw new Error("Dash transaction result has no txid");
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
                ? result.height ?? result.blockHeight
                : result
        );

        if (!Number.isSafeInteger(height) || height < 0) {
            throw new Error("Invalid Dash block height response");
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

        if (result === null || result === undefined) {
            throw new Error("Dash balance response is empty");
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

        const result = await this._call("transfer", {
            ...data,
            amount
        });

        const normalized =
            this._normalizeTransactionResult(result);

        this.metrics.transfers++;

        return normalized;
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {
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
        const result = await this.transfer(data);

        this.metrics.withdrawals++;

        return result;
    }

    /*
    ==========================================
    BROADCAST
    ==========================================
    */

    async broadcast(rawTransaction) {
        if (
            typeof rawTransaction !== "string" ||
            !/^(?:[a-fA-F0-9]{2})+$/.test(rawTransaction)
        ) {
            throw new Error(
                "Raw Dash transaction must be non-empty hexadecimal"
            );
        }

        const result = await this._call(
            "broadcast",
            rawTransaction
        );

        const normalized =
            this._normalizeTransactionResult(result);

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

        // BXS must verify signatures, source proof,
        // finality and replay protection centrally.
        throw new Error(
            "Dash receive is not implemented. " +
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

        return this._call(
            "transaction",
            txid.toLowerCase()
        );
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

        const result = await this._call(
            "receipt",
            txid.toLowerCase()
        );

        if (!result || typeof result !== "object") {
            return null;
        }

        const confirmations = Number(result.confirmations);

        const validConfirmations =
            Number.isSafeInteger(confirmations) &&
            confirmations >= 0;

        return {
            ...result,
            txid: txid.toLowerCase(),
            confirmations: validConfirmations
                ? confirmations
                : null,
            confirmed:
                validConfirmations &&
                confirmations >= this.confirmationDepth,
            confirmationDepth: this.confirmationDepth
        };
    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token() {
        throw new Error(
            "Dash native adapter does not provide an EVM-style token interface"
        );
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft() {
        throw new Error(
            "Dash native adapter does not provide a standard NFT interface"
        );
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

        if (result === null || result === undefined) {
            throw new Error("Dash fee estimate is unavailable");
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

        const result = await this._call(
            "proof",
            txid.toLowerCase()
        );

        if (!result || typeof result !== "object") {
            throw new Error("Dash proof is unavailable");
        }

        // Retrieval only. Merkle proof verification belongs
        // to the BXS verification layer.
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
            adapter: "dash",
            network: this.network,
            chainId: this.chainId,
            confirmationDepth: this.confirmationDepth,
            clientConfigured: Boolean(this.client),
            connected: Boolean(this.connected)
        };
    }
}

module.exports = DashAdapter;
