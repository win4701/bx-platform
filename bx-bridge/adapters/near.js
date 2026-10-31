
"use strict";

/*
====================================================
BXS NETWORK
NEAR BRIDGE ADAPTER
Version: 4.2.0
====================================================

Network support:
- NEAR Mainnet
- NEAR Testnet

Internal BXS chain IDs:
- Mainnet: 397
- Testnet: 398

Amount unit:
- NEAR = human-readable amount
- yoctoNEAR = 10^24 yoctoNEAR

Important:
- Requires a real NEAR client.
- Does not generate fake transaction hashes.
- Does not assume that a transaction is finalized.
- Bridge deposit/withdraw require dedicated client methods.
====================================================
*/

const Adapter = require("./adapter");

class NearAdapter extends Adapter {

    constructor(options = {}) {

        const network = options.network || "mainnet";

        if (!["mainnet", "testnet"].includes(network)) {
            throw new Error("Unsupported NEAR network");
        }

        super({
            id: "near",
            name: "NEAR Protocol",

            // Internal BXS identifiers, not protocol chain IDs.
            chainId: options.chainId || (
                network === "mainnet" ? 397 : 398
            ),

            rpc: options.rpc || (
                network === "mainnet"
                    ? "https://rpc.mainnet.near.org"
                    : "https://rpc.testnet.near.org"
            ),

            explorer: options.explorer || (
                network === "mainnet"
                    ? "https://nearblocks.io"
                    : "https://testnet.nearblocks.io"
            ),

            client: options.client
        });

        this.client = options.client || this.client;

        this.network = network;

        this.confirmationPolicy =
            options.confirmationPolicy || "final";

        this.maxAmountDecimals = 24;
    }

    /*
    ==========================================
    INTERNAL HELPERS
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
                `NEAR client method not implemented: ${method}`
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

    _validateAccountId(accountId) {

        if (typeof accountId !== "string") {
            throw new Error("NEAR account ID must be a string");
        }

        const value = accountId.trim();

        if (value.length < 2 || value.length > 64) {
            throw new Error("Invalid NEAR account ID length");
        }

        /*
         * Named accounts:
         * alice.near
         * sub.account.near
         * alice_1.near
         *
         * Implicit accounts:
         * 64-character hexadecimal account IDs.
         */

        const namedAccount =
            /^[a-z0-9]+(?:[-_.][a-z0-9]+)*$/.test(value);

        const implicitAccount =
            /^[0-9a-f]{64}$/.test(value);

        if (!namedAccount && !implicitAccount) {
            throw new Error("Invalid NEAR account ID");
        }

        return value;
    }

    _toYocto(amount) {

        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("Invalid NEAR amount");
        }

        const value = String(amount);

        if (!/^\d+(?:\.\d{1,24})?$/.test(value)) {
            throw new Error(
                "NEAR amount must be positive and have at most 24 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const yocto = (
            whole + fraction.padEnd(24, "0")
        ).replace(/^0+(?=\d)/, "");

        const result = BigInt(yocto || "0");

        if (result <= 0n) {
            throw new Error("NEAR amount must be greater than zero");
        }

        return result.toString();
    }

    _validateTransactionHash(hash) {

        if (
            typeof hash !== "string" ||
            !/^[1-9A-HJ-NP-Za-km-z]{32,50}$/.test(hash)
        ) {
            throw new Error("Invalid NEAR transaction hash");
        }

        // Decode Base58 and require exactly 32 bytes.
        const alphabet =
            "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

        let number = 0n;

        for (const char of hash) {

            const digit = alphabet.indexOf(char);

            if (digit < 0) {
                throw new Error("Invalid Base58 transaction hash");
            }

            number = number * 58n + BigInt(digit);
        }

        let bytes = 0;

        while (number > 0n) {
            bytes++;
            number >>= 8n;
        }

        for (const char of hash) {
            if (char !== "1") break;
            bytes++;
        }

        if (bytes !== 32) {
            throw new Error(
                "NEAR transaction hash must decode to 32 bytes"
            );
        }

        return hash;
    }

    _validateHeight(height) {

        const value = Number(height);

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error("Invalid NEAR block height");
        }

        return value;
    }

    _validateSignedTransaction(transaction) {

        if (
            typeof transaction !== "string" ||
            transaction.length === 0
        ) {
            throw new Error("Signed transaction is required");
        }

        // NEAR signed transactions are normally Base64 encoded.
        if (
            !/^[A-Za-z0-9+/]+={0,2}$/.test(transaction) ||
            transaction.length % 4 !== 0
        ) {
            throw new Error(
                "Signed transaction must be valid Base64"
            );
        }

        const decoded = Buffer.from(transaction, "base64");

        if (
            decoded.length === 0 ||
            decoded.toString("base64") !== transaction
        ) {
            throw new Error("Invalid Base64 signed transaction");
        }

        return transaction;
    }

    /*
    ==========================================
    CONNECTION AND NETWORK VERIFICATION
    ==========================================
    */

    async connect() {

        try {

            const result = await super.connect();

            if (
                typeof this.client.getNetworkId === "function"
            ) {

                const actualNetwork =
                    await this.client.getNetworkId();

                if (actualNetwork !== this.network) {

                    throw new Error(
                        `NEAR network mismatch: expected ${this.network}, received ${actualNetwork}`
                    );
                }
            }

            return result;

        } catch (error) {

            try {
                if (
                    this.client &&
                    typeof this.client.disconnect === "function"
                ) {
                    await this.client.disconnect();
                }
            } catch (_) {
                // Preserve the original connection error.
            }

            this.connected = false;

            throw error;
        }
    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    async height() {

        const result = await this._call("height");

        return this._validateHeight(result);
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    */

    async balance(accountId, asset = "NEAR") {

        const account = this._validateAccountId(accountId);

        const result = await this._call(
            "balance",
            account,
            asset
        );

        if (result === null || result === undefined) {
            throw new Error("NEAR balance response is empty");
        }

        return result;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(data = {}) {

        this._assertReady();

        if (!data || typeof data !== "object") {
            throw new Error("Transfer data is required");
        }

        const receiverId =
            this._validateAccountId(data.receiverId);

        const senderId = data.senderId
            ? this._validateAccountId(data.senderId)
            : undefined;

        const amountYocto = this._toYocto(data.amount);

        if (typeof this.client.transfer !== "function") {
            throw new Error("NEAR transfer method is not implemented");
        }

        try {

            const result = await this.client.transfer({
                ...data,
                senderId,
                receiverId,
                amountYocto
            });

            if (!result || !result.hash) {
                throw new Error(
                    "NEAR transfer did not return a transaction hash"
                );
            }

            this._validateTransactionHash(result.hash);

            this.metrics.transfers++;

            return {
                ...result,
                hash: result.hash,
                network: this.network,
                amountYocto
            };

        } catch (error) {

            this.metrics.failures++;

            throw error;
        }
    }

    /*
    ==========================================
    BRIDGE DEPOSIT
    ==========================================
    */

    async deposit(data = {}) {

        this._assertReady();

        if (typeof this.client.deposit !== "function") {
            throw new Error(
                "Dedicated NEAR bridge deposit method is required"
            );
        }

        const receiverId =
            this._validateAccountId(data.receiverId);

        const amountYocto =
            this._toYocto(data.amount);

        const result = await this._call("deposit", {
            ...data,
            receiverId,
            amountYocto
        });

        if (!result || !result.hash) {
            throw new Error(
                "NEAR deposit did not return a transaction hash"
            );
        }

        this._validateTransactionHash(result.hash);

        this.metrics.deposits++;

        return result;
    }

    /*
    ==========================================
    BRIDGE WITHDRAW
    ==========================================
    */

    async withdraw(data = {}) {

        this._assertReady();

        if (typeof this.client.withdraw !== "function") {
            throw new Error(
                "Dedicated NEAR bridge withdraw method is required"
            );
        }

        const receiverId =
            this._validateAccountId(data.receiverId);

        const amountYocto =
            this._toYocto(data.amount);

        const result = await this._call("withdraw", {
            ...data,
            receiverId,
            amountYocto
        });

        if (!result || !result.hash) {
            throw new Error(
                "NEAR withdrawal did not return a transaction hash"
            );
        }

        this._validateTransactionHash(result.hash);

        this.metrics.withdrawals++;

        return result;
    }

    /*
    ==========================================
    BROADCAST SIGNED TRANSACTION
    ==========================================
    */

    async broadcast(transaction) {

        const signedTransaction =
            this._validateSignedTransaction(transaction);

        const result = await this._call(
            "broadcast",
            signedTransaction
        );

        const hash =
            typeof result === "string"
                ? result
                : result?.hash;

        if (!hash) {
            throw new Error(
                "NEAR broadcast did not return a transaction hash"
            );
        }

        this._validateTransactionHash(hash);

        this.metrics.broadcasts++;

        return result;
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
            throw new Error("Invalid bridge message");
        }

        return await this._call("send", message);
    }

    /*
    ==========================================
    RECEIVE BRIDGE MESSAGE
    ==========================================
    */

    async receive() {

        throw new Error(
            "NEAR receive must be handled by the central BXS message verification pipeline"
        );
    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(hash) {

        const txHash =
            this._validateTransactionHash(hash);

        const result = await this._call(
            "transaction",
            txHash
        );

        return result || null;
    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(height) {

        const blockHeight =
            this._validateHeight(height);

        const result = await this._call(
            "block",
            blockHeight
        );

        return result || null;
    }

    /*
    ==========================================
    RECEIPT
    ==========================================
    */

    async receipt(hash) {

        const txHash =
            this._validateTransactionHash(hash);

        const result = await this._call(
            "receipt",
            txHash
        );

        if (!result) {
            return null;
        }

        const finalExecutionStatus =
            result.finalExecutionStatus || null;

        const status =
            result.status || null;

        /*
         * A client must provide explicit finality evidence.
         * Merely receiving a receipt is not enough.
         */

        const finalityVerified =
            result.finalityVerified === true &&
            result.finalExecutionStatus === "FINAL";

        return {
            ...result,
            hash: txHash,
            finalExecutionStatus,
            status,
            finalityVerified,
            confirmed: finalityVerified,
            network: this.network
        };
    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token(tokenId) {

        if (
            typeof tokenId !== "string" ||
            tokenId.trim().length === 0
        ) {
            throw new Error("Token ID is required");
        }

        const result = await this._call(
            "token",
            tokenId.trim()
        );

        return result || null;
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(tokenId) {

        if (
            typeof tokenId !== "string" ||
            tokenId.trim().length === 0
        ) {
            throw new Error("NFT token ID is required");
        }

        const result = await this._call(
            "nft",
            tokenId.trim()
        );

        return result || null;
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
            throw new Error("NEAR fee estimate is unavailable");
        }

        return result;
    }

    /*
    ==========================================
    PROOF
    ==========================================
    */

    async proof(hash) {

        const txHash =
            this._validateTransactionHash(hash);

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

            // Retrieval is not cryptographic verification.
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

            adapter: "near",

            network: this.network,

            chainId: this.chainId,

            rpc: this.rpc,

            explorer: this.explorer,

            confirmationPolicy: this.confirmationPolicy,

            amountDecimals: this.maxAmountDecimals,

            connected: this.connected === true
        };
    }

}

module.exports = NearAdapter;
