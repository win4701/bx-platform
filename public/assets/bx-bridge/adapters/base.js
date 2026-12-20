
"use strict";

/*
====================================================
BXS NETWORK
BASE BRIDGE ADAPTER
Version: 4.2.0
====================================================

Base is an EVM-compatible Layer 2 network.

Mainnet chainId: 8453
Sepolia chainId: 84532

Requires:
- ./adapter.js (V4.2)
- A real Base RPC client
- Client-side address validation
- Real transaction and receipt verification

No fake transaction hashes.
No simulated transfers.
No automatic message acceptance.
====================================================
*/

const Adapter = require("./adapter");

class BaseAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";

        const defaultChainIds = {
            mainnet: 8453,
            sepolia: 84532
        };

        if (
            !["mainnet", "sepolia", "custom"].includes(network)
        ) {
            throw new TypeError("Unsupported Base network");
        }

        const chainId =
            options.chainId ??
            defaultChainIds[network];

        if (!Number.isSafeInteger(chainId) || chainId <= 0) {
            throw new TypeError("Invalid Base chainId");
        }

        super({
            id: "base",
            name: "Base",
            chainId,
            rpc: options.rpc || (
                network === "sepolia"
                    ? "https://sepolia.base.org"
                    : "https://mainnet.base.org"
            ),
            explorer: options.explorer || (
                network === "sepolia"
                    ? "https://sepolia.basescan.org"
                    : "https://basescan.org"
            ),
            client: options.client
        });

        this.network = network;

        this.confirmationDepth =
            options.confirmationDepth ?? 12;

        if (
            !Number.isSafeInteger(this.confirmationDepth) ||
            this.confirmationDepth < 1
        ) {
            throw new TypeError("Invalid confirmationDepth");
        }
    }

    /*
    ==========================================
    CLIENT / CONNECTION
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
                `Base client method not implemented: ${method}`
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
                code: error.code || "BASE_CLIENT_ERROR",
                timestamp: Date.now()
            };

            throw error;
        }
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateAddressFormat(address) {
        if (
            typeof address !== "string" ||
            !/^0x[a-fA-F0-9]{40}$/.test(address)
        ) {
            const error = new Error("Invalid Base address format");
            error.code = "INVALID_BASE_ADDRESS";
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
            const error = new Error("Base address validation failed");
            error.code = "INVALID_BASE_ADDRESS";
            throw error;
        }

        if (
            result &&
            typeof result === "object" &&
            result.chainId !== undefined &&
            Number(result.chainId) !== this.chainId
        ) {
            const error = new Error(
                "Address validation returned a different chainId"
            );

            error.code = "CHAIN_ID_MISMATCH";
            throw error;
        }

        return address;
    }

    _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            !/^0x[a-fA-F0-9]{64}$/.test(hash)
        ) {
            const error = new Error("Invalid Base transaction hash");
            error.code = "INVALID_TRANSACTION_HASH";
            throw error;
        }

        return hash;
    }

    _validateAmount(amount) {
        const value = String(amount);

        if (
            !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value) ||
            !/[1-9]/.test(value)
        ) {
            const error = new Error(
                "Amount must be positive with at most 18 decimal places"
            );

            error.code = "INVALID_AMOUNT";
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
            const error = new Error("Transaction destination is required");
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
        const hash =
            typeof result === "string"
                ? result
                : result?.hash || result?.transactionHash;

        this._validateHash(hash);

        return {
            ...(typeof result === "object" && result !== null
                ? result
                : {}),
            hash,
            chainId: this.chainId
        };
    }

    /*
    ==========================================
    BLOCK HEIGHT
    ==========================================
    */

    async height() {
        const result = await this._request("height");
        const height = Number(result);

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            const error = new Error("Invalid Base block height");
            error.code = "INVALID_BLOCK_HEIGHT";
            throw error;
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

        const result = await this._request("balance", address);

        if (
            result === null ||
            result === undefined ||
            !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(String(result))
        ) {
            const error = new Error("Invalid Base balance response");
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
            chainId: this.chainId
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
            chainId: this.chainId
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
            chainId: this.chainId
        });

        const normalized =
            this._normalizeTransactionResult(result);

        this.metrics.withdrawals++;

        return normalized;
    }

    /*
    ==========================================
    BROADCAST RAW TRANSACTION
    ==========================================
    */

    async broadcast(rawTransaction) {
        if (
            typeof rawTransaction !== "string" ||
            !/^0x(?:[a-fA-F0-9]{2})+$/.test(rawTransaction)
        ) {
            const error = new Error(
                "Raw transaction must be valid hexadecimal data"
            );

            error.code = "INVALID_RAW_TRANSACTION";
            throw error;
        }

        const result = await this._request(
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
                "Base client did not confirm message delivery"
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
            const error = new Error("Base client rejected the message");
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

    async transaction(hash) {
        this._validateHash(hash);

        return this._request("transaction", hash);
    }

    /*
    ==========================================
    BLOCK LOOKUP
    ==========================================
    */

    async block(height) {
        const blockHeight = Number(height);

        if (
            !Number.isSafeInteger(blockHeight) ||
            blockHeight < 0
        ) {
            const error = new Error("Invalid block height");
            error.code = "INVALID_BLOCK_HEIGHT";
            throw error;
        }

        return this._request("block", blockHeight);
    }

    /*
    ==========================================
    TRANSACTION RECEIPT
    ==========================================
    */

    async receipt(hash) {
        this._validateHash(hash);

        const result = await this._request("receipt", hash);

        if (!result) {
            return null;
        }

        const confirmations = Number(
            result.confirmations ?? 0
        );

        if (
            !Number.isSafeInteger(confirmations) ||
            confirmations < 0
        ) {
            const error = new Error(
                "Invalid receipt confirmation count"
            );

            error.code = "INVALID_CONFIRMATIONS";
            throw error;
        }

        return {
            ...result,
            hash,
            confirmations,
            confirmed: confirmations >= this.confirmationDepth,
            finalityPolicy: {
                requiredConfirmations: this.confirmationDepth,
                met: confirmations >= this.confirmationDepth
            }
        };
    }

    /*
    ==========================================
    ERC-20 TOKEN
    ==========================================
    */

    async token(address) {
        await this._validateAddress(address);

        return this._request("token", address);
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(id) {
        if (
            (typeof id !== "string" && typeof id !== "number") ||
            String(id).trim() === ""
        ) {
            const error = new Error("Invalid NFT identifier");
            error.code = "INVALID_NFT_ID";
            throw error;
        }

        return this._request("nft", id);
    }

    /*
    ==========================================
    GAS / FEE ESTIMATION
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

        this._requireConnected();

        const method =
            typeof this.client?.estimateGas === "function"
                ? "estimateGas"
                : "estimateFee";

        this._requireMethod(method);
        this.metrics.requests++;

        const result = await this.client[method]({
            ...transaction,
            chainId: this.chainId
        });

        if (result === null || result === undefined) {
            const error = new Error("Base gas estimation failed");
            error.code = "GAS_ESTIMATION_FAILED";
            throw error;
        }

        return result;
    }

    /*
    ==========================================
    BRIDGE PROOF RETRIEVAL
    ==========================================
    */

    async proof(hash) {
        this._validateHash(hash);

        const result = await this._request("proof", hash);

        if (result === null || result === undefined) {
            return null;
        }

        if (
            typeof result !== "object" ||
            Array.isArray(result)
        ) {
            const error = new Error("Invalid proof response");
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
            confirmationDepth: this.confirmationDepth,
            rpcConfigured: Boolean(this.rpc),
            explorer: this.explorer
        };
    }
}

module.exports = BaseAdapter;
