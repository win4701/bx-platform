
"use strict";

/*
====================================================
BXS NETWORK
OPTIMISM BRIDGE ADAPTER
Version: 4.2.0
====================================================

Client contract:
- height()
- balance(address)
- validateAddress(address)
- transfer(data)
- broadcast(rawTransaction)
- transaction(txHash)
- block(height)
- receipt(txHash)
- token(address)
- nft(id)
- estimateGas(transaction) OR estimateFee(transaction)
- proof(txHash)

Optional:
- getChainId()
- ping()
- disconnect()
- send(message)

Network:
- Optimism Mainnet: chainId 10
- Optimism Sepolia: chainId 11155420

Amounts:
- ETH uses 18 decimal places.
- Use BigInt / base units in transaction signing.
====================================================
*/

const Adapter = require("./adapter");

class OptimismAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                chainId: 10,
                rpc: "https://mainnet.optimism.io",
                explorer: "https://optimistic.etherscan.io"
            },
            sepolia: {
                chainId: 11155420,
                rpc: "https://sepolia.optimism.io",
                explorer: "https://sepolia-optimism.etherscan.io"
            }
        };

        if (!networks[network] && !options.rpc) {
            throw new Error(`Unsupported Optimism network: ${network}`);
        }

        const selected = networks[network] || {};

        super({
            id: "optimism",
            name: "Optimism",
            chainId: options.chainId ?? selected.chainId ?? null,
            rpc: options.rpc || selected.rpc,
            explorer: options.explorer || selected.explorer
        });

        this.client = options.client || null;
        this.network = network;

        this.confirmationDepth =
            options.confirmationDepth ?? 12;

        if (
            !Number.isInteger(this.confirmationDepth) ||
            this.confirmationDepth < 1
        ) {
            throw new Error("Invalid Optimism confirmationDepth");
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
            throw new Error("Optimism client is not configured");
        }

        if (typeof this._assertConnected === "function") {
            this._assertConnected();
        } else if (!this.connected) {
            throw new Error("Optimism adapter is not connected");
        }
    }

    async _call(method, ...args) {
        this._assertReady();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `Optimism client method not implemented: ${method}`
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
            !/^0x[a-fA-F0-9]{40}$/.test(address)
        ) {
            throw new Error("Invalid Optimism address format");
        }

        const result = await this._call(
            "validateAddress",
            address
        );

        if (result !== true && result?.valid !== true) {
            throw new Error("Optimism address validation failed");
        }

        return address;
    }

    _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            !/^0x[a-fA-F0-9]{64}$/.test(hash)
        ) {
            throw new Error("Invalid Optimism transaction hash");
        }

        return hash.toLowerCase();
    }

    _validateAmount(amount) {
        const value = String(amount);

        if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value)) {
            throw new Error("Invalid ETH amount precision");
        }

        const [whole, fraction = ""] = value.split(".");
        const wei =
            BigInt(whole) * (10n ** 18n) +
            BigInt(fraction.padEnd(18, "0"));

        if (wei <= 0n) {
            throw new Error("Amount must be greater than zero");
        }

        return value;
    }

    _validateHeight(height) {
        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new Error("Invalid Optimism block height");
        }

        return height;
    }

    _normalizeTransactionResult(result) {
        if (!result || typeof result !== "object") {
            throw new Error("Invalid Optimism transaction result");
        }

        const hash =
            result.hash ||
            result.transactionHash ||
            result.txHash;

        if (!hash) {
            throw new Error("Optimism transaction result has no hash");
        }

        this._validateHash(hash);

        return {
            ...result,
            hash: hash.toLowerCase()
        };
    }

    /*
    ==========================================
    CHAIN ID VERIFICATION
    ==========================================
    */

    async verifyChainId() {
        const result = await this._call("getChainId");

        const actualChainId = Number(
            typeof result === "object"
                ? result.chainId
                : result
        );

        if (
            !Number.isSafeInteger(actualChainId) ||
            actualChainId !== Number(this.chainId)
        ) {
            throw new Error(
                `Optimism chain mismatch: expected ${this.chainId}, received ${actualChainId}`
            );
        }

        return true;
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
            throw new Error("Invalid Optimism block height response");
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
            throw new Error("Optimism balance response is empty");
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
            !/^0x(?:[a-fA-F0-9]{2})+$/.test(rawTransaction)
        ) {
            throw new Error(
                "Raw Optimism transaction must be 0x-prefixed hexadecimal"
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

        // Central BXS pipeline must verify signatures,
        // replay protection, source proof and L2 finality.
        throw new Error(
            "Optimism receive is not implemented. " +
            "Use the BXS message verification pipeline."
        );
    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(hash) {
        this._validateHash(hash);

        return this._call(
            "transaction",
            hash.toLowerCase()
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

    async receipt(hash) {
        this._validateHash(hash);

        const result = await this._call(
            "receipt",
            hash.toLowerCase()
        );

        if (!result || typeof result !== "object") {
            return null;
        }

        const confirmations = Number(result.confirmations);

        const validConfirmations =
            Number.isSafeInteger(confirmations) &&
            confirmations >= 0;

        const status =
            result.status === undefined ||
            result.status === null
                ? null
                : Number(result.status);

        return {
            ...result,
            hash: hash.toLowerCase(),
            confirmations: validConfirmations
                ? confirmations
                : null,
            confirmed:
                validConfirmations &&
                confirmations >= this.confirmationDepth,
            successful:
                status === null
                    ? null
                    : status === 1,
            confirmationDepth: this.confirmationDepth,
            finalityPolicy: "optimism-l2-and-l1-finality-required"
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
            throw new TypeError("Invalid NFT identifier");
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

        this._assertReady();

        const method =
            typeof this.client.estimateGas === "function"
                ? "estimateGas"
                : "estimateFee";

        if (typeof this.client[method] !== "function") {
            throw new Error("Optimism fee estimation is unavailable");
        }

        return this._call(method, transaction);
    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof(hash) {
        this._validateHash(hash);

        const result = await this._call(
            "proof",
            hash.toLowerCase()
        );

        if (!result || typeof result !== "object") {
            throw new Error("Optimism proof is unavailable");
        }

        // Proof retrieval only.
        // BXS must verify the proof cryptographically and
        // apply the required L2/L1 finality policy.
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
            adapter: "optimism",
            network: this.network,
            chainId: this.chainId,
            confirmationDepth: this.confirmationDepth,
            clientConfigured: Boolean(this.client),
            connected: Boolean(this.connected),
            finalityPolicy: "optimism-l2-and-l1-finality-required"
        };
    }
}

module.exports = OptimismAdapter;
