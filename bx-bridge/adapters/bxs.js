
"use strict";

/*
====================================================
BXS NETWORK
BXS NATIVE BRIDGE ADAPTER
Version: 4.2.0
====================================================

- CommonJS
- Default internal chainId: 1001
- Native amount must use integer base units.
- Address/hash validation is delegated to the BXS client.
- Bridge operations require dedicated client methods.
- Proof and finality verification are not assumed.
*/

const Adapter = require("./adapter");

class BXSAdapter extends Adapter {
    constructor(options = {}) {
        super({
            id: "bxs",
            name: "BXS Network",
            chainId: options.chainId ?? 1001,
            rpc: options.rpc || process.env.BXS_RPC_URL || process.env.RPC_URL || "http://127.0.0.1:8545",
            explorer: options.explorer || process.env.BXS_EXPLORER_URL || "http://127.0.0.1:8080"
        });

        this.client = options.client || null;
        this.connected = false;

        this.network = options.network || "mainnet";
        this.minimumConfirmations =
            options.minimumConfirmations ?? 1;

        this.requireFinalityVerification =
            options.requireFinalityVerification ?? true;
    }

    // -----------------------------------------------
    // INTERNAL HELPERS
    // -----------------------------------------------

    _requireClient() {
        if (!this.client) {
            throw new Error("BXS client is not configured");
        }
    }

    _requireConnected() {
        this._requireClient();

        if (!this.connected) {
            throw new Error("BXS adapter is not connected");
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `BXS client method "${method}" is not implemented`
            );
        }
    }

    async _call(method, ...args) {
        this._requireConnected();
        this._requireMethod(method);

        this.metrics.requests++;

        try {
            return await this.client[method](...args);
        } catch (error) {
            this.lastError = error.message;
            this.metrics.failures++;
            throw error;
        }
    }

    async _validateAddress(address) {
        if (
            typeof address !== "string" ||
            address.trim().length === 0
        ) {
            throw new Error("Invalid BXS address");
        }

        this._requireMethod("validateAddress");

        const result =
            await this.client.validateAddress(address);

        if (result !== true) {
            throw new Error("BXS address validation failed");
        }

        return address;
    }

    async _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            hash.trim().length === 0
        ) {
            throw new Error("Invalid BXS transaction hash");
        }

        this._requireMethod("validateHash");

        const result =
            await this.client.validateHash(hash);

        if (result !== true) {
            throw new Error("BXS transaction hash validation failed");
        }

        return hash;
    }

    _validateBaseUnits(amount) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "bigint"
        ) {
            throw new Error(
                "Amount must be supplied as an integer base-unit string or BigInt"
            );
        }

        const value = String(amount);

        if (!/^[1-9]\d*$/.test(value)) {
            throw new Error(
                "Amount must be a positive integer in base units"
            );
        }

        return value;
    }

    _validateObject(value, label) {
        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            throw new Error(`${label} must be an object`);
        }

        return value;
    }

    _normalizeHash(result) {
        const hash =
            typeof result === "string"
                ? result
                : result?.hash ||
                  result?.txHash ||
                  result?.transactionHash;

        if (
            typeof hash !== "string" ||
            hash.trim().length === 0
        ) {
            throw new Error(
                "BXS client did not return a transaction hash"
            );
        }

        return hash;
    }

    // -----------------------------------------------
    // CONNECTION
    // -----------------------------------------------

    async connect() {
        this._requireClient();

        try {
            await super.connect();

            this._requireMethod("getChainId");

            const actualChainId =
                await this.client.getChainId();

            if (
                String(actualChainId) !==
                String(this.chainId)
            ) {
                throw new Error(
                    `BXS chain ID mismatch: expected ${this.chainId}, received ${actualChainId}`
                );
            }

            this.connected = true;
            this.lastError = null;

            return {
                connected: true,
                network: this.network,
                chainId: this.chainId
            };
        } catch (error) {
            this.connected = false;
            this.lastError = error.message;
            throw error;
        }
    }

    async disconnect() {
        if (
            this.client &&
            typeof this.client.disconnect === "function"
        ) {
            await this.client.disconnect();
        }

        this.connected = false;

        return { disconnected: true };
    }

    // -----------------------------------------------
    // HEIGHT
    // -----------------------------------------------

    async height() {
        const result = await this._call("height");

        const value =
            typeof result === "object"
                ? result?.height ?? result?.blockHeight
                : result;

        let height;

        try {
            height = BigInt(value);
        } catch {
            throw new Error("BXS client returned an invalid block height");
        }

        if (height < 0n) {
            throw new Error("BXS block height cannot be negative");
        }

        return height.toString();
    }

    // -----------------------------------------------
    // BALANCE
    // -----------------------------------------------

    async balance(address, asset = "BXS") {
        const validatedAddress =
            await this._validateAddress(address);

        if (
            typeof asset !== "string" ||
            asset.trim().length === 0
        ) {
            throw new Error("Invalid BXS asset identifier");
        }

        return this._call(
            "balance",
            validatedAddress,
            asset
        );
    }

    // -----------------------------------------------
    // TRANSFER
    // -----------------------------------------------

    async transfer(data = {}) {
        this._requireConnected();
        this._validateObject(data, "Transfer data");

        const recipient = await this._validateAddress(
            data.recipient || data.to
        );

        const amountBaseUnits =
            this._validateBaseUnits(data.amountBaseUnits);

        const payload = {
            ...data,
            recipient,
            amountBaseUnits
        };

        delete payload.to;
        delete payload.amount;

        const result = await this._call("transfer", payload);
        const hash = this._normalizeHash(result);

        this.metrics.transfers++;

        return {
            hash,
            status: result?.status || "SUBMITTED",
            chainId: this.chainId
        };
    }

    // -----------------------------------------------
    // BRIDGE DEPOSIT
    // -----------------------------------------------

    async deposit(data = {}) {
        this._requireConnected();
        this._validateObject(data, "Deposit data");

        if (
            typeof data.bridgeId !== "string" ||
            data.bridgeId.trim().length === 0
        ) {
            throw new Error("bridgeId is required for deposit");
        }

        const result = await this._call("deposit", data);
        const hash = this._normalizeHash(result);

        this.metrics.deposits++;

        return {
            ...result,
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BRIDGE WITHDRAW
    // -----------------------------------------------

    async withdraw(data = {}) {
        this._requireConnected();
        this._validateObject(data, "Withdrawal data");

        if (
            typeof data.bridgeId !== "string" ||
            data.bridgeId.trim().length === 0
        ) {
            throw new Error("bridgeId is required for withdrawal");
        }

        const result = await this._call("withdraw", data);
        const hash = this._normalizeHash(result);

        this.metrics.withdrawals++;

        return {
            ...result,
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BROADCAST
    // -----------------------------------------------

    async broadcast(transaction) {
        this._requireConnected();

        if (
            typeof transaction !== "string" ||
            transaction.trim().length === 0
        ) {
            throw new Error(
                "Signed BXS transaction must be a non-empty serialized string"
            );
        }

        const result = await this._call(
            "broadcast",
            transaction
        );

        const hash = this._normalizeHash(result);

        this.metrics.broadcasts++;

        return {
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BRIDGE MESSAGE TRANSPORT
    // -----------------------------------------------

    async send(message) {
        this._validateObject(message, "Bridge message");

        return this._call("send", message);
    }

    async receive(message) {
        this._validateObject(message, "Bridge message");

        // The BXS client must authenticate the message,
        // validate its source and prevent replay attacks.
        return this._call("receive", message);
    }

    // -----------------------------------------------
    // TRANSACTION
    // -----------------------------------------------

    async transaction(hash) {
        const validHash = await this._validateHash(hash);

        return this._call("transaction", validHash);
    }

    // -----------------------------------------------
    // BLOCK
    // -----------------------------------------------

    async block(height) {
        let blockHeight;

        try {
            blockHeight = BigInt(height);
        } catch {
            throw new Error("Invalid BXS block height");
        }

        if (blockHeight < 0n) {
            throw new Error("Block height cannot be negative");
        }

        return this._call(
            "block",
            blockHeight.toString()
        );
    }

    // -----------------------------------------------
    // RECEIPT
    // -----------------------------------------------

    async receipt(hash) {
        const validHash = await this._validateHash(hash);

        const result = await this._call(
            "receipt",
            validHash
        );

        if (!result) {
            return null;
        }

        const confirmations =
            Number(result.confirmations);

        const validConfirmations =
            Number.isSafeInteger(confirmations) &&
            confirmations >= 0;

        const successful =
            result.success === true ||
            result.status === "SUCCESS";

        const confirmed =
            validConfirmations &&
            confirmations >= this.minimumConfirmations;

        // This field is only accepted as verified if a
        // dedicated trusted verifier has checked finality.
        const finalityVerified =
            result.finalityVerified === true &&
            result.finalityProofVerified === true;

        return {
            ...result,
            hash: validHash,
            successful,
            confirmations: validConfirmations
                ? confirmations
                : null,
            confirmed,
            finalityVerified
        };
    }

    // -----------------------------------------------
    // TOKEN
    // -----------------------------------------------

    async token(tokenId) {
        if (
            typeof tokenId !== "string" ||
            tokenId.trim().length === 0
        ) {
            throw new Error("Token identifier is required");
        }

        return this._call("token", tokenId);
    }

    // -----------------------------------------------
    // NFT
    // -----------------------------------------------

    async nft(nftId) {
        if (
            typeof nftId !== "string" ||
            nftId.trim().length === 0
        ) {
            throw new Error("NFT identifier is required");
        }

        return this._call("nft", nftId);
    }

    // -----------------------------------------------
    // FEE ESTIMATION
    // -----------------------------------------------

    async estimateFee(transaction) {
        this._validateObject(transaction, "Transaction");

        return this._call("estimateFee", transaction);
    }

    // -----------------------------------------------
    // PROOF
    // -----------------------------------------------

    async proof(hash) {
        const validHash = await this._validateHash(hash);

        const result = await this._call("proof", validHash);

        if (!result) {
            return null;
        }

        return {
            ...result,
            verified: false,
            verificationRequired: true
        };
    }

    // -----------------------------------------------
    // STATUS
    // -----------------------------------------------

    async status() {
        const baseStatus =
            typeof super.status === "function"
                ? await super.status()
                : {};

        return {
            ...baseStatus,
            adapter: "bxs",
            network: this.network,
            chainId: this.chainId,
            connected: this.connected,
            proofVerificationAvailable: false,
            finalityVerificationAvailable: false,
            lastError: this.lastError || null
        };
    }
}

module.exports = BXSAdapter;
