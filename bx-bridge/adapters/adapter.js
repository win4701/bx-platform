
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE BASE ADAPTER
Version: 4.2.0
====================================================

Core adapter for all BXS bridge networks.

Security principles:
- No fake transactions or hashes.
- No fake balances or fee estimates.
- No automatic successful connection.
- Explicit client integration.
- Unified error handling and metrics.
- Safe input validation.
====================================================
*/

const EventEmitter = require("events");

// ==================================================
// ERRORS
// ==================================================

class AdapterError extends Error {

    constructor(code, message, details = {}) {

        super(message);

        this.name = "AdapterError";
        this.code = code;
        this.details = details;

        Error.captureStackTrace?.(
            this,
            AdapterError
        );
    }

}

// ==================================================
// BASE ADAPTER
// ==================================================

class Adapter extends EventEmitter {

    constructor(options = {}) {

        super();

        this.id = options.id || "adapter";

        this.name =
            options.name || "Generic Adapter";

        this.chainId =
            options.chainId ?? 0;

        this.rpc =
            options.rpc || null;

        this.explorer =
            options.explorer || null;

        this.client =
            options.client || null;

        this.connected = false;

        this.startedAt = null;

        this.lastConnectedAt = null;

        this.lastDisconnectedAt = null;

        this.lastError = null;

        this.metrics = {

            requests: 0,
            broadcasts: 0,
            transfers: 0,
            deposits: 0,
            withdrawals: 0,
            failures: 0,
            connections: 0,
            disconnections: 0

        };

        this._connecting = null;

        this._disconnecting = false;

        this._validateConfiguration();

    }

    // ==============================================
    // CONFIGURATION
    // ==============================================

    _validateConfiguration() {

        if (
            typeof this.id !== "string" ||
            !this.id.trim()
        ) {

            throw new AdapterError(
                "INVALID_ADAPTER_ID",
                "Adapter ID is required."
            );

        }

        if (
            typeof this.name !== "string" ||
            !this.name.trim()
        ) {

            throw new AdapterError(
                "INVALID_ADAPTER_NAME",
                "Adapter name is required."
            );

        }

        if (
            !Number.isSafeInteger(this.chainId) ||
            this.chainId < 0
        ) {

            throw new AdapterError(
                "INVALID_CHAIN_ID",
                "Chain ID must be a non-negative safe integer."
            );

        }

    }

    setClient(client) {

        if (
            !client ||
            typeof client !== "object"
        ) {

            throw new AdapterError(
                "INVALID_CLIENT",
                "A valid network client is required."
            );

        }

        if (this.connected) {

            throw new AdapterError(
                "ADAPTER_ALREADY_CONNECTED",
                "Disconnect before replacing the client."
            );

        }

        this.client = client;

        return this;

    }

    // ==============================================
    // INTERNAL HELPERS
    // ==============================================

    _assertClient() {

        if (!this.client) {

            throw new AdapterError(
                "CLIENT_NOT_CONFIGURED",
                `${this.name} client is not configured.`
            );

        }

        return this.client;

    }

    _assertConnected() {

        if (!this.connected) {

            throw new AdapterError(
                "ADAPTER_NOT_CONNECTED",
                `${this.name} adapter is not connected.`
            );

        }

    }

    _assertMethod(method) {

        const client = this._assertClient();

        if (
            typeof client[method] !== "function"
        ) {

            throw new AdapterError(
                "CLIENT_METHOD_NOT_IMPLEMENTED",
                `Client method '${method}' is not implemented.`,
                { method, adapter: this.id }
            );

        }

        return client[method].bind(client);

    }

    async _execute(method, ...args) {

        this.metrics.requests++;

        try {

            const fn = this._assertMethod(method);

            const result = await fn(...args);

            if (result === undefined || result === null) {

                throw new AdapterError(
                    "EMPTY_CLIENT_RESPONSE",
                    `Client method '${method}' returned an empty response.`
                );

            }

            this.lastError = null;

            return result;

        } catch (error) {

            this.metrics.failures++;

            this.lastError = {

                code: error.code || "CLIENT_OPERATION_FAILED",

                message: error.message,

                timestamp: Date.now()

            };

            this.emit("error:operation", {

                adapter: this.id,

                method,

                error

            });

            throw error;

        }

    }

    _validateAddress(address, field = "address") {

        if (
            typeof address !== "string" ||
            !address.trim()
        ) {

            throw new AdapterError(
                "INVALID_ADDRESS",
                `${field} must be a non-empty string.`
            );

        }

        return address.trim();

    }

    _validateAmount(amount) {

        const value = String(amount ?? "");

        if (
            !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) ||
            !/[1-9]/.test(value)
        ) {

            throw new AdapterError(
                "INVALID_AMOUNT",
                "Amount must be a positive decimal value."
            );

        }

        return value;

    }

    _validateHash(hash) {

        if (
            typeof hash !== "string" ||
            !hash.trim()
        ) {

            throw new AdapterError(
                "INVALID_TRANSACTION_HASH",
                "Transaction hash is required."
            );

        }

        return hash.trim();

    }

    _validateObject(value, field = "data") {

        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {

            throw new AdapterError(
                "INVALID_INPUT",
                `${field} must be an object.`
            );

        }

        return value;

    }

    // ==============================================
    // CONNECT
    // ==============================================

    async connect() {

        if (this.connected) {

            return this.status();

        }

        if (this._connecting) {

            return this._connecting;

        }

        this._connecting = this._connectInternal();

        try {

            return await this._connecting;

        } finally {

            this._connecting = null;

        }

    }

    async _connectInternal() {

        try {

            const client = this._assertClient();

            let response;

            if (
                typeof client.ping === "function"
            ) {

                response = await client.ping();

            } else if (
                typeof client.height === "function"
            ) {

                response = await client.height();

            } else if (
                typeof client.getBlockHeight === "function"
            ) {

                response = await client.getBlockHeight();

            } else {

                throw new AdapterError(
                    "NO_HEALTH_CHECK",
                    "Client must implement ping(), height(), or getBlockHeight()."
                );

            }

            if (
                response === false ||
                response === null ||
                response === undefined
            ) {

                throw new AdapterError(
                    "CONNECTION_CHECK_FAILED",
                    "Network health check failed."
                );

            }

            if (
                typeof response === "number" &&
                (
                    !Number.isFinite(response) ||
                    response < 0
                )
            ) {

                throw new AdapterError(
                    "INVALID_HEALTH_RESPONSE",
                    "Network returned an invalid height."
                );

            }

            this.connected = true;

            this.startedAt = Date.now();

            this.lastConnectedAt = this.startedAt;

            this.metrics.connections++;

            this.lastError = null;

            this.emit("connected", this.status());

            return this.status();

        } catch (error) {

            this.connected = false;

            this.metrics.failures++;

            this.lastError = {

                code: error.code || "CONNECTION_FAILED",

                message: error.message,

                timestamp: Date.now()

            };

            this.emit("connection:error", error);

            throw error;

        }

    }

    // ==============================================
    // DISCONNECT
    // ==============================================

    async disconnect() {

        if (this._disconnecting) {

            return false;

        }

        this._disconnecting = true;

        try {

            if (
                this.client &&
                typeof this.client.disconnect === "function"
            ) {

                await this.client.disconnect();

            }

            const wasConnected = this.connected;

            this.connected = false;

            this.lastDisconnectedAt = Date.now();

            this.startedAt = null;

            if (wasConnected) {

                this.metrics.disconnections++;

                this.emit(
                    "disconnected",
                    this.status()
                );

            }

            return true;

        } catch (error) {

            this.metrics.failures++;

            this.lastError = {

                code: error.code || "DISCONNECT_FAILED",

                message: error.message,

                timestamp: Date.now()

            };

            throw error;

        } finally {

            this.connected = false;

            this._disconnecting = false;

        }

    }

    // ==============================================
    // PING
    // ==============================================

    async ping() {

        try {

            const client = this._assertClient();

            if (typeof client.ping === "function") {

                const result = await client.ping();

                return result !== false &&
                    result !== null &&
                    result !== undefined;

            }

            if (typeof client.height === "function") {

                const result = await client.height();

                return (
                    Number.isFinite(Number(result)) &&
                    Number(result) >= 0
                );

            }

            if (
                typeof client.getBlockHeight === "function"
            ) {

                const result = await client.getBlockHeight();

                return (
                    Number.isFinite(Number(result)) &&
                    Number(result) >= 0
                );

            }

            return false;

        } catch (error) {

            return false;

        }

    }

    // ==============================================
    // BLOCK HEIGHT
    // ==============================================

    async height() {

        throw new AdapterError(
            "HEIGHT_NOT_IMPLEMENTED",
            `${this.name} height() is not implemented.`
        );

    }

    // ==============================================
    // BALANCE
    // ==============================================

    async balance(address) {

        this._validateAddress(address);

        throw new AdapterError(
            "BALANCE_NOT_IMPLEMENTED",
            `${this.name} balance() is not implemented.`
        );

    }

    // ==============================================
    // TRANSFER
    // ==============================================

    async transfer(data) {

        this._validateObject(data);

        this._validateAddress(data.to, "to");

        this._validateAmount(data.amount);

        throw new AdapterError(
            "TRANSFER_NOT_IMPLEMENTED",
            `${this.name} transfer() is not implemented.`
        );

    }

    // ==============================================
    // DEPOSIT
    // ==============================================

    async deposit(data) {

        this._validateObject(data);

        throw new AdapterError(
            "DEPOSIT_NOT_IMPLEMENTED",
            `${this.name} deposit() is not implemented.`
        );

    }

    // ==============================================
    // WITHDRAW
    // ==============================================

    async withdraw(data) {

        this._validateObject(data);

        throw new AdapterError(
            "WITHDRAW_NOT_IMPLEMENTED",
            `${this.name} withdraw() is not implemented.`
        );

    }

    // ==============================================
    // BROADCAST
    // ==============================================

    async broadcast(transaction) {

        this._validateObject(
            transaction,
            "transaction"
        );

        throw new AdapterError(
            "BROADCAST_NOT_IMPLEMENTED",
            `${this.name} broadcast() is not implemented.`
        );

    }

    // ==============================================
    // SEND MESSAGE
    // ==============================================

    async send(message) {

        this._validateObject(message, "message");

        throw new AdapterError(
            "SEND_NOT_IMPLEMENTED",
            `${this.name} send() is not implemented.`
        );

    }

    // ==============================================
    // RECEIVE MESSAGE
    // ==============================================

    async receive(message) {

        this._validateObject(message, "message");

        throw new AdapterError(
            "RECEIVE_NOT_IMPLEMENTED",
            `${this.name} receive() is not implemented.`
        );

    }

    // ==============================================
    // TRANSACTION
    // ==============================================

    async transaction(hash) {

        this._validateHash(hash);

        throw new AdapterError(
            "TRANSACTION_NOT_IMPLEMENTED",
            `${this.name} transaction() is not implemented.`
        );

    }

    // ==============================================
    // BLOCK
    // ==============================================

    async block(height) {

        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {

            throw new AdapterError(
                "INVALID_BLOCK_HEIGHT",
                "Block height must be a non-negative safe integer."
            );

        }

        throw new AdapterError(
            "BLOCK_NOT_IMPLEMENTED",
            `${this.name} block() is not implemented.`
        );

    }

    // ==============================================
    // RECEIPT
    // ==============================================

    async receipt(hash) {

        this._validateHash(hash);

        throw new AdapterError(
            "RECEIPT_NOT_IMPLEMENTED",
            `${this.name} receipt() is not implemented.`
        );

    }

    // ==============================================
    // TOKEN
    // ==============================================

    async token(address) {

        this._validateAddress(address);

        throw new AdapterError(
            "TOKEN_NOT_IMPLEMENTED",
            `${this.name} token() is not implemented.`
        );

    }

    // ==============================================
    // NFT
    // ==============================================

    async nft(id) {

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {

            throw new AdapterError(
                "INVALID_NFT_ID",
                "NFT ID is required."
            );

        }

        throw new AdapterError(
            "NFT_NOT_IMPLEMENTED",
            `${this.name} nft() is not implemented.`
        );

    }

    // ==============================================
    // ESTIMATE FEE
    // ==============================================

    async estimateFee(transaction) {

        this._validateObject(
            transaction,
            "transaction"
        );

        throw new AdapterError(
            "FEE_ESTIMATION_NOT_IMPLEMENTED",
            `${this.name} estimateFee() is not implemented.`
        );

    }

    // ==============================================
    // PROOF
    // ==============================================

    async proof(hash) {

        this._validateHash(hash);

        throw new AdapterError(
            "PROOF_NOT_IMPLEMENTED",
            `${this.name} proof() is not implemented.`
        );

    }

    // ==============================================
    // HEALTH
    // ==============================================

    health() {

        return {

            online: this.connected,

            adapter: this.name,

            id: this.id,

            chainId: this.chainId,

            rpc: this.rpc,

            uptime: this.connected && this.startedAt
                ? Date.now() - this.startedAt
                : 0,

            lastConnectedAt: this.lastConnectedAt,

            lastDisconnectedAt: this.lastDisconnectedAt,

            lastError: this.lastError,

            statistics: this.statistics(),

            timestamp: Date.now()

        };

    }

    // ==============================================
    // STATISTICS
    // ==============================================

    statistics() {

        return {

            ...this.metrics

        };

    }

    // ==============================================
    // STATUS
    // ==============================================

    status() {

        return {

            id: this.id,

            name: this.name,

            chainId: this.chainId,

            connected: this.connected,

            rpc: this.rpc,

            explorer: this.explorer,

            hasClient: Boolean(this.client),

            timestamp: Date.now()

        };

    }

}

// ==================================================
// EXPORTS
// ==================================================

Adapter.AdapterError = AdapterError;

module.exports = Adapter;
