
"use strict";

/*
====================================================
BXS NETWORK
POLYGON BRIDGE ADAPTER
Version: 4.2.0
====================================================

Networks:
- Polygon PoS Mainnet: 137
- Polygon Amoy Testnet: 80002

Native gas token:
- POL (legacy MATIC compatibility)

Security:
- No fabricated transaction hashes.
- No implicit success responses.
- Chain ID verification required.
- Exact 18-decimal amount conversion using BigInt.
- Bridge deposits and withdrawals require dedicated methods.
- Proof retrieval does not mean cryptographic verification.
====================================================
*/

const Adapter = require("./adapter");

const NETWORKS = {
    mainnet: {
        chainId: 137,
        name: "Polygon PoS",
        rpc: "https://polygon-rpc.com",
        explorer: "https://polygonscan.com"
    },

    amoy: {
        chainId: 80002,
        name: "Polygon Amoy",
        rpc: "https://rpc-amoy.polygon.technology",
        explorer: "https://amoy.polygonscan.com"
    }
};

class PolygonAdapter extends Adapter {

    constructor(options = {}) {
        const network = options.network || "mainnet";
        const networkConfig = NETWORKS[network];

        if (!networkConfig && options.chainId === undefined) {
            throw new Error(
                `Unsupported Polygon network: ${network}`
            );
        }

        super({
            id: "polygon",
            name: networkConfig?.name || "Polygon",
            chainId: options.chainId ?? networkConfig.chainId,
            rpc: options.rpc || networkConfig?.rpc || null,
            explorer: options.explorer || networkConfig?.explorer || null,
            client: options.client
        });

        this.client = options.client || this.client || null;
        this.network = network;

        this.confirmationDepth =
            Number.isSafeInteger(options.confirmationDepth) &&
            options.confirmationDepth >= 0
                ? options.confirmationDepth
                : 128;

        this.requireCheckpoint =
            options.requireCheckpoint !== false;

        this.nativeAsset = options.nativeAsset || "POL";

        if (!["POL", "MATIC"].includes(this.nativeAsset)) {
            throw new Error(
                "Native asset must be POL or MATIC"
            );
        }

        this._chainVerified = false;
        this._verifiedChainId = null;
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
                "POLYGON_CLIENT_MISSING",
                "Polygon client is not configured"
            );
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw this._error(
                "POLYGON_METHOD_NOT_SUPPORTED",
                `Polygon client does not implement ${method}()`,
                { method }
            );
        }
    }

    _assertReady() {
        this._requireClient();

        if (!this.connected) {
            throw this._error(
                "POLYGON_NOT_CONNECTED",
                "Polygon adapter is not connected"
            );
        }

        if (!this._chainVerified) {
            throw this._error(
                "POLYGON_CHAIN_NOT_VERIFIED",
                "Polygon chain ID has not been verified"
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
                code: error.code || "POLYGON_OPERATION_FAILED",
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
                "INVALID_POLYGON_AMOUNT",
                "Amount must be a decimal value"
            );
        }

        const value = String(amount);

        if (!/^(0|[1-9]\d*)(\.\d{1,18})?$/.test(value)) {
            throw this._error(
                "INVALID_POLYGON_AMOUNT",
                "Amount must be positive with up to 18 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");

        const wei =
            BigInt(whole) * 1000000000000000000n +
            BigInt(fraction.padEnd(18, "0"));

        if (wei <= 0n) {
            throw this._error(
                "INVALID_POLYGON_AMOUNT",
                "Amount must be greater than zero"
            );
        }

        return {
            decimal: value,
            wei: wei.toString()
        };
    }

    _validateHash(hash) {
        if (
            typeof hash !== "string" ||
            !/^0x[a-fA-F0-9]{64}$/.test(hash)
        ) {
            throw this._error(
                "INVALID_POLYGON_HASH",
                "Invalid Polygon transaction hash"
            );
        }

        return hash.toLowerCase();
    }

    _toBlockNumber(value) {
        if (
            typeof value === "string" &&
            /^0x[0-9a-fA-F]+$/.test(value)
        ) {
            return BigInt(value);
        }

        if (
            typeof value === "number" &&
            Number.isSafeInteger(value) &&
            value >= 0
        ) {
            return BigInt(value);
        }

        if (
            typeof value === "bigint" &&
            value >= 0n
        ) {
            return value;
        }

        if (
            typeof value === "string" &&
            /^\d+$/.test(value)
        ) {
            return BigInt(value);
        }

        return null;
    }

    async _validateAddress(address) {
        this._assertReady();

        if (
            typeof address !== "string" ||
            !/^0x[a-fA-F0-9]{40}$/.test(address)
        ) {
            throw this._error(
                "INVALID_POLYGON_ADDRESS",
                "Invalid EVM address format"
            );
        }

        this._requireMethod("validateAddress");

        const result = await this.client.validateAddress(
            address,
            {
                chainId: this.chainId,
                network: this.network
            }
        );

        const valid =
            result === true ||
            result?.valid === true;

        if (!valid) {
            throw this._error(
                "INVALID_POLYGON_ADDRESS",
                "Polygon client rejected the address"
            );
        }

        if (
            result?.chainId !== undefined &&
            Number(result.chainId) !== Number(this.chainId)
        ) {
            throw this._error(
                "POLYGON_ADDRESS_NETWORK_MISMATCH",
                "Address validation returned a different chain ID"
            );
        }

        return address;
    }

    _normalizeTransaction(result, operation) {
        if (!result || typeof result !== "object") {
            throw this._error(
                "INVALID_POLYGON_RESPONSE",
                `${operation} returned an invalid response`
            );
        }

        const hash =
            result.hash ||
            result.transactionHash ||
            result.txHash;

        if (!hash) {
            throw this._error(
                "POLYGON_HASH_MISSING",
                `${operation} did not return a transaction hash`
            );
        }

        return {
            ...result,
            hash: this._validateHash(hash),
            status: result.status || "PENDING",
            chainId: this.chainId,
            network: this.network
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
                    "POLYGON_RPC_UNHEALTHY",
                    "Polygon RPC health check failed"
                );
            }

            healthChecked = true;
        } else if (typeof this.client.height === "function") {
            const height = await this.client.height();
            const blockNumber = this._toBlockNumber(height);

            if (blockNumber === null) {
                throw this._error(
                    "POLYGON_RPC_UNHEALTHY",
                    "Polygon RPC returned an invalid block number"
                );
            }

            healthChecked = true;
        }

        if (!healthChecked) {
            throw this._error(
                "POLYGON_HEALTH_CHECK_UNAVAILABLE",
                "Client must implement ping() or height()"
            );
        }

        this.connected = true;
        this._chainVerified = false;
        this._verifiedChainId = null;

        try {
            await this.verifyChainId();
        } catch (error) {
            this.connected = false;
            throw error;
        }

        this.connectedAt = Date.now();

        return {
            connected: true,
            network: this.network,
            chainId: this.chainId,
            chainVerified: true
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
        this._chainVerified = false;
        this._verifiedChainId = null;

        return {
            disconnected: true
        };
    }

    async verifyChainId() {
        this._requireClient();
        this._requireMethod("getChainId");

        const actualChainId = Number(
            await this.client.getChainId()
        );

        if (
            !Number.isSafeInteger(actualChainId) ||
            actualChainId !== Number(this.chainId)
        ) {
            this._chainVerified = false;
            this._verifiedChainId = actualChainId;

            throw this._error(
                "POLYGON_CHAIN_ID_MISMATCH",
                "Connected network does not match configured Polygon network",
                {
                    expected: this.chainId,
                    received: actualChainId
                }
            );
        }

        this._chainVerified = true;
        this._verifiedChainId = actualChainId;

        return {
            valid: true,
            chainId: actualChainId,
            network: this.network
        };
    }

    // =================================================
    // BLOCK HEIGHT
    // =================================================

    async height() {
        return this._run("height", async () => {
            this._requireMethod("height");

            const result = await this.client.height();
            const height = this._toBlockNumber(result);

            if (height === null || height > BigInt(Number.MAX_SAFE_INTEGER)) {
                throw this._error(
                    "INVALID_POLYGON_HEIGHT",
                    "Invalid Polygon block height"
                );
            }

            return Number(height);
        });
    }

    // =================================================
    // BALANCE
    // =================================================

    async balance(address, asset = this.nativeAsset) {
        return this._run("balance", async () => {
            const validAddress =
                await this._validateAddress(address);

            if (
                typeof asset !== "string" ||
                asset.trim().length === 0
            ) {
                throw this._error(
                    "INVALID_POLYGON_ASSET",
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
                typeof result !== "bigint" &&
                (!result || typeof result !== "object")
            ) {
                throw this._error(
                    "INVALID_POLYGON_BALANCE",
                    "Client returned an invalid balance"
                );
            }

            return result;
        });
    }

    // =================================================
    // TRANSFER
    // =================================================

    async transfer(data = {}) {
        return this._run("transfer", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_POLYGON_TRANSFER",
                    "Transfer data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount = this._validateAmount(data.amount);
            const asset = data.asset || this.nativeAsset;

            this._requireMethod("transfer");

            const result = await this.client.transfer({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountWei: asset === this.nativeAsset
                    ? amount.wei
                    : undefined,
                asset,
                chainId: this.chainId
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
                    "INVALID_POLYGON_DEPOSIT",
                    "Deposit data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount = this._validateAmount(data.amount);

            // Must implement a real bridge deposit workflow.
            this._requireMethod("deposit");

            const result = await this.client.deposit({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountWei: amount.wei,
                destinationChainId: this.chainId
            });

            const normalized =
                this._normalizeTransaction(result, "deposit");

            this.metrics.deposits++;

            return normalized;
        });
    }

    // =================================================
    // BRIDGE WITHDRAWAL
    // =================================================

    async withdraw(data = {}) {
        return this._run("withdraw", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_POLYGON_WITHDRAWAL",
                    "Withdrawal data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount = this._validateAmount(data.amount);

            // Must implement the actual Polygon bridge exit process.
            this._requireMethod("withdraw");

            const result = await this.client.withdraw({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountWei: amount.wei,
                sourceChainId: this.chainId
            });

            const normalized =
                this._normalizeTransaction(result, "withdraw");

            this.metrics.withdrawals++;

            return normalized;
        });
    }

    // =================================================
    // BROADCAST
    // =================================================

    async broadcast(rawTransaction) {
        return this._run("broadcast", async () => {
            if (
                typeof rawTransaction !== "string" ||
                !/^0x([a-fA-F0-9]{2})+$/.test(rawTransaction)
            ) {
                throw this._error(
                    "INVALID_RAW_TRANSACTION",
                    "Raw transaction must be 0x-prefixed even-length hex"
                );
            }

            this._requireMethod("broadcast");

            const result = await this.client.broadcast(
                rawTransaction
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
    // BRIDGE MESSAGING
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
                    "POLYGON_MESSAGE_SEND_FAILED",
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
    // BLOCK
    // =================================================

    async block(blockNumber) {
        return this._run("block", async () => {
            const number = this._toBlockNumber(blockNumber);

            if (number === null) {
                throw this._error(
                    "INVALID_POLYGON_BLOCK",
                    "Invalid block number"
                );
            }

            this._requireMethod("block");

            return await this.client.block(number.toString());
        });
    }

    // =================================================
    // RECEIPT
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

            if (
                result.status === 1 ||
                result.status === "0x1" ||
                result.status === "1"
            ) {
                successful = true;
            } else if (
                result.status === 0 ||
                result.status === "0x0" ||
                result.status === "0"
            ) {
                successful = false;
            }

            let confirmations = null;

            const includedBlock =
                this._toBlockNumber(result.blockNumber);

            if (includedBlock !== null) {
                const latest = BigInt(await this.height());

                if (latest >= includedBlock) {
                    confirmations = (
                        latest - includedBlock + 1n
                    ).toString();
                }
            }

            const l2Confirmed =
                confirmations !== null &&
                BigInt(confirmations) >=
                    BigInt(this.confirmationDepth);

            // Polygon PoS checkpoint/finality must be supplied
            // by a trusted client implementation.
            const checkpointVerified =
                result.checkpointVerified === true &&
                result.checkpointed === true;

            return {
                ...result,
                hash: validHash,
                successful,
                confirmations,
                l2Confirmed,
                checkpointed: checkpointVerified,
                finalityVerified: checkpointVerified,
                finalityPolicy: this.requireCheckpoint
                    ? "polygon-checkpoint-verification-required"
                    : "l2-confirmations-only"
            };
        });
    }

    // =================================================
    // TOKEN
    // =================================================

    async token(address) {
        return this._run("token", async () => {
            const validAddress =
                await this._validateAddress(address);

            this._requireMethod("token");

            return await this.client.token(validAddress);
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
                    "INVALID_POLYGON_NFT_ID",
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
                    "INVALID_POLYGON_TRANSACTION",
                    "Transaction data is required"
                );
            }

            if (typeof this.client.estimateGas === "function") {
                return await this.client.estimateGas(transaction);
            }

            if (typeof this.client.estimateFee === "function") {
                return await this.client.estimateFee(transaction);
            }

            throw this._error(
                "POLYGON_FEE_UNAVAILABLE",
                "Client must implement estimateGas() or estimateFee()"
            );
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
                    "POLYGON_PROOF_UNAVAILABLE",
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
            adapter: "polygon",
            network: this.network,
            chainId: this.chainId,
            connected: Boolean(this.connected),
            chainVerified: this._chainVerified,
            verifiedChainId: this._verifiedChainId,
            nativeAsset: this.nativeAsset,
            confirmationDepth: this.confirmationDepth,
            requireCheckpoint: this.requireCheckpoint,
            explorer: this.explorer,
            lastError: this.lastError || null
        };
    }
}

PolygonAdapter.NETWORKS = NETWORKS;
PolygonAdapter.AdapterError = Adapter.AdapterError;

module.exports = PolygonAdapter;
