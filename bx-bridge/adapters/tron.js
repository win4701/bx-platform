
"use strict";

/*
====================================================
BXS NETWORK
TON BRIDGE ADAPTER
Version: 4.2.0
====================================================

Security notes:
- No fabricated transaction hashes or success responses.
- TON address validation is delegated to the configured client.
- Amounts are validated as decimal TON values (up to 9 decimals).
- Transaction proof retrieval is NOT cryptographic proof verification.
- Finality must be verified by the BXS bridge core.
*/

const Adapter = require("./adapter");

const NETWORKS = {
    mainnet: {
        chainId: -239,
        explorer: "https://tonviewer.com"
    },
    testnet: {
        chainId: -3,
        explorer: "https://testnet.tonviewer.com"
    }
};

class TONAdapter extends Adapter {

    constructor(options = {}) {
        const network = options.network || "mainnet";
        const networkConfig = NETWORKS[network];

        if (!networkConfig && options.chainId === undefined) {
            throw new Error(`Unsupported TON network: ${network}`);
        }

        super({
            id: "ton",
            name: "TON",
            chainId: options.chainId ?? networkConfig.chainId,
            rpc: options.rpc || null,
            explorer: options.explorer || networkConfig?.explorer || null,
            client: options.client
        });

        this.client = options.client || this.client || null;
        this.network = network;

        this.confirmationPolicy =
            options.confirmationPolicy || "masterchain";

        this.requireFinality =
            options.requireFinality !== false;

        this.maxAmountDecimals = 9;

        this._chainVerified = false;
    }

    // ------------------------------------------------
    // INTERNAL HELPERS
    // ------------------------------------------------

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
                "TON_CLIENT_MISSING",
                "TON client is not configured"
            );
        }
    }

    _requireMethod(method) {
        this._requireClient();

        if (typeof this.client[method] !== "function") {
            throw this._error(
                "TON_METHOD_NOT_SUPPORTED",
                `TON client does not implement ${method}()`,
                { method }
            );
        }
    }

    _assertReady() {
        this._requireClient();

        if (!this.connected) {
            throw this._error(
                "TON_NOT_CONNECTED",
                "TON adapter is not connected"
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
                message: error.message,
                code: error.code || "TON_OPERATION_FAILED",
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
                "INVALID_TON_AMOUNT",
                "Amount must be a decimal string or number"
            );
        }

        const value = String(amount);

        if (!/^(0|[1-9]\d*)(\.\d{1,9})?$/.test(value)) {
            throw this._error(
                "INVALID_TON_AMOUNT",
                "Amount must be positive and have at most 9 decimals"
            );
        }

        const [whole, fraction = ""] = value.split(".");
        const nanoTON =
            BigInt(whole) * 1000000000n +
            BigInt(fraction.padEnd(9, "0"));

        if (nanoTON <= 0n) {
            throw this._error(
                "INVALID_TON_AMOUNT",
                "Amount must be greater than zero"
            );
        }

        return {
            decimal: value,
            nanoTON: nanoTON.toString()
        };
    }

    _validateHash(hash) {
        if (typeof hash !== "string") {
            throw this._error(
                "INVALID_TON_HASH",
                "TON transaction hash must be a string"
            );
        }

        const value = hash.trim();

        // Hexadecimal 32-byte hash.
        if (/^[a-fA-F0-9]{64}$/.test(value)) {
            return value;
        }

        // Base64 / Base64URL representation of 32 bytes.
        if (/^[A-Za-z0-9_-]{43,44}={0,1}$/.test(value)) {
            return value;
        }

        throw this._error(
            "INVALID_TON_HASH",
            "Invalid TON transaction hash format"
        );
    }

    async _validateAddress(address) {
        this._assertReady();

        if (
            typeof address !== "string" ||
            address.trim().length === 0
        ) {
            throw this._error(
                "INVALID_TON_ADDRESS",
                "TON address is required"
            );
        }

        this._requireMethod("validateAddress");

        const result = await this.client.validateAddress(
            address.trim(),
            { network: this.network }
        );

        const valid =
            result === true ||
            result?.valid === true;

        if (!valid) {
            throw this._error(
                "INVALID_TON_ADDRESS",
                "TON client rejected the address",
                { address }
            );
        }

        if (
            result?.network &&
            result.network !== this.network
        ) {
            throw this._error(
                "TON_NETWORK_MISMATCH",
                "Address belongs to a different TON network"
            );
        }

        return address.trim();
    }

    _normalizeTransaction(result, operation) {
        if (!result || typeof result !== "object") {
            throw this._error(
                "INVALID_TON_RESPONSE",
                `${operation} returned an invalid response`
            );
        }

        const hash =
            result.hash ||
            result.transactionHash ||
            result.txHash;

        if (!hash) {
            throw this._error(
                "TON_HASH_MISSING",
                `${operation} did not return a transaction hash`
            );
        }

        return {
            ...result,
            hash: this._validateHash(hash),
            status: result.status || "PENDING",
            network: this.network
        };
    }

    // ------------------------------------------------
    // CONNECTION
    // ------------------------------------------------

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
                    "TON_RPC_UNHEALTHY",
                    "TON RPC health check failed"
                );
            }

            healthChecked = true;
        } else if (typeof this.client.height === "function") {
            const height = await this.client.height();

            if (
                !Number.isSafeInteger(Number(height)) ||
                Number(height) < 0
            ) {
                throw this._error(
                    "TON_RPC_UNHEALTHY",
                    "TON RPC returned an invalid block height"
                );
            }

            healthChecked = true;
        }

        if (!healthChecked) {
            throw this._error(
                "TON_HEALTH_CHECK_UNAVAILABLE",
                "Client must implement ping() or height()"
            );
        }

        this.connected = true;

        // Chain identity verification is optional only when
        // the client does not expose a network identity method.
        this._chainVerified = false;

        if (typeof this.client.getGlobalId === "function") {
            const globalId = Number(
                await this.client.getGlobalId()
            );

            if (globalId !== Number(this.chainId)) {
                this.connected = false;

                throw this._error(
                    "TON_CHAIN_ID_MISMATCH",
                    "Connected TON network does not match configuration",
                    {
                        expected: this.chainId,
                        received: globalId
                    }
                );
            }

            this._chainVerified = true;
        }

        this.connectedAt = Date.now();

        return {
            connected: true,
            network: this.network,
            chainId: this.chainId,
            chainVerified: this._chainVerified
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

        return { disconnected: true };
    }

    // ------------------------------------------------
    // NETWORK
    // ------------------------------------------------

    async height() {
        return this._run("height", async () => {
            this._requireMethod("height");

            const result = await this.client.height();
            const height = Number(result);

            if (
                !Number.isSafeInteger(height) ||
                height < 0
            ) {
                throw this._error(
                    "INVALID_TON_HEIGHT",
                    "Invalid TON block height"
                );
            }

            return height;
        });
    }

    async verifyChainId() {
        return this._run("verifyChainId", async () => {
            this._requireMethod("getGlobalId");

            const globalId = Number(
                await this.client.getGlobalId()
            );

            if (globalId !== Number(this.chainId)) {
                this._chainVerified = false;

                throw this._error(
                    "TON_CHAIN_ID_MISMATCH",
                    "TON network identity mismatch",
                    {
                        expected: this.chainId,
                        received: globalId
                    }
                );
            }

            this._chainVerified = true;

            return {
                valid: true,
                chainId: globalId,
                network: this.network
            };
        });
    }

    // ------------------------------------------------
    // BALANCE
    // ------------------------------------------------

    async balance(address) {
        return this._run("balance", async () => {
            const validAddress =
                await this._validateAddress(address);

            this._requireMethod("balance");

            const result = await this.client.balance(
                validAddress
            );

            if (
                typeof result !== "string" &&
                typeof result !== "number" &&
                typeof result !== "bigint"
            ) {
                throw this._error(
                    "INVALID_TON_BALANCE",
                    "TON client returned an invalid balance"
                );
            }

            return String(result);
        });
    }

    // ------------------------------------------------
    // TRANSFER
    // ------------------------------------------------

    async transfer(data = {}) {
        return this._run("transfer", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_TRANSFER",
                    "Transfer data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount =
                this._validateAmount(data.amount);

            this._requireMethod("transfer");

            const result = await this.client.transfer({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountNano: amount.nanoTON,
                network: this.network
            });

            const normalized =
                this._normalizeTransaction(
                    result,
                    "transfer"
                );

            this.metrics.transfers++;

            return normalized;
        });
    }

    // ------------------------------------------------
    // DEPOSIT
    // ------------------------------------------------

    async deposit(data = {}) {
        return this._run("deposit", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_DEPOSIT",
                    "Deposit data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount =
                this._validateAmount(data.amount);

            this._requireMethod("deposit");

            const result = await this.client.deposit({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountNano: amount.nanoTON,
                network: this.network
            });

            const normalized =
                this._normalizeTransaction(
                    result,
                    "deposit"
                );

            this.metrics.deposits++;

            return normalized;
        });
    }

    // ------------------------------------------------
    // WITHDRAW
    // ------------------------------------------------

    async withdraw(data = {}) {
        return this._run("withdraw", async () => {
            if (!data || typeof data !== "object") {
                throw this._error(
                    "INVALID_WITHDRAWAL",
                    "Withdrawal data is required"
                );
            }

            const recipient =
                await this._validateAddress(
                    data.to || data.recipient
                );

            const amount =
                this._validateAmount(data.amount);

            this._requireMethod("withdraw");

            const result = await this.client.withdraw({
                ...data,
                to: recipient,
                amount: amount.decimal,
                amountNano: amount.nanoTON,
                network: this.network
            });

            const normalized =
                this._normalizeTransaction(
                    result,
                    "withdraw"
                );

            this.metrics.withdrawals++;

            return normalized;
        });
    }

    // ------------------------------------------------
    // BROADCAST
    // ------------------------------------------------

    async broadcast(boc) {
        return this._run("broadcast", async () => {
            if (
                typeof boc !== "string" ||
                boc.trim().length === 0
            ) {
                throw this._error(
                    "INVALID_TON_BOC",
                    "Serialized TON BOC is required"
                );
            }

            // TON BOC is normally supplied as base64.
            if (
                !/^[A-Za-z0-9+/]+={0,2}$/.test(boc.trim())
            ) {
                throw this._error(
                    "INVALID_TON_BOC",
                    "BOC must be a valid base64 string"
                );
            }

            this._requireMethod("broadcast");

            const result = await this.client.broadcast(
                boc.trim()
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

    // ------------------------------------------------
    // SEND / RECEIVE
    // ------------------------------------------------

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
                    "TON_MESSAGE_SEND_FAILED",
                    "TON client did not confirm message submission",
                    { result }
                );
            }

            return result;
        });
    }

    async receive() {
        throw this._error(
            "RECEIVE_HANDLED_BY_BRIDGE_CORE",
            "Incoming bridge messages must be verified by the BXS message pipeline"
        );
    }

    // ------------------------------------------------
    // TRANSACTION
    // ------------------------------------------------

    async transaction(hash) {
        return this._run("transaction", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("transaction");

            return await this.client.transaction(validHash);
        });
    }

    // ------------------------------------------------
    // BLOCK
    // ------------------------------------------------

    async block(blockId) {
        return this._run("block", async () => {
            if (
                typeof blockId !== "string" &&
                !Number.isSafeInteger(blockId)
            ) {
                throw this._error(
                    "INVALID_TON_BLOCK_ID",
                    "Invalid TON block identifier"
                );
            }

            this._requireMethod("block");

            return await this.client.block(blockId);
        });
    }

    // ------------------------------------------------
    // RECEIPT
    // ------------------------------------------------

    async receipt(hash) {
        return this._run("receipt", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("receipt");

            const result = await this.client.receipt(
                validHash
            );

            if (!result || typeof result !== "object") {
                return null;
            }

            const hasExplicitStatus =
                Object.prototype.hasOwnProperty.call(
                    result,
                    "success"
                ) ||
                Object.prototype.hasOwnProperty.call(
                    result,
                    "computeExitCode"
                ) ||
                Object.prototype.hasOwnProperty.call(
                    result,
                    "aborted"
                );

            let successful = null;

            if (
                Object.prototype.hasOwnProperty.call(
                    result,
                    "success"
                ) &&
                typeof result.success === "boolean"
            ) {
                successful = result.success;
            } else if (
                typeof result.aborted === "boolean"
            ) {
                successful = !result.aborted;
            } else if (
                Number.isInteger(result.computeExitCode)
            ) {
                successful = result.computeExitCode === 0;
            }

            return {
                ...result,
                hash: validHash,
                successful,
                statusVerified: hasExplicitStatus,
                finalized: result.finalized === true,
                finalityVerified:
                    result.finalized === true &&
                    result.masterchainVerified === true,
                finalityPolicy: this.confirmationPolicy
            };
        });
    }

    // ------------------------------------------------
    // TOKEN
    // ------------------------------------------------

    async token(address) {
        return this._run("token", async () => {
            const validAddress =
                await this._validateAddress(address);

            this._requireMethod("token");

            return await this.client.token(validAddress);
        });
    }

    // ------------------------------------------------
    // NFT
    // ------------------------------------------------

    async nft(id) {
        return this._run("nft", async () => {
            if (
                typeof id !== "string" &&
                typeof id !== "number" &&
                typeof id !== "bigint"
            ) {
                throw this._error(
                    "INVALID_TON_NFT_ID",
                    "Invalid TON NFT identifier"
                );
            }

            this._requireMethod("nft");

            return await this.client.nft(String(id));
        });
    }

    // ------------------------------------------------
    // FEE
    // ------------------------------------------------

    async estimateFee(transaction) {
        return this._run("estimateFee", async () => {
            if (
                !transaction ||
                typeof transaction !== "object"
            ) {
                throw this._error(
                    "INVALID_TON_TRANSACTION",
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
                    "TON_FEE_UNAVAILABLE",
                    "TON client did not return a fee estimate"
                );
            }

            return result;
        });
    }

    // ------------------------------------------------
    // PROOF
    // ------------------------------------------------

    async proof(hash) {
        return this._run("proof", async () => {
            const validHash = this._validateHash(hash);

            this._requireMethod("proof");

            const result = await this.client.proof(validHash);

            if (!result || typeof result !== "object") {
                throw this._error(
                    "TON_PROOF_UNAVAILABLE",
                    "TON client did not return a proof"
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

    // ------------------------------------------------
    // STATUS
    // ------------------------------------------------

    status() {
        const baseStatus =
            typeof super.status === "function"
                ? super.status()
                : {};

        return {
            ...baseStatus,
            adapter: "ton",
            network: this.network,
            chainId: this.chainId,
            connected: Boolean(this.connected),
            chainVerified: this._chainVerified,
            confirmationPolicy: this.confirmationPolicy,
            requireFinality: this.requireFinality,
            explorer: this.explorer,
            lastError: this.lastError || null
        };
    }
}

TONAdapter.NETWORKS = NETWORKS;
TONAdapter.AdapterError = Adapter.AdapterError;

module.exports = TONAdapter;
