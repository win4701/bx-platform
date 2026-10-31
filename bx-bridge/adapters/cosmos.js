
"use strict";

/*
====================================================
BXS NETWORK
COSMOS BRIDGE ADAPTER
Version: 4.2.0
====================================================

Cosmos SDK / CometBFT compatible adapter.

Important:
- chainId is the actual Cosmos chain-id.
- bech32Prefix is chain-specific.
- Amounts use integer base units (BigInt).
- IBC operations require dedicated client methods.
- Proof retrieval does not mean proof verification.
====================================================
*/

const Adapter = require("./adapter");

class CosmosAdapter extends Adapter {

    constructor(options = {}) {

        if (!options.chainId || typeof options.chainId !== "string") {
            throw new Error(
                "Cosmos chainId is required as a string"
            );
        }

        if (
            !options.bech32Prefix ||
            typeof options.bech32Prefix !== "string"
        ) {
            throw new Error(
                "Cosmos bech32Prefix is required"
            );
        }

        super({
            id: options.id || "cosmos",
            name: options.name || "Cosmos SDK Chain",
            chainId: options.chainId,
            rpc: options.rpc || null,
            explorer: options.explorer || null,
            client: options.client
        });

        this.client = options.client || this.client;

        this.bech32Prefix = options.bech32Prefix;

        this.denom = options.denom || null;

        this.ibcEnabled = options.ibcEnabled === true;

        this.confirmationPolicy =
            options.confirmationPolicy || "commit";

        this.maxAmountDecimals =
            Number.isInteger(options.decimals)
                ? options.decimals
                : 6;

        if (
            this.maxAmountDecimals < 0 ||
            this.maxAmountDecimals > 18
        ) {
            throw new Error("Invalid Cosmos asset decimals");
        }
    }

    /*
    ==========================================
    CLIENT HELPERS
    ==========================================
    */

    _assertReady() {
        this._assertClient();
        this._assertConnected();
    }

    async _call(method, ...args) {

        this._assertReady();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `Cosmos client method not implemented: ${method}`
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

    /*
    ==========================================
    ADDRESS VALIDATION
    ==========================================
    */

    _validateAddress(address) {

        if (
            typeof address !== "string" ||
            address.length < 10 ||
            address.length > 90
        ) {
            throw new Error("Invalid Cosmos address");
        }

        const separator = address.lastIndexOf("1");

        if (separator <= 0 || separator === address.length - 1) {
            throw new Error("Invalid Bech32 address format");
        }

        const prefix = address.slice(0, separator);

        if (prefix !== this.bech32Prefix) {
            throw new Error(
                `Cosmos address prefix mismatch: expected ${this.bech32Prefix}`
            );
        }

        if (
            typeof this.client.validateAddress !== "function"
        ) {
            throw new Error(
                "Cosmos client must implement Bech32 checksum validation"
            );
        }

        return address;
    }

    /*
    ==========================================
    AMOUNT VALIDATION
    ==========================================
    */

    _toBaseUnits(amount, decimals = this.maxAmountDecimals) {

        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("Invalid Cosmos amount");
        }

        if (
            !Number.isInteger(decimals) ||
            decimals < 0 ||
            decimals > 18
        ) {
            throw new Error("Invalid asset decimals");
        }

        const value = String(amount);

        const pattern = decimals === 0
            ? /^\d+$/
            : new RegExp(`^\\d+(?:\\.\\d{1,${decimals}})?$`);

        if (!pattern.test(value)) {
            throw new Error(
                `Amount supports at most ${decimals} decimal places`
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const baseUnits = (
            whole + fraction.padEnd(decimals, "0")
        ).replace(/^0+(?=\d)/, "");

        const result = BigInt(baseUnits || "0");

        if (result <= 0n) {
            throw new Error("Amount must be greater than zero");
        }

        return result.toString();
    }

    /*
    ==========================================
    TRANSACTION HASH
    ==========================================
    */

    _validateHash(hash) {

        if (
            typeof hash !== "string" ||
            !/^[A-Fa-f0-9]{64}$/.test(hash)
        ) {
            throw new Error(
                "Cosmos transaction hash must be 64 hexadecimal characters"
            );
        }

        return hash.toUpperCase();
    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {

        const result = await this._call("height");

        const height = Number(result);

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new Error("Invalid Cosmos block height");
        }

        return height;
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(address, denom = this.denom) {

        const account = this._validateAddress(address);

        if (!denom || typeof denom !== "string") {
            throw new Error("Asset denomination is required");
        }

        const result = await this._call(
            "balance",
            account,
            denom
        );

        if (
            result === null ||
            result === undefined
        ) {
            throw new Error("Cosmos balance response is empty");
        }

        return result;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    ==========================================
    */

    async transfer(data = {}) {

        this._assertReady();

        if (!data || typeof data !== "object") {
            throw new Error("Transfer data is required");
        }

        const fromAddress =
            this._validateAddress(data.fromAddress);

        const toAddress =
            this._validateAddress(data.toAddress);

        const denom = data.denom || this.denom;

        if (!denom) {
            throw new Error("Asset denomination is required");
        }

        const amountBaseUnits = this._toBaseUnits(
            data.amount,
            data.decimals ?? this.maxAmountDecimals
        );

        const result = await this._call("transfer", {
            ...data,
            fromAddress,
            toAddress,
            denom,
            amountBaseUnits,
            chainId: this.chainId
        });

        if (!result || !result.hash) {
            throw new Error(
                "Cosmos transfer did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

        this.metrics.transfers++;

        return {
            ...result,
            hash: result.hash.toUpperCase(),
            chainId: this.chainId,
            denom,
            amountBaseUnits
        };
    }

    /*
    ==========================================
    IBC DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {

        this._assertReady();

        if (!this.ibcEnabled) {
            throw new Error("IBC bridge operations are disabled");
        }

        const result = await this._call(
            "deposit",
            data
        );

        if (!result || !result.hash) {
            throw new Error(
                "IBC deposit did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

        this.metrics.deposits++;

        return result;
    }

    /*
    ==========================================
    IBC WITHDRAW
    ==========================================
    */

    async withdraw(data = {}) {

        this._assertReady();

        if (!this.ibcEnabled) {
            throw new Error("IBC bridge operations are disabled");
        }

        const result = await this._call(
            "withdraw",
            data
        );

        if (!result || !result.hash) {
            throw new Error(
                "IBC withdrawal did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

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
            throw new Error(
                "Signed Cosmos transaction is required"
            );
        }

        const result = await this._call(
            "broadcast",
            transaction
        );

        const hash =
            typeof result === "string"
                ? result
                : result?.hash;

        if (!hash) {
            throw new Error(
                "Cosmos broadcast did not return a transaction hash"
            );
        }

        this._validateHash(hash);

        this.metrics.broadcasts++;

        return result;
    }

    /*
    ==========================================
    SEND BXS MESSAGE
    ==========================================
    */

    async send(message) {

        if (
            !message ||
            typeof message !== "object" ||
            Array.isArray(message)
        ) {
            throw new Error("Invalid BXS bridge message");
        }

        return await this._call("send", message);
    }

    /*
    ==========================================
    RECEIVE
    ==========================================
    */

    async receive() {

        throw new Error(
            "Incoming Cosmos messages must be processed by the central BXS verification pipeline"
        );
    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(hash) {

        const txHash = this._validateHash(hash);

        return await this._call(
            "transaction",
            txHash
        ) || null;
    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(height) {

        const blockHeight = Number(height);

        if (
            !Number.isSafeInteger(blockHeight) ||
            blockHeight < 1
        ) {
            throw new Error("Invalid Cosmos block height");
        }

        return await this._call(
            "block",
            blockHeight
        ) || null;
    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(hash) {

        const txHash = this._validateHash(hash);

        const result = await this._call(
            "receipt",
            txHash
        );

        if (!result) {
            return null;
        }

        /*
         * Do not infer finality from a transaction response alone.
         * The client must provide independently verified evidence.
         */

        const commitVerified =
            result.commitVerified === true &&
            result.included === true;

        return {
            ...result,
            hash: txHash,
            commitVerified,
            confirmed: commitVerified,
            chainId: this.chainId
        };
    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token(address) {

        const tokenAddress =
            this._validateAddress(address);

        return await this._call(
            "token",
            tokenAddress
        ) || null;
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(id) {

        if (
            typeof id !== "string" ||
            id.trim().length === 0
        ) {
            throw new Error("Cosmos NFT ID is required");
        }

        return await this._call(
            "nft",
            id.trim()
        ) || null;
    }

    /*
    ==========================================
    ESTIMATE FEE
    ==========================================
    */

    async estimateFee(transaction) {

        if (
            !transaction ||
            typeof transaction !== "object"
        ) {
            throw new Error("Transaction data is required");
        }

        const result = await this._call(
            "estimateFee",
            transaction
        );

        if (result === null || result === undefined) {
            throw new Error("Cosmos fee estimate is unavailable");
        }

        return result;
    }

    /*
    ==========================================
    IBC / MERKLE PROOF
    ==========================================
    */

    async proof(hash) {

        const txHash = this._validateHash(hash);

        const result = await this._call(
            "proof",
            txHash
        );

        if (!result) {
            return null;
        }

        return {
            ...result,
            transactionHash: txHash,

            // Must be verified by a separate trusted verifier.
            verified: false
        };
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status() {

        const baseStatus = await super.status();

        return {
            ...baseStatus,

            adapter: "cosmos",

            chainId: this.chainId,

            bech32Prefix: this.bech32Prefix,

            denom: this.denom,

            ibcEnabled: this.ibcEnabled,

            confirmationPolicy: this.confirmationPolicy,

            connected: this.connected === true
        };
    }

}

module.exports = CosmosAdapter;
