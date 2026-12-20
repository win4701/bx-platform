
"use strict";

/*
====================================================
BXS NETWORK
STELLAR BRIDGE ADAPTER
Version: 4.2.0
====================================================

Networks:
- Stellar Public Network
- Stellar Testnet

Native asset:
- XLM
- 1 XLM = 10,000,000 stroops

Security:
- No fabricated transaction hashes.
- No implicit success responses.
- Network Passphrase verification.
- Exact amount conversion using BigInt.
- Stellar transaction hashes are validated.
- Proof retrieval is not proof verification.
====================================================
*/

const Adapter = require("./adapter");

const NETWORKS = {
    mainnet: {
        chainId: 148,
        name: "Stellar Public Network",
        passphrase: "Public Global Stellar Network ; September 2015",
        rpc: "https://horizon.stellar.org",
        explorer: "https://stellar.expert/explorer/public"
    },

    testnet: {
        chainId: 149,
        name: "Stellar Testnet",
        passphrase: "Test SDF Network ; September 2015",
        rpc: "https://horizon-testnet.stellar.org",
        explorer: "https://stellar.expert/explorer/testnet"
    }
};

class StellarAdapter extends Adapter {

    constructor(options = {}) {
        const network = options.network || "mainnet";
        const networkConfig = NETWORKS[network];

        if (!networkConfig && options.chainId === undefined) {
            throw new Error(
                `Unsupported Stellar network: ${network}`
            );
        }

        super({
            id: "stellar",
            name: networkConfig?.name || "Stellar",
            chainId: options.chainId ?? networkConfig.chainId,
            rpc: options.rpc || networkConfig?.rpc || null,
            explorer: options.explorer || networkConfig?.explorer || null,
            client: options.client
        });

        this.client = options.client || this.client || null;
        this.network = network;

        this.networkPassphrase =
            options.networkPassphrase ||
            networkConfig?.passphrase ||
            null;

        this._networkVerified = false;

        this.confirmationPolicy =
            options.confirmationPolicy || "ledger-closed";
    }

    // =================================================
    // INTERNAL HELPERS
    // =================================================

    _error(code, message, details = {}) {
        const ErrorClass = Adapter.AdapterError;

        if (ErrorClass) {
            return new ErrorClass(code, message, details);
        }

        const error = new Error(message);
        error.code = code;
        error.details = details;

        return error;
    }

    _requireClient() {
        if (!this.client) {
            throw this._error(
                "STELLAR_CLIENT_MISSING",
                "Stellar client is not configured"
            );
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw this._error(
                "STELLAR_METHOD_NOT_SUPPORTED",
                `Stellar client does not implement ${method}()`,
                { method }
            );
        }
    }

    _assertReady() {
        this._requireClient();

        if (!this.connected) {
            throw this._error(
                "STELLAR_NOT_CONNECTED",
                "Stellar adapter is not connected"
            );
        }

        if (!this._networkVerified) {
            throw this._error(
                "STELLAR_NETWORK_NOT_VERIFIED",
                "Stellar network passphrase has not been verified"
            );
        }
    }

    async _run(operation, callback) {
        this._assertReady();

        this.metrics.requests++;

        try {
            return await callback();
        } catch (error) {
            this.metrics.failures =
                (this.metrics.failures || 0) + 1;

            this.lastError = {
                operation,
                code: error.code || "STELLAR_OPERATION_FAILED",
                message: error.message,
                timestamp: Date.now()
            };

            throw error;
        }
    }

    _validateAmount(amount) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "number" &&
            typeof amount !== "bigint"
        ) {
            throw this._error(
                "INVALID_STELLAR_AMOUNT",
                "Amount must be a decimal value"
            );
        }

        const value = String(amount);

        if (!/^(0|[1-9]\d*)(\.\d{1,7})?$/.test(value)) {
            throw this._error(
                "INVALID_STELLAR_AMOUNT",
                "XLM amount must be positive with up to 7 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const stroops =
            BigInt(whole) * 10000000n +
            BigInt(fraction.padEnd(7, "0"));

        if (stroops <= 0n) {
            throw this._error(
                "INVALID_STELLAR_AMOUNT",
                "Amount must be greater than zero"
            );
        }

        return {
            decimal: value,
            stroops: stroops.toString()
        };
    }

    _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(hash)
        ) {
            throw this._error(
                "INVALID_STELLAR_HASH",
                "Stellar transaction hash must be 64 hexadecimal characters"
            );
        }

        return hash.toLowerCase();
    }

    async _validateAddress(address) {
        this._assertReady();

        if (
            typeof address !== "string" ||
            address.trim().length === 0
        ) {
            throw this._error(
                "INVALID_STELLAR_ADDRESS",
                "Stellar account address is required"
            );
        }

        this._requireMethod("validateAddress");

        const result = await this.client.validateAddress(
            address.trim(),
            {
                network: this.network,
                networkPassphrase: this.networkPassphrase
            }
        );

        const valid =
            result === true ||
            result?.valid === true;

        if (!valid) {
            throw this._error(
                "INVALID_STELLAR_ADDRESS",
                "Stellar client rejected the address"
            );
        }

        return address.trim();
    }

    _validateMemo(memo) {
        if (memo === undefined || memo === null) {
            return null;
        }

        if (
            typeof memo !== "string" &&
            typeof memo !== "number" &&
            typeof memo !== "bigint"
        ) {
            throw this._error(
                "INVALID_STELLAR_MEMO",
                "Memo must be a string or integer"
            );
        }

        const value = String(memo);

        if (Buffer.byteLength(value, "utf8") > 28) {
            throw this._error(
                "INVALID_STELLAR_MEMO",
                "Stellar text memo cannot exceed 28 bytes"
            );
        }

        return value;
    }

    _normalizeTransaction(result, operation) {
        if (!result || typeof result !== "object") {
            throw this._error(
                "INVALID_STELLAR_RESPONSE",
                `${operation} returned an invalid response`
            );
        }

        const hash =
            result.hash ||
            result.transactionHash ||
            result.id;

        if (!hash) {
            throw this._error(
                "STELLAR_HASH_MISSING",
                `${operation} did not return a transaction hash`
            );
        }

        return {
            ...result,
            hash: this._validateHash(hash),
            status: result.status || "PENDING",
            network: this.network,
            chainId: this.chainId
        };
    }

    // =================================================
    // CONNECTION
    // =================================================

    async connect() {
        this._requireClient();

        if (typeof this.client.connect === "function") {
            await this.client.connect();
        }

        let healthChecked = false;

        if (typeof this.client.ping === "function") {
            const result = await this.client.ping();

            if (result === false || result?.ok === false) {
                throw this._error(
                    "STELLAR_RPC_UNHEALTHY",
                    "Stellar RPC health check failed"
                );
            }

            healthChecked = true;
        } else if (typeof this.client.height === "function") {
            const ledger = await this.client.height();

            if (
                !Number.isSafeInteger(Number(ledger)) ||
                Number(ledger) < 0
            ) {
                throw this._error(
                    "STELLAR_RPC_UNHEALTHY",
                    "Stellar RPC returned an invalid ledger number"
                );
            }

            healthChecked = true;
        }

        if (!healthChecked) {
            throw this._error(
                "STELLAR_HEALTH_CHECK_UNAVAILABLE",
                "Client must implement ping() or height()"
            );
        }

        this.connected = true;
        this._networkVerified = false;

        try {
            await this.verifyNetwork();
        } catch (error) {
            this.connected = false;
            throw error;
        }

        this.connectedAt = Date.now();

        return {
            connected: true,
            network: this.network,
            chainId: this.chainId,
            networkVerified: true
        };
    }

    async disconnect() {
        if (
            this.client &&
            typeof this.client.disconnect === "function"
        ) {
            await this.client.disconnect();
        }

        this.connected = false;
        this._networkVerified = false;

        return {
            disconnected: true
        };
    }

    async verifyNetwork() {
        this._requireClient();

        if (!this.networkPassphrase) {
            throw this._error(
                "STELLAR_PASSPHRASE_MISSING",
                "Expected Stellar network passphrase is not configured"
            );
        }

        this._requireMethod("getNetworkPassphrase");

        const actualPassphrase =
            await this.client.getNetworkPassphrase();

        if (actualPassphrase !== this.networkPassphrase) {
            this._networkVerified = false;

            throw this._error(
                "STELLAR_NETWORK_MISMATCH",
                "Connected Stellar network does not match configuration",
                {
                    expected: this.networkPassphrase,
                    received: actualPassphrase
                }
            );
        }

        this._networkVerified = true;

        return {
            valid: true,
            network: this.network,
            networkPassphrase: actualPassphrase
        };
    }

    // =================================================
    // LEDGER HEIGHT
    // =================================================

    async height() {
        return this._run("height", async () => {
            this._requireMethod("height");

            const result = await this.client.height();
            const ledger = Number(result);

            if (
                !Number.isSafeInteger(ledger) ||
                ledger < 0
            ) {
                throw this._error(
                    "INVALID_STELLAR_LEDGER",
                    "Invalid Stellar ledger number"
                );
            }

            return ledger;
        });
    }

    // =================================================
    // BALANCE
    // =================================================

    async balance(address, asset = "XLM") {
        return this._run("balance", async () => {
            const validAddress =
                await this._validateAddress(address);

            if (
                typeof asset !== "string" ||
                asset.trim().length === 0
            ) {
                throw this._error(
                    "INVALID_STELLAR_ASSET",
                    "Asset identifier is required"
                );
            }

            this._requireMethod("balance");

            const result = await this.client.balance(
                validAddress,
                asset
            );

            if (
                typeof result !== "string" &&
                typeof result !== "number" &&
                typeof result !== "object"
            ) {
                throw this._error(
                    "INVALID_STELLAR_BALANCE",
                    "Client returned an invalid balance"
                );
            }

            return result;
        });
    }

    // =================================================
    // PAYMENT / TRANSFER
    // =================================================

    async transfer(data = {}) {
        return this._run("transfer", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_STELLAR_TRANSFER",
                    "Transfer data is required"
                );
            }

            const destination =
                await this._validateAddress(
                    data.to || data.destination
                );

            const amount =
                this._validateAmount(data.amount);

            const memo = this._validateMemo(data.memo);
            const asset = data.asset || "XLM";

            this._requireMethod("transfer");

            const result = await this.client.transfer({
                ...data,
                to: destination,
                amount: amount.decimal,
                amountStroops:
                    asset === "XLM" ? amount.stroops : undefined,
                asset,
                memo,
                networkPassphrase: this.networkPassphrase
            });

            const normalized =
                this._normalizeTransaction(result, "transfer");

            this.metrics.transfers++;

            return normalized;
        });
    }

    // =================================================
    // BRIDGE DEPOSIT
    // =================================================

    async deposit(data = {}) {
        return this._run("deposit", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_STELLAR_DEPOSIT",
                    "Deposit data is required"
                );
            }

            const destination =
                await this._validateAddress(
                    data.to || data.destination
                );

            const amount = this._validateAmount(data.amount);

            const memo = this._validateMemo(data.memo);

            this._requireMethod("deposit");

            const result = await this.client.deposit({
                ...data,
                to: destination,
                amount: amount.decimal,
                amountStroops: amount.stroops,
                memo,
                networkPassphrase: this.networkPassphrase
            });

            const normalized =
                this._normalizeTransaction(result, "deposit");

            this.metrics.deposits++;

            return normalized;
        });
    }

    // =================================================
    // BRIDGE WITHDRAW
    // =================================================

    async withdraw(data = {}) {
        return this._run("withdraw", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_STELLAR_WITHDRAWAL",
                    "Withdrawal data is required"
                );
            }

            const destination =
                await this._validateAddress(
                    data.to || data.destination
                );

            const amount = this._validateAmount(data.amount);

            this._requireMethod("withdraw");

            const result = await this.client.withdraw({
                ...data,
                to: destination,
                amount: amount.decimal,
                amountStroops: amount.stroops,
                networkPassphrase: this.networkPassphrase
            });

            const normalized =
                this._normalizeTransaction(result, "withdraw");

            this.metrics.withdrawals++;

            return normalized;
        });
    }

    // =================================================
    // BROADCAST XDR
    // =================================================

    async broadcast(transactionXDR) {
        return this._run("broadcast", async () => {
            if (
                typeof transactionXDR !== "string" ||
                transactionXDR.trim().length === 0
            ) {
                throw this._error(
                    "INVALID_STELLAR_XDR",
                    "Serialized Stellar transaction XDR is required"
                );
            }

            const xdr = transactionXDR.trim();

            if (!/^[A-Za-z0-9+/]+={0,2}$/.test(xdr)) {
                throw this._error(
                    "INVALID_STELLAR_XDR",
                    "Transaction XDR must be Base64 encoded"
                );
            }

            this._requireMethod("broadcast");

            const result = await this.client.broadcast(
                xdr,
                {
                    networkPassphrase: this.networkPassphrase
                }
            );

            const normalized =
                this._normalizeTransaction(
                    typeof result === "string"
                        ? { hash: result }
                        : result,
                    "broadcast"
                );

            this.metrics.broadcasts++;

            return normalized;
        });
    }

    // =================================================
    // BRIDGE MESSAGE TRANSPORT
    // =================================================

    async send(message) {
        return this._run("send", async () => {
            if (
                !message ||
                typeof message !== "object"
            ) {
                throw this._error(
                    "INVALID_BRIDGE_MESSAGE",
                    "Bridge message must be an object"
                );
            }

            this._requireMethod("send");

            const result = await this.client.send(message);

            if (!result || result.success !== true) {
                throw this._error(
                    "STELLAR_MESSAGE_SEND_FAILED",
                    "Client did not confirm message submission"
                );
            }

            return result;
        });
    }

    async receive() {
        throw this._error(
            "RECEIVE_HANDLED_BY_BRIDGE_CORE",
            "Incoming messages must be verified by the BXS message pipeline"
        );
    }

    // =================================================
    // TRANSACTION
    // =================================================

    async transaction(hash) {
        return this._run("transaction", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("transaction");

            return await this.client.transaction(validHash);
        });
    }

    // =================================================
    // LEDGER
    // =================================================

    async block(ledger) {
        return this._run("block", async () => {
            if (
                !Number.isSafeInteger(ledger) ||
                ledger < 1
            ) {
                throw this._error(
                    "INVALID_STELLAR_LEDGER",
                    "Ledger sequence must be a positive safe integer"
                );
            }

            this._requireMethod("block");

            return await this.client.block(ledger);
        });
    }

    // =================================================
    // TRANSACTION RESULT
    // =================================================

    async receipt(hash) {
        return this._run("receipt", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("receipt");

            const result = await this.client.receipt(validHash);

            if (!result || typeof result !== "object") {
                return null;
            }

            let successful = null;

            if (typeof result.successful === "boolean") {
                successful = result.successful;
            } else if (typeof result.success === "boolean") {
                successful = result.success;
            } else if (result.status === "SUCCESS") {
                successful = true;
            } else if (result.status === "FAILED") {
                successful = false;
            }

            const ledger =
                Number(result.ledger || result.ledgerSequence);

            const currentLedger =
                Number.isSafeInteger(ledger) && ledger > 0
                    ? await this.height()
                    : null;

            const ledgerClosed =
                currentLedger !== null &&
                currentLedger >= ledger;

            return {
                ...result,
                hash: validHash,
                successful,
                ledger: Number.isSafeInteger(ledger) ? ledger : null,
                currentLedger,
                ledgerClosed,
                finalityVerified:
                    ledgerClosed &&
                    result.ledgerVerified === true,
                finalityPolicy: this.confirmationPolicy
            };
        });
    }

    // =================================================
    // ASSET
    // =================================================

    async token(asset) {
        return this._run("token", async () => {
            if (
                typeof asset !== "string" ||
                asset.trim().length === 0
            ) {
                throw this._error(
                    "INVALID_STELLAR_ASSET",
                    "Asset code or identifier is required"
                );
            }

            this._requireMethod("token");

            return await this.client.token(asset);
        });
    }

    // =================================================
    // NFT
    // =================================================

    async nft(id) {
        return this._run("nft", async () => {
            if (
                typeof id !== "string" &&
                typeof id !== "number" &&
                typeof id !== "bigint"
            ) {
                throw this._error(
                    "INVALID_STELLAR_NFT_ID",
                    "Invalid NFT identifier"
                );
            }

            this._requireMethod("nft");

            return await this.client.nft(String(id));
        });
    }

    // =================================================
    // FEE
    // =================================================

    async estimateFee(transaction) {
        return this._run("estimateFee", async () => {
            if (
                !transaction ||
                typeof transaction !== "object"
            ) {
                throw this._error(
                    "INVALID_STELLAR_TRANSACTION",
                    "Transaction data is required"
                );
            }

            this._requireMethod("estimateFee");

            const result =
                await this.client.estimateFee(transaction);

            if (
                result === null ||
                result === undefined
            ) {
                throw this._error(
                    "STELLAR_FEE_UNAVAILABLE",
                    "Client did not return a fee estimate"
                );
            }

            return result;
        });
    }

    // =================================================
    // PROOF
    // =================================================

    async proof(hash) {
        return this._run("proof", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("proof");

            const result = await this.client.proof(validHash);

            if (!result || typeof result !== "object") {
                throw this._error(
                    "STELLAR_PROOF_UNAVAILABLE",
                    "Client did not return a proof"
                );
            }

            return {
                ...result,
                transactionHash: validHash,
                retrieved: true,
                verified: false,
                verificationRequired: true
            };
        });
    }

    // =================================================
    // STATUS
    // =================================================

    status() {
        const baseStatus =
            typeof super.status === "function"
                ? super.status()
                : {};

        return {
            ...baseStatus,
            adapter: "stellar",
            network: this.network,
            chainId: this.chainId,
            networkVerified: this._networkVerified,
            networkPassphrase: this.networkPassphrase,
            connected: Boolean(this.connected),
            confirmationPolicy: this.confirmationPolicy,
            explorer: this.explorer,
            lastError: this.lastError || null
        };
    }
}

StellarAdapter.NETWORKS = NETWORKS;
StellarAdapter.AdapterError = Adapter.AdapterError;

module.exports = StellarAdapter;
