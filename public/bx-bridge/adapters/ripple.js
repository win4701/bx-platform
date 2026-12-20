
"use strict";

/*
====================================================
BXS NETWORK
RIPPLE (XRPL) BRIDGE ADAPTER
Version: 4.2.0
====================================================

Notes:
- CommonJS
- XRP native unit: drops (1 XRP = 1,000,000 drops)
- chainId 144 is the BXS internal identifier.
- XRPL transaction finality is based on validated ledgers.
- Bridge deposit/withdraw require dedicated client methods.
- Cryptographic proof verification is not implemented here.
*/

const Adapter = require("./adapter");

const XRP_DROPS = 1_000_000n;
const XRP_ADDRESS_REGEX = /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
const TX_HASH_REGEX = /^[A-Fa-f0-9]{64}$/;
const HEX_REGEX = /^(?:[A-Fa-f0-9]{2})+$/;

class RippleAdapter extends Adapter {
    constructor(options = {}) {
        const network = options.network || "mainnet";

        const networks = {
            mainnet: {
                networkId: 0,
                rpc: "https://s1.ripple.com:51234",
                explorer: "https://livenet.xrpl.org"
            },
            testnet: {
                networkId: 1,
                rpc: "https://s.altnet.rippletest.net:51234",
                explorer: "https://testnet.xrpl.org"
            },
            devnet: {
                networkId: 2,
                rpc: "https://s.devnet.rippletest.net:51234",
                explorer: "https://devnet.xrpl.org"
            }
        };

        const config = networks[network];

        if (!config) {
            throw new Error(`Unsupported XRPL network: ${network}`);
        }

        super({
            id: "ripple",
            name: "XRP Ledger",
            chainId: options.chainId ?? 144,
            rpc: options.rpc || config.rpc,
            explorer: options.explorer || config.explorer
        });

        this.client = options.client || null;
        this.network = network;

        this.networkId =
            options.networkId ?? config.networkId;

        this.minimumLedgerVersion =
            options.minimumLedgerVersion ?? 1;

        this.connected = false;
    }

    // ------------------------------------------------
    // INTERNAL HELPERS
    // ------------------------------------------------

    _requireClient() {
        if (!this.client) {
            throw new Error("XRPL client is not configured");
        }
    }

    _requireConnected() {
        this._requireClient();

        if (!this.connected) {
            throw new Error("XRPL adapter is not connected");
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw new Error(
                `XRPL client method "${method}" is not implemented`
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
            !XRP_ADDRESS_REGEX.test(address)
        ) {
            throw new Error("Invalid XRPL classic address");
        }

        // Full Base58Check validation should be performed
        // by the configured XRPL client or address library.
        if (typeof this.client?.validateAddress === "function") {
            const result = this.client.validateAddress(address);

            if (result !== true) {
                throw new Error("XRPL address checksum validation failed");
            }
        } else {
            throw new Error(
                "XRPL client must implement validateAddress()"
            );
        }

        return address;
    }

    _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            !TX_HASH_REGEX.test(hash)
        ) {
            throw new Error("Invalid XRPL transaction hash");
        }

        return hash.toUpperCase();
    }

    _validateLedgerIndex(index) {
        const value = Number(index);

        if (
            !Number.isSafeInteger(value) ||
            value < this.minimumLedgerVersion
        ) {
            throw new Error("Invalid XRPL ledger index");
        }

        return value;
    }

    _validateDestinationTag(tag) {
        if (tag === undefined || tag === null) {
            return undefined;
        }

        if (
            !Number.isInteger(tag) ||
            tag < 0 ||
            tag > 0xFFFFFFFF
        ) {
            throw new Error(
                "Destination tag must be an unsigned 32-bit integer"
            );
        }

        return tag;
    }

    _xrpToDrops(amount) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw new Error("XRP amount must be a decimal value");
        }

        const value = String(amount);

        if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value)) {
            throw new Error(
                "Invalid XRP amount: maximum precision is 6 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");
        const drops =
            BigInt(whole) * XRP_DROPS +
            BigInt((fraction + "000000").slice(0, 6));

        if (drops <= 0n) {
            throw new Error("XRP amount must be greater than zero");
        }

        return drops.toString();
    }

    _normalizeTransactionHash(result) {
        const hash =
            typeof result === "string"
                ? result
                : result?.hash || result?.txid;

        return this._validateHash(hash);
    }

    // ------------------------------------------------
    // CONNECTION
    // ------------------------------------------------

    async connect() {
        this._requireClient();

        try {
            await super.connect();

            if (typeof this.client.getNetworkId === "function") {
                const actualNetworkId =
                    await this.client.getNetworkId();

                if (
                    Number(actualNetworkId) !==
                    Number(this.networkId)
                ) {
                    throw new Error(
                        `XRPL network mismatch: expected ${this.networkId}, received ${actualNetworkId}`
                    );
                }
            } else {
                throw new Error(
                    "XRPL client must implement getNetworkId() for network verification"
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
        if (this.client && typeof this.client.disconnect === "function") {
            await this.client.disconnect();
        }

        this.connected = false;

        return { disconnected: true };
    }

    // ------------------------------------------------
    // LEDGER HEIGHT
    // ------------------------------------------------

    async height() {
        const result = await this._call("height");

        const index =
            typeof result === "object"
                ? result?.ledger_index ?? result?.index
                : result;

        return this._validateLedgerIndex(index);
    }

    // ------------------------------------------------
    // BALANCE
    // ------------------------------------------------

    async balance(address, asset = "XRP") {
        this._validateAddress(address);

        if (
            typeof asset !== "string" ||
            asset.length === 0
        ) {
            throw new Error("Invalid asset identifier");
        }

        return this._call("balance", address, asset);
    }

    // ------------------------------------------------
    // TRANSFER
    // ------------------------------------------------

    async transfer(data = {}) {
        this._requireConnected();

        if (!data || typeof data !== "object") {
            throw new Error("Transfer data is required");
        }

        const destination =
            this._validateAddress(data.destination || data.to);

        const amountDrops = data.amountDrops !== undefined
            ? String(data.amountDrops)
            : this._xrpToDrops(data.amountXrp ?? data.amount);

        if (!/^[1-9]\d*$/.test(amountDrops)) {
            throw new Error("amountDrops must be a positive integer");
        }

        const destinationTag =
            this._validateDestinationTag(data.destinationTag);

        const payload = {
            ...data,
            destination,
            amountDrops,
            ...(destinationTag !== undefined
                ? { destinationTag }
                : {})
        };

        delete payload.amount;
        delete payload.amountXrp;
        delete payload.to;

        const result = await this._call("transfer", payload);

        const hash = this._normalizeTransactionHash(result);

        this.metrics.transfers++;

        return {
            hash,
            status: result?.status || "SUBMITTED",
            network: this.network
        };
    }

    // ------------------------------------------------
    // BRIDGE DEPOSIT
    // ------------------------------------------------

    async deposit(data = {}) {
        this._requireConnected();

        if (!data || typeof data !== "object") {
            throw new Error("Deposit data is required");
        }

        if (!data.bridgeId) {
            throw new Error("bridgeId is required for deposit");
        }

        const result = await this._call("deposit", data);
        const hash = this._normalizeTransactionHash(result);

        this.metrics.deposits++;

        return {
            ...result,
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // ------------------------------------------------
    // BRIDGE WITHDRAW
    // ------------------------------------------------

    async withdraw(data = {}) {
        this._requireConnected();

        if (!data || typeof data !== "object") {
            throw new Error("Withdrawal data is required");
        }

        if (!data.bridgeId) {
            throw new Error("bridgeId is required for withdrawal");
        }

        const result = await this._call("withdraw", data);
        const hash = this._normalizeTransactionHash(result);

        this.metrics.withdrawals++;

        return {
            ...result,
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // ------------------------------------------------
    // BROADCAST SIGNED TRANSACTION
    // ------------------------------------------------

    async broadcast(transaction) {
        this._requireConnected();

        if (
            typeof transaction !== "string" ||
            !HEX_REGEX.test(transaction)
        ) {
            throw new Error(
                "Signed XRPL transaction must be a non-empty hexadecimal blob"
            );
        }

        const result = await this._call(
            "broadcast",
            transaction.toUpperCase()
        );

        const hash = this._normalizeTransactionHash(result);

        this.metrics.broadcasts++;

        return {
            hash,
            status: result?.status || "SUBMITTED"
        };
    }

    // ------------------------------------------------
    // BRIDGE MESSAGE TRANSPORT
    // ------------------------------------------------

    async send(message) {
        if (!message || typeof message !== "object") {
            throw new Error("Bridge message is required");
        }

        return this._call("send", message);
    }

    async receive(message) {
        if (!message || typeof message !== "object") {
            throw new Error("Bridge message is required");
        }

        // The client must perform authentication, replay checks,
        // and message validation. This adapter does not auto-accept.
        return this._call("receive", message);
    }

    // ------------------------------------------------
    // TRANSACTION
    // ------------------------------------------------

    async transaction(hash) {
        return this._call(
            "transaction",
            this._validateHash(hash)
        );
    }

    // ------------------------------------------------
    // BLOCK / LEDGER
    // ------------------------------------------------

    async block(ledgerIndex) {
        return this._call(
            "block",
            this._validateLedgerIndex(ledgerIndex)
        );
    }

    // ------------------------------------------------
    // RECEIPT
    // ------------------------------------------------

    async receipt(hash) {
        const result = await this._call(
            "receipt",
            this._validateHash(hash)
        );

        if (!result) {
            return null;
        }

        const validated =
            result.validated === true;

        const ledgerIndex =
            result.ledger_index ?? result.ledgerIndex ?? null;

        return {
            ...result,
            hash: this._validateHash(
                result.hash || result.transaction_hash || hash
            ),
            validated,
            ledgerIndex,
            successful:
                validated &&
                result.meta?.TransactionResult === "tesSUCCESS",
            finalityVerified: false
        };
    }

    // ------------------------------------------------
    // TOKEN / ISSUED ASSET
    // ------------------------------------------------

    async token(asset) {
        if (
            typeof asset !== "string" ||
            asset.length === 0
        ) {
            throw new Error("Asset identifier is required");
        }

        return this._call("token", asset);
    }

    // ------------------------------------------------
    // NFT
    // ------------------------------------------------

    async nft(id) {
        if (
            typeof id !== "string" ||
            id.length === 0
        ) {
            throw new Error("NFT identifier is required");
        }

        return this._call("nft", id);
    }

    // ------------------------------------------------
    // FEE
    // ------------------------------------------------

    async estimateFee(transaction) {
        if (!transaction || typeof transaction !== "object") {
            throw new Error("Transaction data is required");
        }

        return this._call("estimateFee", transaction);
    }

    // ------------------------------------------------
    // PROOF
    // ------------------------------------------------

    async proof(hash) {
        const result = await this._call(
            "proof",
            this._validateHash(hash)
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

    // ------------------------------------------------
    // STATUS
    // ------------------------------------------------

    async status() {
        const baseStatus =
            typeof super.status === "function"
                ? await super.status()
                : {};

        return {
            ...baseStatus,
            adapter: "ripple",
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

RippleAdapter.XRP_DROPS = XRP_DROPS;

module.exports = RippleAdapter;
