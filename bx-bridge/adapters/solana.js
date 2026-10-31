
"use strict";

/*
====================================================
BXS NETWORK
SOLANA BRIDGE ADAPTER
Version: 4.2.0
====================================================

Solana Mainnet:
  Network ID: 101

Address format:
  Base58 public key (32 bytes)

Transaction signature:
  Base58 signature (64 bytes)

Native token:
  SOL (9 decimal places)

Requires:
  ./adapter.js (V4.2)
  Real Solana RPC client

Expected client methods:
  ping() | height() | getBlockHeight()
  validateAddress(address)
  validateSignature(signature) [recommended]
  height()
  balance(address)
  transfer(data)
  deposit(data)
  withdraw(data)
  broadcast(transaction)
  send(message)
  receive(message)
  transaction(signature)
  block(slot)
  receipt(signature)
  token(address)
  nft(id)
  estimateFee(transaction)
  proof(signature)
====================================================
*/

const Adapter = require("./adapter");

class SolanaAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet-beta";

        const networks = {
            "mainnet-beta": {
                chainId: 101,
                rpc: "https://api.mainnet-beta.solana.com",
                explorer: "https://explorer.solana.com"
            },
            devnet: {
                chainId: 103,
                rpc: "https://api.devnet.solana.com",
                explorer: "https://explorer.solana.com"
            },
            testnet: {
                chainId: 102,
                rpc: "https://api.testnet.solana.com",
                explorer: "https://explorer.solana.com"
            }
        };

        if (!networks[network] && network !== "custom") {
            throw new TypeError("Unsupported Solana network");
        }

        const networkConfig = networks[network] || {};

        const chainId =
            options.chainId ?? networkConfig.chainId;

        if (!Number.isSafeInteger(chainId) || chainId <= 0) {
            throw new TypeError("Invalid Solana network ID");
        }

        super({
            id: "solana",
            name: "Solana",
            chainId,
            rpc: options.rpc || networkConfig.rpc,
            explorer: options.explorer || networkConfig.explorer,
            client: options.client
        });

        this.network = network;

        this.commitment = options.commitment || "finalized";

        if (!["processed", "confirmed", "finalized"].includes(this.commitment)) {
            throw new TypeError("Invalid Solana commitment level");
        }

        this.confirmationPolicy =
            options.confirmationPolicy || "finalized";

        if (!["confirmed", "finalized"].includes(this.confirmationPolicy)) {
            throw new TypeError("Invalid Solana confirmation policy");
        }
    }

    /*
    ==========================================
    CLIENT HELPERS
    ==========================================
    */

    _requireConnected() {
        this._assertClient();
        this._assertConnected();
    }

    _requireMethod(method) {
        this._assertClient();

        if (typeof this.client[method] !== "function") {
            const error = new Error(
                `Solana client method not implemented: ${method}`
            );

            error.code = "CLIENT_METHOD_NOT_IMPLEMENTED";
            throw error;
        }
    }

    async _request(method, ...args) {
        this._requireConnected();
        this._requireMethod(method);

        this.metrics.requests++;

        try {
            return await this.client[method](...args);
        } catch (error) {
            this.lastError = {
                message: error.message,
                code: error.code || "SOLANA_CLIENT_ERROR",
                timestamp: Date.now()
            };

            throw error;
        }
    }

    /*
    ==========================================
    ADDRESS VALIDATION
    ==========================================
    */

    _validateAddressFormat(address) {
        // Base58 alphabet excludes 0, O, I and l.
        if (
            typeof address !== "string" ||
            !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
        ) {
            const error = new Error("Invalid Solana address format");
            error.code = "INVALID_SOLANA_ADDRESS";
            throw error;
        }

        return address;
    }

    async _validateAddress(address) {
        this._validateAddressFormat(address);

        this._requireConnected();
        this._requireMethod("validateAddress");

        const result =
            await this.client.validateAddress(address);

        if (result !== true && result?.valid !== true) {
            const error = new Error("Solana address validation failed");
            error.code = "INVALID_SOLANA_ADDRESS";
            throw error;
        }

        return address;
    }

    /*
    ==========================================
    SIGNATURE VALIDATION
    ==========================================
    */

    _validateSignatureFormat(signature) {
        if (
            typeof signature !== "string" ||
            !/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature)
        ) {
            const error = new Error("Invalid Solana transaction signature");
            error.code = "INVALID_SOLANA_SIGNATURE";
            throw error;
        }

        return signature;
    }

    async _validateSignature(signature) {
        this._validateSignatureFormat(signature);

        // If supported, use the client's Base58/64-byte signature validator.
        if (typeof this.client?.validateSignature === "function") {
            const result =
                await this.client.validateSignature(signature);

            if (result !== true && result?.valid !== true) {
                const error = new Error(
                    "Solana signature validation failed"
                );

                error.code = "INVALID_SOLANA_SIGNATURE";
                throw error;
            }
        }

        return signature;
    }

    /*
    ==========================================
    AMOUNT VALIDATION
    ==========================================
    */

    _validateAmount(amount) {
        const value = String(amount);

        // SOL has 9 decimal places (lamports).
        if (
            !/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(value) ||
            !/[1-9]/.test(value)
        ) {
            const error = new Error(
                "Amount must be positive with at most 9 decimal places"
            );

            error.code = "INVALID_SOL_AMOUNT";
            throw error;
        }

        return value;
    }

    _validateTransactionData(data) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            const error = new Error("Transaction data must be an object");
            error.code = "INVALID_TRANSACTION_DATA";
            throw error;
        }

        if (!data.to) {
            const error = new Error("Destination address is required");
            error.code = "MISSING_DESTINATION";
            throw error;
        }

        if (data.amount === undefined || data.amount === null) {
            const error = new Error("Transaction amount is required");
            error.code = "MISSING_AMOUNT";
            throw error;
        }

        return data;
    }

    _normalizeTransactionResult(result) {
        const signature =
            typeof result === "string"
                ? result
                : result?.signature || result?.transactionSignature;

        this._validateSignatureFormat(signature);

        return {
            ...(typeof result === "object" && result !== null
                ? result
                : {}),
            signature,
            hash: signature,
            chainId: this.chainId,
            network: this.network
        };
    }

    /*
    ==========================================
    SLOT / BLOCK HEIGHT
    ==========================================
    */

    async height() {
        const result = await this._request("height");
        const slot = Number(result);

        if (!Number.isSafeInteger(slot) || slot < 0) {
            const error = new Error("Invalid Solana slot returned by client");
            error.code = "INVALID_SLOT";
            throw error;
        }

        return slot;
    }

    /*
    ==========================================
    SOL BALANCE
    ==========================================
    */

    async balance(address) {
        await this._validateAddress(address);

        const result = await this._request("balance", address);

        if (
            result === null ||
            result === undefined ||
            !/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(String(result))
        ) {
            const error = new Error("Invalid SOL balance returned by client");
            error.code = "INVALID_BALANCE";
            throw error;
        }

        return String(result);
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(data) {
        this._validateTransactionData(data);

        await this._validateAddress(data.to);
        this._validateAmount(data.amount);

        const result = await this._request("transfer", {
            ...data,
            amount: String(data.amount),
            chainId: this.chainId,
            network: this.network,
            commitment: this.commitment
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
    ==========================================
    */

    async deposit(data) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            const error = new Error("Deposit data must be an object");
            error.code = "INVALID_DEPOSIT_DATA";
            throw error;
        }

        const result = await this._request("deposit", {
            ...data,
            chainId: this.chainId,
            network: this.network,
            commitment: this.commitment
        });

        const normalized =
            this._normalizeTransactionResult(result);

        this.metrics.deposits++;

        return normalized;
    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(data) {
        this._validateTransactionData(data);

        await this._validateAddress(data.to);
        this._validateAmount(data.amount);

        const result = await this._request("withdraw", {
            ...data,
            amount: String(data.amount),
            chainId: this.chainId,
            network: this.network,
            commitment: this.commitment
        });

        const normalized =
            this._normalizeTransactionResult(result);

        this.metrics.withdrawals++;

        return normalized;
    }

    /*
    ==========================================
    BROADCAST TRANSACTION
    ==========================================
    */

    async broadcast(transaction) {
        if (
            typeof transaction !== "string" ||
            transaction.trim() === ""
        ) {
            const error = new Error(
                "Serialized Solana transaction is required"
            );

            error.code = "INVALID_RAW_TRANSACTION";
            throw error;
        }

        const result = await this._request(
            "broadcast",
            transaction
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
        if (
            !message ||
            typeof message !== "object" ||
            Array.isArray(message)
        ) {
            const error = new Error("Invalid bridge message");
            error.code = "INVALID_MESSAGE";
            throw error;
        }

        const result = await this._request("send", message);

        if (result !== true && result?.accepted !== true) {
            const error = new Error(
                "Solana client did not confirm message delivery"
            );

            error.code = "MESSAGE_NOT_ACCEPTED";
            throw error;
        }

        return result;
    }

    /*
    ==========================================
    RECEIVE BRIDGE MESSAGE
    ==========================================
    */

    async receive(message) {
        if (
            !message ||
            typeof message !== "object" ||
            Array.isArray(message)
        ) {
            const error = new Error("Invalid bridge message");
            error.code = "INVALID_MESSAGE";
            throw error;
        }

        const result = await this._request("receive", message);

        if (result !== true && result?.accepted !== true) {
            const error = new Error("Solana client rejected the message");
            error.code = "MESSAGE_REJECTED";
            throw error;
        }

        return result;
    }

    /*
    ==========================================
    TRANSACTION LOOKUP
    ==========================================
    */

    async transaction(signature) {
        await this._validateSignature(signature);

        return this._request("transaction", signature);
    }

    /*
    ==========================================
    BLOCK / SLOT LOOKUP
    ==========================================
    */

    async block(slot) {
        const blockSlot = Number(slot);

        if (
            !Number.isSafeInteger(blockSlot) ||
            blockSlot < 0
        ) {
            const error = new Error("Invalid Solana slot");
            error.code = "INVALID_SLOT";
            throw error;
        }

        return this._request("block", blockSlot);
    }

    /*
    ==========================================
    TRANSACTION RECEIPT
    ==========================================
    */

    async receipt(signature) {
        await this._validateSignature(signature);

        const result = await this._request("receipt", signature);

        if (!result) {
            return null;
        }

        const confirmationStatus =
            result.confirmationStatus || null;

        const finalized =
            result.finalized === true ||
            confirmationStatus === "finalized";

        const confirmed =
            finalized ||
            confirmationStatus === "confirmed";

        const transactionError =
            result.err ?? result.error ?? null;

        return {
            ...result,
            signature,
            hash: signature,
            confirmationStatus,
            confirmed,
            finalized,
            successful: transactionError === null,
            transactionError,
            finalityPolicy: {
                required: this.confirmationPolicy,
                met:
                    this.confirmationPolicy === "finalized"
                        ? finalized
                        : confirmed
            }
        };
    }

    /*
    ==========================================
    TOKEN LOOKUP
    ==========================================
    */

    async token(address) {
        await this._validateAddress(address);

        return this._request("token", address);
    }

    /*
    ==========================================
    NFT LOOKUP
    ==========================================
    */

    async nft(id) {
        if (
            (typeof id !== "string" && typeof id !== "number") ||
            String(id).trim() === ""
        ) {
            const error = new Error("Invalid Solana NFT identifier");
            error.code = "INVALID_NFT_ID";
            throw error;
        }

        return this._request("nft", id);
    }

    /*
    ==========================================
    FEE ESTIMATION
    ==========================================
    */

    async estimateFee(transaction) {
        if (
            !transaction ||
            typeof transaction !== "object" ||
            Array.isArray(transaction)
        ) {
            const error = new Error("Transaction object is required");
            error.code = "INVALID_TRANSACTION_DATA";
            throw error;
        }

        const result = await this._request(
            "estimateFee",
            {
                ...transaction,
                chainId: this.chainId,
                network: this.network
            }
        );

        if (result === null || result === undefined) {
            const error = new Error("Solana fee estimation failed");
            error.code = "FEE_ESTIMATION_FAILED";
            throw error;
        }

        return result;
    }

    /*
    ==========================================
    PROOF RETRIEVAL
    ==========================================
    */

    async proof(signature) {
        await this._validateSignature(signature);

        const result = await this._request("proof", signature);

        if (result === null || result === undefined) {
            return null;
        }

        if (
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            const error = new Error("Invalid Solana proof response");
            error.code = "INVALID_PROOF_RESPONSE";
            throw error;
        }

        // Retrieval only. Cryptographic verification is external.
        return result;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {
        return {
            ...super.status(),
            network: this.network,
            chainId: this.chainId,
            commitment: this.commitment,
            confirmationPolicy: this.confirmationPolicy,
            rpcConfigured: Boolean(this.rpc),
            explorer: this.explorer
        };
    }
}

module.exports = SolanaAdapter;
