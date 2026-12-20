
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE BASE ADAPTER
Version: 4.2.0
====================================================

Shared base adapter for BXS network adapters.

- CommonJS exports
- Numeric and string chain identifiers
- Client injection
- Serialized lifecycle operations
- Safe event handling
- Sanitized RPC metadata
- Precision-safe amount validation
- Connected operation helper
- No fabricated transactions, proofs or finality

Network-specific adapters must implement their own
RPC logic and cryptographic verification.
====================================================
*/

const EventEmitter = require("events");

// ==================================================
// ERRORS
// ==================================================

class AdapterError extends Error {
    constructor(code, message, details = {}, cause = null) {
        super(message);

        this.name = "AdapterError";
        this.code = code || "ADAPTER_ERROR";
        this.details = details || {};

        if (cause !== null && cause !== undefined) {
            this.cause = cause;
        }

        Error.captureStackTrace?.(this, AdapterError);
    }
}

// ==================================================
// HELPERS
// ==================================================

function isPlainObject(value) {
    if (!value || typeof value !== "object") {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function safeError(error) {
    return {
        code: error?.code || "UNKNOWN_ERROR",
        message: error?.message || String(error),
        timestamp: Date.now()
    };
}

function sanitizeUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    try {
        const parsed = new URL(value);

        parsed.username = "";
        parsed.password = "";

        for (const key of [...parsed.searchParams.keys()]) {
            if (
                /key|token|secret|password|auth|credential|api/i.test(key)
            ) {
                parsed.searchParams.set(key, "[REDACTED]");
            }
        }

        return parsed.toString();
    } catch {
        return "[CONFIGURED]";
    }
}

function validateChainIdentifier(chainId) {
    if (
        typeof chainId === "number" &&
        Number.isSafeInteger(chainId)
    ) {
        return chainId;
    }

    if (
        typeof chainId === "string" &&
        chainId.trim().length > 0 &&
        chainId.trim().length <= 128
    ) {
        return chainId.trim();
    }

    throw new AdapterError(
        "INVALID_CHAIN_ID",
        "chainId must be a safe integer or a non-empty string."
    );
}

function isFailedHealthResponse(response) {
    if (
        response === false ||
        response === null ||
        response === undefined
    ) {
        return true;
    }

    if (typeof response === "number") {
        return !Number.isFinite(response) || response < 0;
    }

    if (typeof response === "object") {
        if (
            response.ok === false ||
            response.success === false ||
            response.healthy === false ||
            response.status === "error" ||
            response.status === "failed" ||
            response.status === "offline"
        ) {
            return true;
        }
    }

    return false;
}

function isSuccessfulHealthResponse(response) {
    if (response === true) {
        return true;
    }

    if (
        typeof response === "number" &&
        Number.isFinite(response) &&
        response >= 0
    ) {
        return true;
    }

    if (typeof response === "string") {
        return response.trim().length > 0;
    }

    if (!response || typeof response !== "object") {
        return false;
    }

    if (
        response.ok === true ||
        response.success === true ||
        response.healthy === true
    ) {
        return true;
    }

    if (
        typeof response.status === "string" &&
        ["ok", "healthy", "connected", "synced"].includes(
            response.status.toLowerCase()
        )
    ) {
        return true;
    }

    const height =
        response.height ??
        response.blockHeight ??
        response.block_height;

    if (
        typeof height === "number" &&
        Number.isSafeInteger(height) &&
        height >= 0
    ) {
        return true;
    }

    return false;
}

// ==================================================
// BASE ADAPTER
// ==================================================

class Adapter extends EventEmitter {
    constructor(options = {}) {
        super();

        if (!isPlainObject(options)) {
            throw new AdapterError(
                "INVALID_OPTIONS",
                "Adapter options must be a plain object."
            );
        }

        this.id = options.id ?? "adapter";
        this.name = options.name ?? "Generic Adapter";

        this.chainId = validateChainIdentifier(
            options.chainId ?? 0
        );

        this.rpc = options.rpc ?? null;
        this.explorer = options.explorer ?? null;
        this.client = options.client ?? null;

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
        this._disconnecting = null;
        this._lifecycleGeneration = 0;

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
            this.client !== null &&
            typeof this.client !== "object" &&
            typeof this.client !== "function"
        ) {
            throw new AdapterError(
                "INVALID_CLIENT",
                "Client must be an object, function, or null."
            );
        }

        this.id = this.id.trim();
        this.name = this.name.trim();
    }

    setClient(client) {
        if (
            !client ||
            (
                typeof client !== "object" &&
                typeof client !== "function"
            )
        ) {
            throw new AdapterError(
                "INVALID_CLIENT",
                "A valid network client is required."
            );
        }

        if (
            this.connected ||
            this._connecting ||
            this._disconnecting
        ) {
            throw new AdapterError(
                "ADAPTER_BUSY",
                "Cannot replace the client during an active lifecycle operation."
            );
        }

        this.client = client;

        return this;
    }

    // ==============================================
    // EVENT HANDLING
    // ==============================================

    _emitSafe(event, ...args) {
        const listeners = this.rawListeners(event);

        for (const listener of listeners) {
            try {
                listener.apply(this, args);
            } catch (error) {
                this._recordFailure(
                    error,
                    "EVENT_LISTENER_FAILED"
                );

                if (event === "listener:error") {
                    continue;
                }

                const errorListeners =
                    this.rawListeners("listener:error");

                for (const errorListener of errorListeners) {
                    try {
                        errorListener.call(this, {
                            event,
                            error,
                            adapter: this.id
                        });
                    } catch {
                        // Listener errors must never break operations.
                    }
                }
            }
        }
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

    isConnected() {
        return this.connected === true;
    }

    _assertMethod(method) {
        if (
            typeof method !== "string" ||
            !method.trim()
        ) {
            throw new AdapterError(
                "INVALID_METHOD",
                "Client method name is required."
            );
        }

        const client = this._assertClient();

        if (typeof client[method] !== "function") {
            throw new AdapterError(
                "CLIENT_METHOD_NOT_IMPLEMENTED",
                `Client method '${method}' is not implemented.`,
                {
                    method,
                    adapter: this.id
                }
            );
        }

        return client[method].bind(client);
    }

    _recordFailure(error, code = "CLIENT_OPERATION_FAILED") {
        this.metrics.failures++;

        this.lastError = {
            code: error?.code || code,
            message: error?.message || String(error),
            timestamp: Date.now()
        };

        return this.lastError;
    }

    async _execute(method, ...args) {
        this.metrics.requests++;

        try {
            const fn = this._assertMethod(method);
            const result = await fn(...args);

            if (result === null || result === undefined) {
                throw new AdapterError(
                    "EMPTY_CLIENT_RESPONSE",
                    `Client method '${method}' returned an empty response.`,
                    { method }
                );
            }

            this.lastError = null;

            return result;
        } catch (error) {
            this._recordFailure(error);

            this._emitSafe("error:operation", {
                adapter: this.id,
                method,
                error
            });

            throw error;
        }
    }

    /*
     * Use this helper for RPC methods that must only
     * execute after a successful adapter connection.
     */
    async _executeConnected(method, ...args) {
        this._assertConnected();

        return this._execute(method, ...args);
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

    /*
     * Financial values should be passed as strings or bigint.
     * JavaScript numbers are rejected to avoid precision loss.
     */
    _validateAmount(amount, options = {}) {
        if (
            typeof amount !== "string" &&
            typeof amount !== "bigint"
        ) {
            throw new AdapterError(
                "INVALID_AMOUNT",
                "Amount must be a decimal string or bigint."
            );
        }

        const value = String(amount);

        if (
            !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) ||
            !/[1-9]/.test(value)
        ) {
            throw new AdapterError(
                "INVALID_AMOUNT",
                "Amount must be a positive decimal value."
            );
        }

        if (
            options.maxDecimals !== undefined &&
            (
                !Number.isSafeInteger(options.maxDecimals) ||
                options.maxDecimals < 0
            )
        ) {
            throw new AdapterError(
                "INVALID_DECIMAL_LIMIT",
                "maxDecimals must be a non-negative safe integer."
            );
        }

        if (options.maxDecimals !== undefined) {
            const decimals = value.includes(".")
                ? value.split(".")[1].length
                : 0;

            if (decimals > options.maxDecimals) {
                throw new AdapterError(
                    "AMOUNT_PRECISION_EXCEEDED",
                    `Amount supports at most ${options.maxDecimals} decimal places.`,
                    {
                        maxDecimals: options.maxDecimals,
                        actualDecimals: decimals
                    }
                );
            }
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
        if (!isPlainObject(value)) {
            throw new AdapterError(
                "INVALID_INPUT",
                `${field} must be a plain object.`
            );
        }

        return value;
    }

    _validateBlockHeight(height) {
        if (
            !Number.isSafeInteger(height) ||
            height < 0
        ) {
            throw new AdapterError(
                "INVALID_BLOCK_HEIGHT",
                "Block height must be a non-negative safe integer."
            );
        }

        return height;
    }

    _rpcForDisplay() {
        return sanitizeUrl(this.rpc);
    }

    _explorerForDisplay() {
        return sanitizeUrl(this.explorer);
    }

    // ==============================================
    // HEALTH CHECK
    // ==============================================

    async _performHealthCheck() {
        const client = this._assertClient();

        let response;
        let method;

        if (typeof client.ping === "function") {
            method = "ping";
            response = await client.ping();
        } else if (typeof client.height === "function") {
            method = "height";
            response = await client.height();
        } else if (typeof client.getBlockHeight === "function") {
            method = "getBlockHeight";
            response = await client.getBlockHeight();
        } else {
            throw new AdapterError(
                "NO_HEALTH_CHECK",
                "Client must implement ping(), height(), or getBlockHeight()."
            );
        }

        if (isFailedHealthResponse(response)) {
            throw new AdapterError(
                "CONNECTION_CHECK_FAILED",
                "Network health check failed.",
                { method }
            );
        }

        if (!isSuccessfulHealthResponse(response)) {
            throw new AdapterError(
                "INVALID_HEALTH_RESPONSE",
                "Client returned an unrecognized health response.",
                { method }
            );
        }

        return response;
    }

    // ==============================================
    // CONNECT
    // ==============================================

    async connect() {
        if (this._disconnecting) {
            await this._disconnecting;
        }

        if (this.connected) {
            return this.status();
        }

        if (this._connecting) {
            return this._connecting;
        }

        const generation = ++this._lifecycleGeneration;

        const operation = this._connectInternal(generation);

        this._connecting = operation;

        try {
            return await operation;
        } finally {
            if (this._connecting === operation) {
                this._connecting = null;
            }
        }
    }

    async _connectInternal(generation) {
        try {
            await this._performHealthCheck();

            if (generation !== this._lifecycleGeneration) {
                throw new AdapterError(
                    "CONNECTION_CANCELLED",
                    "Connection attempt was superseded."
                );
            }

            this.connected = true;

            this.startedAt = Date.now();
            this.lastConnectedAt = this.startedAt;

            this.metrics.connections++;
            this.lastError = null;

            const status = this.status();

            this._emitSafe("connected", status);

            return status;
        } catch (error) {
            this.connected = false;
            this.startedAt = null;

            this._recordFailure(
                error,
                "CONNECTION_FAILED"
            );

            this._emitSafe("connection:error", error);

            throw error;
        }
    }

    // ==============================================
    // DISCONNECT
    // ==============================================

    async disconnect() {
        if (this._disconnecting) {
            return this._disconnecting;
        }

        const operation = this._disconnectInternal();

        this._disconnecting = operation;

        try {
            return await operation;
        } finally {
            if (this._disconnecting === operation) {
                this._disconnecting = null;
            }
        }
    }

    async _disconnectInternal() {
        // Invalidate a health check currently in progress.
        this._lifecycleGeneration++;

        if (this._connecting) {
            try {
                await this._connecting;
            } catch {
                // The connection failure is already recorded.
            }
        }

        const wasConnected = this.connected;

        try {
            if (
                this.client &&
                typeof this.client.disconnect === "function"
            ) {
                await this.client.disconnect();
            }

            this.connected = false;
            this.startedAt = null;

            if (wasConnected) {
                this.lastDisconnectedAt = Date.now();
                this.metrics.disconnections++;

                this._emitSafe(
                    "disconnected",
                    this.status()
                );
            }

            this.lastError = null;

            return true;
        } catch (error) {
            this._recordFailure(
                error,
                "DISCONNECT_FAILED"
            );

            this._emitSafe("disconnection:error", error);

            throw error;
        }
    }

    // ==============================================
    // PING
    // ==============================================

    async ping() {
        try {
            await this._performHealthCheck();
            return true;
        } catch {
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
        this._validateObject(transaction, "transaction");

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
        this._validateBlockHeight(height);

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
        this._validateObject(transaction, "transaction");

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

            rpc: this._rpcForDisplay(),
            explorer: this._explorerForDisplay(),

            uptime: (
                this.connected &&
                this.startedAt
            )
                ? Date.now() - this.startedAt
                : 0,

            lastConnectedAt: this.lastConnectedAt,
            lastDisconnectedAt: this.lastDisconnectedAt,
            lastError: this.lastError
                ? { ...this.lastError }
                : null,

            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // ==============================================
    // STATISTICS
    // ==============================================

    statistics() {
        return { ...this.metrics };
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
            connecting: Boolean(this._connecting),
            disconnecting: Boolean(this._disconnecting),
            rpc: this._rpcForDisplay(),
            explorer: this._explorerForDisplay(),
            hasClient: Boolean(this.client),
            timestamp: Date.now()
        };
    }
}

// ==================================================
// EXPORTS
// ==================================================

Adapter.AdapterError = AdapterError;
Adapter.safeError = safeError;

module.exports = Adapter;
