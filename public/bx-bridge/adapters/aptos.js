
"use strict";

/*
====================================================
BXS NETWORK
APTOS BRIDGE ADAPTER
Version: 4.2.0
====================================================

Networks:
- Aptos Mainnet: chain ID 1
- Aptos Testnet: chain ID 2

Native asset:
- APT

Smallest unit:
- Octas (10^8 per APT)

Security:
- Real client required.
- Chain ID verified on connection.
- No fake transaction hashes.
- No automatic message acceptance.
- Bridge operations require dedicated methods.
- Proof retrieval is not proof verification.
====================================================
*/

const Adapter = require("./adapter");

class AptosAdapter extends Adapter {

    constructor(options = {}) {

        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                chainId: 1,
                rpc: "https://fullnode.mainnet.aptoslabs.com/v1",
                explorer: "https://explorer.aptoslabs.com"
            },

            testnet: {
                chainId: 2,
                rpc: "https://fullnode.testnet.aptoslabs.com/v1",
                explorer: "https://explorer.aptoslabs.com"
            }
        };

        if (!networks[network]) {
            throw new Error("Unsupported Aptos network");
        }

        const config = networks[network];

        if (
            options.chainId !== undefined &&
            Number(options.chainId) !== config.chainId
        ) {
            throw new Error(
                "Aptos chainId does not match selected network"
            );
        }

        super({
            id: "aptos",
            name: "Aptos",
            chainId: config.chainId,
            rpc: options.rpc || config.rpc,
            explorer: options.explorer || config.explorer,
            client: options.client
        });

        this.client = options.client || this.client;

        this.network = network;

        this.nativeAsset = "APT";

        this.decimals = 8;

        this.confirmationPolicy =
            options.confirmationPolicy || "committed";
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
                `Aptos client method not implemented: ${method}`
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

        if (typeof address !== "string") {
            throw new Error("Aptos address must be a string");
        }

        let value = address.trim().toLowerCase();

        if (!/^0x[0-9a-f]{1,64}$/.test(value)) {
            throw new Error("Invalid Aptos account address");
        }

        // Normalize to the full 32-byte hexadecimal representation.
        value = "0x" + value.slice(2).padStart(64, "0");

        return value;
    }

    /*
    ==========================================
    AMOUNT CONVERSION
    ==========================================
    */

    _toOctas(amount, decimals = this.decimals) {

        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("Invalid APT amount");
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
            !/^0x[a-fA-F0-9]{64}$/.test(hash)
        ) {
            throw new Error("Invalid Aptos transaction hash");
        }

        return hash.toLowerCase();
    }

    /*
    ==========================================
    LEDGER VERSION
    ==========================================
    */

    _validateVersion(version) {

        let value;

        try {
            value = BigInt(version);
        } catch (_) {
            throw new Error("Invalid Aptos ledger version");
        }

        if (value < 0n) {
            throw new Error("Ledger version cannot be negative");
        }

        return value.toString();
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
                    "Aptos client must implement getChainId"
                );
            }

            const actualChainId =
                Number(await this.client.getChainId());

            if (actualChainId !== this.chainId) {
                throw new Error(
                    `Aptos network mismatch: expected ${this.chainId}, received ${actualChainId}`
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
                // Preserve the original error.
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

        return this._validateVersion(result);
    }

    /*
    ==========================================
    BALANCE
    ==========================================
    ==========================================
    */

    async balance(address, asset = "APT") {

        const account = this._validateAddress(address);

        const result = await this._call(
            "balance",
            account,
            asset
        );

        if (result === null || result === undefined) {
            throw new Error("Aptos balance response is empty");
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

        const sender =
            this._validateAddress(data.sender);

        const recipient =
            this._validateAddress(data.recipient);

        const amountOctas = this._toOctas(
            data.amount,
            data.decimals ?? this.decimals
        );

        const result = await this._call("transfer", {
            ...data,
            sender,
            recipient,
            amountOctas,
            chainId: this.chainId
        });

        if (!result || !result.hash) {
            throw new Error(
                "Aptos transfer did not return a transaction hash"
            );
        }

        this._validateHash(result.hash);

        this.metrics.transfers++;

        return {
            ...result,
            hash: result.hash.toLowerCase(),
            amountOctas,
            chainId: this.chainId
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
                "Dedicated Aptos bridge deposit method is required"
            );
        }

        const result = await this._call("deposit", data);

        if (!result || !result.hash) {
            throw new Error(
                "Aptos deposit did not return a transaction hash"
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
                "Dedicated Aptos bridge withdraw method is required"
            );
        }

        const result = await this._call("withdraw", data);

        if (!result || !result.hash) {
            throw new Error(
                "Aptos withdrawal did not return a transaction hash"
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

        const validTransaction =
            typeof transaction === "string" &&
            /^0x(?:[a-fA-F0-9]{2})+$/.test(transaction);

        const validBytes =
            transaction instanceof Uint8Array &&
            transaction.length > 0;

        if (!validTransaction && !validBytes) {
            throw new Error(
                "Aptos signed transaction must be non-empty hex bytes or Uint8Array"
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
                "Aptos broadcast did not return a transaction hash"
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
            "Incoming Aptos messages must be processed by the central BXS verification pipeline"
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
    BLOCK / LEDGER DATA
    ==========================================
    */

    async block(version) {

        const ledgerVersion =
            this._validateVersion(version);

        return await this._call(
            "block",
            ledgerVersion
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

        const committed =
            result.committed === true;

        const successful =
            result.success === true;

        const failed =
            result.success === false;

        return {
            ...result,

            hash: txHash,

            committed,

            successful,

            failed,

            confirmed: committed,

            finalityVerified:
                result.finalityVerified === true &&
                committed,

            chainId: this.chainId
        };
    }

    /*
    ==========================================
    TOKEN / FUNGIBLE ASSET
    ==========================================
    */

    async token(assetIdentifier) {

        if (
            typeof assetIdentifier !== "string" ||
            assetIdentifier.trim().length === 0
        ) {
            throw new Error("Aptos asset identifier is required");
        }

        return await this._call(
            "token",
            assetIdentifier.trim()
        ) || null;
    }

    /*
    ==========================================
    NFT
    ==========================================
    */

    async nft(tokenIdentifier) {

        if (
            typeof tokenIdentifier !== "string" ||
            tokenIdentifier.trim().length === 0
        ) {
            throw new Error("Aptos NFT identifier is required");
        }

        return await this._call(
            "nft",
            tokenIdentifier.trim()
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
            throw new Error("Aptos fee estimate is unavailable");
        }

        return result;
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

            // A separate verifier must validate Aptos proofs.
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

            adapter: "aptos",

            network: this.network,

            chainId: this.chainId,

            verifiedChainId:
                this.verifiedChainId || null,

            nativeAsset: this.nativeAsset,

            decimals: this.decimals,

            amountUnit: "Octas",

            confirmationPolicy: this.confirmationPolicy,

            connected: this.connected === true
        };
    }

}

module.exports = AptosAdapter;
