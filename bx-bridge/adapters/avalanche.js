
"use strict";

const { verifyMerkleProof } = require("../merkle-verify");

/*
====================================================
BXS NETWORK
AVALANCHE C-CHAIN BRIDGE ADAPTER
Version: 4.2.0
====================================================

Networks:
- Avalanche C-Chain Mainnet: 43114
- Avalanche Fuji Testnet: 43113

Native asset:
- AVAX

Amount unit:
- AVAX (human-readable)
- Wei (10^18)

Security:
- Real client required.
- Chain ID verified during connection.
- No fake transaction hashes.
- Bridge operations require dedicated client methods.
- Proof retrieval is not proof verification.
====================================================
*/

const Adapter = require("./adapter");

class AvalancheAdapter extends Adapter {

    constructor(options = {}) {

        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                chainId: 43114,
                rpc: "https://api.avax.network/ext/bc/C/rpc",
                explorer: "https://snowtrace.io"
            },

            fuji: {
                chainId: 43113,
                rpc: "https://api.avax-test.network/ext/bc/C/rpc",
                explorer: "https://testnet.snowtrace.io"
            }
        };

        if (!networks[network]) {
            throw new Error("Unsupported Avalanche network");
        }

        const networkConfig = networks[network];

        if (
            options.chainId !== undefined &&
            Number(options.chainId) !== networkConfig.chainId
        ) {
            throw new Error(
                "Configured Avalanche chainId does not match selected network"
            );
        }

        super({
            id: "avalanche",
            name: "Avalanche C-Chain",
            chainId: networkConfig.chainId,
            rpc: options.rpc || networkConfig.rpc,
            explorer: options.explorer || networkConfig.explorer,
            client: options.client
        });

        this.client = options.client || this.client;

        this.network = network;

        this.confirmationDepth =
            options.confirmationDepth ?? 1;

        if (
            !Number.isInteger(this.confirmationDepth) ||
            this.confirmationDepth < 1
        ) {
            throw new Error("Invalid confirmation depth");
        }

        this.nativeAsset = "AVAX";
        this.decimals = 18;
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
                `Avalanche client method not implemented: ${method}`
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

    async _validateAddress(address) {

        if (
            typeof address !== "string" ||
            !/^0x[a-fA-F0-9]{40}$/.test(address)
        ) {
            throw new Error("Invalid Avalanche C-Chain address");
        }

        if (
            typeof this.client.validateAddress !== "function"
        ) {
            throw new Error(
                "Avalanche client must implement validateAddress"
            );
        }

        const result =
            await this.client.validateAddress(address);

        if (result !== true && result?.valid !== true) {
            throw new Error("Avalanche address validation failed");
        }

        return address;
    }

    /*
    ==========================================
    AMOUNT CONVERSION
    ==========================================
    */

    _toWei(amount) {

        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("Invalid AVAX amount");
        }

        const value = String(amount);

        if (!/^\d+(?:\.\d{1,18})?$/.test(value)) {
            throw new Error(
                "AVAX amount must have at most 18 decimal places"
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const wei = (
            whole + fraction.padEnd(18, "0")
        ).replace(/^0+(?=\d)/, "");

        const result = BigInt(wei || "0");

        if (result <= 0n) {
            throw new Error("AVAX amount must be greater than zero");
        }

        return result.toString();
    }

    /*
    ==========================================
    TRANSACTION HASH VALIDATION
    ==========================================
    */

    _validateHash(hash) {

        if (
            typeof hash !== "string" ||
            !/^0x[a-fA-F0-9]{64}$/.test(hash)
        ) {
            throw new Error("Invalid Avalanche transaction hash");
        }

        return hash.toLowerCase();
    }

    /*
    ==========================================
    HEIGHT VALIDATION
    ==========================================
    */

    _validateHeight(height) {

        const value = Number(height);

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error("Invalid Avalanche block height");
        }

        return value;
    }

    /*
    ==========================================
    CONNECT AND VERIFY NETWORK
    ==========================================
    */

    async connect() {

        try {

            const result = await super.connect();

            if (typeof this.client.getChainId !== "function") {
                throw new Error(
                    "Avalanche client must implement getChainId"
                );
            }

            const actualChainId =
                Number(await this.client.getChainId());

            if (actualChainId !== this.chainId) {
                throw new Error(
                    `Avalanche chain mismatch: expected ${this.chainId}, received ${actualChainId}`
                );
            }

            this.verifiedChainId = actualChainId;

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
                // Preserve original connection error.
            }

            this.connected = false;
            this.verifiedChainId = null;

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

    async balance(address, asset = "AVAX") {

        const account = await this._validateAddress(address);

        const result = await this._call(
            "balance",
            account,
            asset
        );

        if (result === null || result === undefined) {
            throw new Error("Avalanche balance response is empty");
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

        const from = data.from
            ? await this._validateAddress(data.from)
            : undefined;

        const to = await this._validateAddress(data.to);

        const valueWei = this._toWei(data.amount);

        const result = await this._call("transfer", {
            ...data,
            from,
            to,
            valueWei,
            chainId: this.chainId
        });

        if (!result || !result.hash) {
            throw new Error(
                "Avalanche transfer did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

        this.metrics.transfers++;

        return {
            ...result,
            hash: result.hash.toLowerCase(),
            chainId: this.chainId,
            valueWei
        };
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
                "Dedicated Avalanche bridge deposit method is required"
            );
        }

        const result = await this._call("deposit", data);

        if (!result || !result.hash) {
            throw new Error(
                "Avalanche deposit did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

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
                "Dedicated Avalanche bridge withdraw method is required"
            );
        }

        const result = await this._call("withdraw", data);

        if (!result || !result.hash) {
            throw new Error(
                "Avalanche withdrawal did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

        this.metrics.withdrawals++;

        return result;
    }

    /*
    ==========================================
    BROADCAST SIGNED TRANSACTION
    ==========================================
    */

    async broadcast(transaction) {

        if (
            typeof transaction !== "string" ||
            !/^0x(?:[a-fA-F0-9]{2})+$/.test(transaction)
        ) {
            throw new Error(
                "Signed EVM transaction must be non-empty hexadecimal data"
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
                "Avalanche broadcast did not return a transaction hash"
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
            "Incoming Avalanche messages must be handled by the central BXS verification pipeline"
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

        const blockHeight = this._validateHeight(height);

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

        const blockNumber =
            result.blockNumber === undefined ||
            result.blockNumber === null
                ? null
                : this._validateHeight(result.blockNumber);

        let confirmations = 0;

        if (blockNumber !== null) {

            const currentHeight = await this.height();

            confirmations = Math.max(
                0,
                currentHeight - blockNumber + 1
            );
        }

        const successful =
            result.status === 1 ||
            result.status === "0x1" ||
            result.status === "1";

        const failed =
            result.status === 0 ||
            result.status === "0x0" ||
            result.status === "0";

        return {
            ...result,

            hash: txHash,

            confirmations,

            successful,

            failed,

            confirmed:
                successful &&
                confirmations >= this.confirmationDepth,

            confirmationDepth: this.confirmationDepth,

            // This is not a cryptographic finality proof.
            finalityVerified: false,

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
            await this._validateAddress(address);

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
            typeof id !== "string" &&
            typeof id !== "number"
        ) {
            throw new Error("Invalid Avalanche NFT ID");
        }

        return await this._call(
            "nft",
            id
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

        if (typeof this.client.estimateGas === "function") {

            return await this._call(
                "estimateGas",
                transaction
            );
        }

        return await this._call(
            "estimateFee",
            transaction
        );
    }

    /*
    ==========================================
    PROOF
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

            // Retrieval alone does not verify a Merkle proof.
            verified: false
        };
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    
  verifyProofPayload(payload = {}) {
    const { leaf, root, proof, positions, chainId } = payload;
    return verifyMerkleProof({
      leaf,
      root,
      proof,
      positions,
      chainId,
      expectedChainId: this.chainId,
    });
  }

  async status() {

        const baseStatus = await super.status();

        return {
            ...baseStatus,

            adapter: "avalanche",

            network: this.network,

            chainId: this.chainId,

            verifiedChainId:
                this.verifiedChainId || null,

            nativeAsset: this.nativeAsset,

            decimals: this.decimals,

            confirmationDepth: this.confirmationDepth,

            connected: this.connected === true
        };
    }

}

module.exports = AvalancheAdapter;
