
"use strict";

/*
====================================================
BXS NETWORK
SUI BRIDGE ADAPTER
Version: 4.2.0
====================================================

- CommonJS
- SUI native unit: MIST (1 SUI = 1,000,000,000 MIST)
- Mainnet chain identifier: mainnet
- Testnet chain identifier: testnet
- Internal BXS chainId defaults to 784.
- Transaction execution and checkpoint finality are distinct.
- Cryptographic proof verification is external.
*/

const Adapter = require("./adapter");

const MIST_PER_SUI = 1_000_000_000n;

const SUI_ADDRESS_REGEX = /^0x[0-9a-fA-F]{64}$/;
const DIGEST_REGEX = /^[1-9A-HJ-NP-Za-km-z]{43,44}$/;

const NETWORKS = {
    mainnet: {
        networkId: "mainnet",
        rpc: "https://fullnode.mainnet.sui.io",
        explorer: "https://suiscan.xyz/mainnet"
    },
    testnet: {
        networkId: "testnet",
        rpc: "https://fullnode.testnet.sui.io",
        explorer: "https://suiscan.xyz/testnet"
    },
    devnet: {
        networkId: "devnet",
        rpc: "https://fullnode.devnet.sui.io",
        explorer: "https://suiscan.xyz/devnet"
    }
};

class SuiAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";
        const config = NETWORKS[network];

        if (!config) {
            throw new Error(`Unsupported Sui network: ${network}`);
        }

        super({
            id: "sui",
            name: "Sui",
            chainId: options.chainId ?? 784,
            rpc: options.rpc || config.rpc,
            explorer: options.explorer || config.explorer
        });

        this.client = options.client || null;
        this.network = network;
        this.networkId = options.networkId || config.networkId;

        this.connected = false;

        this.minimumCheckpoint =
            options.minimumCheckpoint ?? 0;
    }

    // -----------------------------------------------
    // INTERNAL HELPERS
    // -----------------------------------------------

    _requireClient() {
        if (!this.client) {
            throw new Error("Sui client is not configured");
        }
    }

    _requireConnected() {
        this._requireClient();

        if (!this.connected) {
            throw new Error("Sui adapter is not connected");
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `Sui client method "${method}" is not implemented`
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

    _validateAddress(address) {
        if (
            typeof address !== "string" ||
            !SUI_ADDRESS_REGEX.test(address)
        ) {
            throw new Error("Invalid Sui address");
        }

        return address.toLowerCase();
    }

    _validateDigest(digest) {
        if (
            typeof digest !== "string" ||
            !DIGEST_REGEX.test(digest)
        ) {
            throw new Error("Invalid Sui transaction digest");
        }

        return digest;
    }

    _validateCheckpoint(checkpoint) {
        let value;

        try {
            value = BigInt(checkpoint);
        } catch {
            throw new Error("Invalid Sui checkpoint");
        }

        if (value < BigInt(this.minimumCheckpoint)) {
            throw new Error("Checkpoint is below configured minimum");
        }

        return value.toString();
    }

    _suiToMist(amount) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("SUI amount must be a decimal value");
        }

        const value = String(amount);

        if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(value)) {
            throw new Error(
                "Invalid SUI amount: maximum precision is 9 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const mist =
            BigInt(whole) * MIST_PER_SUI +
            BigInt((fraction + "000000000").slice(0, 9));

        if (mist <= 0n) {
            throw new Error("SUI amount must be greater than zero");
        }

        return mist.toString();
    }

    _normalizeDigest(result) {
        const digest =
            typeof result === "string"
                ? result
                : result?.digest ||
                  result?.transactionDigest ||
                  result?.hash;

        return this._validateDigest(digest);
    }

    _requireObject(value, label) {
        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            throw new Error(`${label} must be an object`);
        }

        return value;
    }

    // -----------------------------------------------
    // CONNECTION
    // -----------------------------------------------

    async connect() {
        this._requireClient();

        try {
            await super.connect();

            this._requireMethod("getNetworkId");

            const actualNetwork =
                await this.client.getNetworkId();

            if (actualNetwork !== this.networkId) {
                throw new Error(
                    `Sui network mismatch: expected ${this.networkId}, received ${actualNetwork}`
                );
            }

            this.connected = true;
            this.lastError = null;

            return {
                connected: true,
                network: this.network,
                networkId: this.networkId,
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
    // CHECKPOINT HEIGHT
    // -----------------------------------------------

    async height() {
        const result = await this._call("height");

        const checkpoint =
            typeof result === "object"
                ? result?.checkpoint ?? result?.sequenceNumber
                : result;

        return this._validateCheckpoint(checkpoint);
    }

    // -----------------------------------------------
    // BALANCE
    // -----------------------------------------------

    async balance(address, coinType = "0x2::sui::SUI") {
        const owner = this._validateAddress(address);

        if (
            typeof coinType !== "string" ||
            coinType.length === 0
        ) {
            throw new Error("Invalid Sui coin type");
        }

        return this._call("balance", owner, coinType);
    }

    // -----------------------------------------------
    // TRANSFER
    // -----------------------------------------------

    async transfer(data = {}) {
        this._requireConnected();
        this._requireObject(data, "Transfer data");

        const recipient = this._validateAddress(
            data.recipient || data.to
        );

        const amountMist =
            data.amountMist !== undefined
                ? String(data.amountMist)
                : this._suiToMist(data.amountSui ?? data.amount);

        if (!/^[1-9]\d*$/.test(amountMist)) {
            throw new Error("amountMist must be a positive integer");
        }

        const payload = {
            ...data,
            recipient,
            amountMist
        };

        delete payload.to;
        delete payload.amount;
        delete payload.amountSui;

        const result = await this._call("transfer", payload);
        const digest = this._normalizeDigest(result);

        this.metrics.transfers++;

        return {
            digest,
            status: result?.status || "SUBMITTED",
            network: this.network
        };
    }

    // -----------------------------------------------
    // BRIDGE DEPOSIT
    // -----------------------------------------------

    async deposit(data = {}) {
        this._requireConnected();
        this._requireObject(data, "Deposit data");

        if (!data.bridgeId) {
            throw new Error("bridgeId is required for bridge deposit");
        }

        const result = await this._call("deposit", data);
        const digest = this._normalizeDigest(result);

        this.metrics.deposits++;

        return {
            ...result,
            digest,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BRIDGE WITHDRAW
    // -----------------------------------------------

    async withdraw(data = {}) {
        this._requireConnected();
        this._requireObject(data, "Withdrawal data");

        if (!data.bridgeId) {
            throw new Error("bridgeId is required for bridge withdrawal");
        }

        const result = await this._call("withdraw", data);
        const digest = this._normalizeDigest(result);

        this.metrics.withdrawals++;

        return {
            ...result,
            digest,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BROADCAST SIGNED TRANSACTION
    // -----------------------------------------------

    async broadcast(transaction) {
        this._requireConnected();

        if (
            typeof transaction !== "string" ||
            transaction.trim().length === 0
        ) {
            throw new Error(
                "Signed Sui transaction must be a non-empty serialized string"
            );
        }

        const result = await this._call(
            "broadcast",
            transaction
        );

        const digest = this._normalizeDigest(result);

        this.metrics.broadcasts++;

        return {
            digest,
            status: result?.status || "SUBMITTED"
        };
    }

    // -----------------------------------------------
    // BRIDGE MESSAGE TRANSPORT
    // -----------------------------------------------

    async send(message) {
        this._requireObject(message, "Bridge message");
        return this._call("send", message);
    }

    async receive(message) {
        this._requireObject(message, "Bridge message");

        // Client must authenticate, validate and protect
        // against replay before accepting a bridge message.
        return this._call("receive", message);
    }

    // -----------------------------------------------
    // TRANSACTION
    // -----------------------------------------------

    async transaction(digest) {
        return this._call(
            "transaction",
            this._validateDigest(digest)
        );
    }

    // -----------------------------------------------
    // CHECKPOINT / BLOCK
    // -----------------------------------------------

    async block(checkpoint) {
        return this._call(
            "block",
            this._validateCheckpoint(checkpoint)
        );
    }

    // -----------------------------------------------
    // TRANSACTION RECEIPT
    // -----------------------------------------------

    async receipt(digest) {
        const result = await this._call(
            "receipt",
            this._validateDigest(digest)
        );

        if (!result) {
            return null;
        }

        const effects = result.effects || {};
        const executed =
            result.executed === true ||
            effects.executed === true;

        const checkpoint =
            result.checkpoint ??
            result.checkpointSequenceNumber ??
            null;

        const hasCheckpoint =
            checkpoint !== null &&
            checkpoint !== undefined;

        const success =
            executed &&
            (
                result.success === true ||
                effects.status?.status === "success"
            );

        return {
            ...result,
            digest: this._validateDigest(
                result.digest || result.transactionDigest || digest
            ),
            executed,
            successful: success,
            checkpoint: hasCheckpoint
                ? this._validateCheckpoint(checkpoint)
                : null,
            finalityVerified: false
        };
    }

    // -----------------------------------------------
    // TOKEN / COIN METADATA
    // -----------------------------------------------

    async token(coinType) {
        if (
            typeof coinType !== "string" ||
            coinType.length === 0
        ) {
            throw new Error("Sui coin type is required");
        }

        return this._call("token", coinType);
    }

    // -----------------------------------------------
    // NFT / OBJECT
    // -----------------------------------------------

    async nft(objectId) {
        const id = this._validateAddress(objectId);

        return this._call("nft", id);
    }

    // -----------------------------------------------
    // GAS / FEE ESTIMATION
    // -----------------------------------------------

    async estimateFee(transaction) {
        this._requireObject(transaction, "Transaction");

        return this._call("estimateFee", transaction);
    }

    // -----------------------------------------------
    // PROOF
    // -----------------------------------------------

    async proof(digest) {
        const result = await this._call(
            "proof",
            this._validateDigest(digest)
        );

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
            adapter: "sui",
            network: this.network,
            networkId: this.networkId,
            chainId: this.chainId,
            connected: this.connected,
            proofVerificationAvailable: false,
            finalityVerificationAvailable: false,
            lastError: this.lastError || null
        };
    }
}

SuiAdapter.MIST_PER_SUI = MIST_PER_SUI;

module.exports = SuiAdapter;
