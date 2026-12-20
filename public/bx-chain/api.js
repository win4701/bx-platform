
"use strict";

/*
====================================================
BXS NETWORK
BX-CHAIN API CLIENT
Version: 4.2.0
====================================================

- Centralized HTTP requests
- Safe URL and query construction
- Timeout and cancellation
- Abortable concurrency queue
- Safe client destruction
- Authentication provider
- Consistent API errors
- V3 endpoint compatibility
- V4 ChainAPI compatibility

Browser: window.ChainAPI
CommonJS: module.exports
====================================================
*/

// ==================================================
// ERROR
// ==================================================

class ChainAPIError extends Error {
    constructor(message, options = {}) {
        super(message);

        this.name = "ChainAPIError";
        this.status = options.status ?? 0;
        this.code = options.code ?? "API_ERROR";
        this.details = options.details ?? null;
        this.url = options.url ?? null;
        this.method = options.method ?? null;

        if (options.cause) {
            this.cause = options.cause;
        }

        Error.captureStackTrace?.(this, ChainAPIError);
    }
}

// ==================================================
// API CLIENT
// ==================================================

class ChainAPIClient {
    constructor(options = {}) {
        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("API options must be an object.");
        }

        this.version = "4.2.0";

        this.baseURL = this.normalizeBaseURL(
            options.baseURL ?? "/api/chain"
        );

        this.timeout = this.toPositiveNumber(
            options.timeout,
            15000
        );

        this.maxConcurrent = Math.floor(
            this.toPositiveNumber(options.maxConcurrent, 10)
        );

        this.credentials = options.credentials ?? "same-origin";

        this.defaultHeaders = {
            Accept: "application/json",
            ...(options.headers ?? {})
        };

        this.tokenProvider =
            typeof options.tokenProvider === "function"
                ? options.tokenProvider
                : null;

        this.fetchImpl =
            typeof options.fetch === "function"
                ? options.fetch
                : null;

        this.activeRequests = 0;
        this.requestQueue = [];

        this.destroyed = false;

        this._requestControllers = new Set();
        this._requestSequence = 0;
    }

    // ==============================================
    // CONFIGURATION
    // ==============================================

    toPositiveNumber(value, fallback) {
        return (
            typeof value === "number" &&
            Number.isFinite(value) &&
            value > 0
        )
            ? value
            : fallback;
    }

    normalizeBaseURL(value) {
        if (typeof value !== "string" || !value.trim()) {
            throw new TypeError(
                "API baseURL must be a non-empty string."
            );
        }

        return value.trim().replace(/\/+$/, "");
    }

    setBaseURL(value) {
        this._assertAlive();
        this.baseURL = this.normalizeBaseURL(value);
        return this;
    }

    setTimeout(milliseconds) {
        this._assertAlive();

        if (
            !Number.isFinite(milliseconds) ||
            milliseconds <= 0
        ) {
            throw new TypeError(
                "Timeout must be a positive number."
            );
        }

        this.timeout = milliseconds;
        return this;
    }

    setMaxConcurrent(value) {
        this._assertAlive();

        if (
            !Number.isSafeInteger(value) ||
            value < 1
        ) {
            throw new TypeError(
                "maxConcurrent must be a positive integer."
            );
        }

        this.maxConcurrent = value;
        this._drainQueue();

        return this;
    }

    setTokenProvider(provider) {
        this._assertAlive();

        if (
            provider !== null &&
            typeof provider !== "function"
        ) {
            throw new TypeError(
                "tokenProvider must be a function or null."
            );
        }

        this.tokenProvider = provider;
        return this;
    }

    setHeader(name, value) {
        this._assertAlive();

        if (
            typeof name !== "string" ||
            !name.trim()
        ) {
            throw new TypeError("Header name is required.");
        }

        const key = name.trim();

        if (value === null || value === undefined) {
            delete this.defaultHeaders[key];
        } else {
            this.defaultHeaders[key] = String(value);
        }

        return this;
    }

    setFetch(fetchFunction) {
        this._assertAlive();

        if (typeof fetchFunction !== "function") {
            throw new TypeError("fetch must be a function.");
        }

        this.fetchImpl = fetchFunction;
        return this;
    }

    _assertAlive() {
        if (this.destroyed) {
            throw new ChainAPIError(
                "API client has been destroyed.",
                { code: "CLIENT_DESTROYED" }
            );
        }
    }

    _getFetch() {
        const implementation =
            this.fetchImpl ??
            (typeof globalThis !== "undefined"
                ? globalThis.fetch
                : null);

        if (typeof implementation !== "function") {
            throw new ChainAPIError(
                "Fetch implementation is unavailable.",
                { code: "FETCH_UNAVAILABLE" }
            );
        }

        return implementation;
    }

    // ==============================================
    // URL BUILDING
    // ==============================================

    buildURL(path = "", query = {}) {
        if (typeof path !== "string") {
            throw new TypeError("API path must be a string.");
        }

        if (
            query === null ||
            typeof query !== "object" ||
            Array.isArray(query)
        ) {
            throw new TypeError("Query must be an object.");
        }

        const segments = path.split("/").filter(Boolean);

        const normalizedPath = segments
            .map(segment => {
                let decoded;

                try {
                    decoded = decodeURIComponent(segment);
                } catch {
                    throw new ChainAPIError(
                        "Invalid URL path encoding.",
                        { code: "INVALID_URL_PATH" }
                    );
                }

                if (
                    decoded === "." ||
                    decoded === ".." ||
                    decoded.includes("/") ||
                    decoded.includes("\\")
                ) {
                    throw new ChainAPIError(
                        "Invalid URL path segment.",
                        { code: "INVALID_URL_PATH" }
                    );
                }

                return encodeURIComponent(decoded);
            })
            .join("/");

        const base = this.baseURL;

        const url = new URL(
            normalizedPath
                ? `${base}/${normalizedPath}`
                : base,
            typeof window !== "undefined"
                ? window.location.origin
                : "http://localhost"
        );

        for (const [key, value] of Object.entries(query)) {
            if (value === undefined || value === null) {
                continue;
            }

            if (Array.isArray(value)) {
                for (const item of value) {
                    if (item !== undefined && item !== null) {
                        url.searchParams.append(key, String(item));
                    }
                }
            } else if (typeof value === "object") {
                url.searchParams.set(
                    key,
                    JSON.stringify(value)
                );
            } else {
                url.searchParams.set(key, String(value));
            }
        }

        return url;
    }

    // ==============================================
    // CONCURRENCY QUEUE
    // ==============================================

    _createQueueEntry(signal) {
        return new Promise((resolve, reject) => {
            const entry = {
                id: ++this._requestSequence,
                resolve,
                reject,
                signal,
                abortHandler: null,
                settled: false
            };

            const removeEntry = () => {
                const index = this.requestQueue.indexOf(entry);

                if (index !== -1) {
                    this.requestQueue.splice(index, 1);
                }
            };

            const rejectEntry = error => {
                if (entry.settled) return;

                entry.settled = true;
                removeEntry();

                if (signal && entry.abortHandler) {
                    signal.removeEventListener(
                        "abort",
                        entry.abortHandler
                    );
                }

                reject(error);
            };

            if (signal) {
                if (signal.aborted) {
                    rejectEntry(
                        new ChainAPIError(
                            "Request was cancelled.",
                            { code: "REQUEST_ABORTED" }
                        )
                    );

                    return;
                }

                entry.abortHandler = () => {
                    rejectEntry(
                        new ChainAPIError(
                            "Request was cancelled while queued.",
                            { code: "REQUEST_ABORTED" }
                        )
                    );

                    this._drainQueue();
                };

                signal.addEventListener(
                    "abort",
                    entry.abortHandler,
                    { once: true }
                );
            }

            entry.grant = () => {
                if (entry.settled) return false;

                if (signal?.aborted || this.destroyed) {
                    rejectEntry(
                        new ChainAPIError(
                            "Request cannot be started.",
                            {
                                code: this.destroyed
                                    ? "CLIENT_DESTROYED"
                                    : "REQUEST_ABORTED"
                            }
                        )
                    );

                    return false;
                }

                entry.settled = true;

                if (signal && entry.abortHandler) {
                    signal.removeEventListener(
                        "abort",
                        entry.abortHandler
                    );
                }

                this.activeRequests++;
                resolve();

                return true;
            };

            this.requestQueue.push(entry);
            this._drainQueue();
        });
    }

    async acquireSlot(signal) {
        this._assertAlive();

        if (signal?.aborted) {
            throw new ChainAPIError(
                "Request was cancelled.",
                { code: "REQUEST_ABORTED" }
            );
        }

        if (this.activeRequests < this.maxConcurrent) {
            this.activeRequests++;
            return;
        }

        await this._createQueueEntry(signal);
    }

    _drainQueue() {
        while (
            !this.destroyed &&
            this.activeRequests < this.maxConcurrent &&
            this.requestQueue.length > 0
        ) {
            const entry = this.requestQueue.shift();

            if (!entry || entry.settled) {
                continue;
            }

            entry.grant();
        }
    }

    releaseSlot() {
        this.activeRequests = Math.max(
            0,
            this.activeRequests - 1
        );

        this._drainQueue();
    }

    // ==============================================
    // BODY HANDLING
    // ==============================================

    _isBodyCompatible(body) {
        if (typeof body === "string") {
            return true;
        }

        if (typeof FormData !== "undefined" && body instanceof FormData) {
            return true;
        }

        if (typeof Blob !== "undefined" && body instanceof Blob) {
            return true;
        }

        if (
            typeof URLSearchParams !== "undefined" &&
            body instanceof URLSearchParams
        ) {
            return true;
        }

        if (
            typeof ArrayBuffer !== "undefined" &&
            (
                body instanceof ArrayBuffer ||
                ArrayBuffer.isView(body)
            )
        ) {
            return true;
        }

        return false;
    }

    // ==============================================
    // REQUEST
    // ==============================================

    async request(method, path = "", options = {}) {
        this._assertAlive();

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError("Request options must be an object.");
        }

        const httpMethod = String(method).toUpperCase();

        const allowedMethods = [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "HEAD"
        ];

        if (!allowedMethods.includes(httpMethod)) {
            throw new ChainAPIError(
                "Unsupported HTTP method.",
                {
                    code: "INVALID_METHOD",
                    method: httpMethod
                }
            );
        }

        const url = this.buildURL(path, options.query);

        const timeout = options.timeout ?? this.timeout;

        if (
            !Number.isFinite(timeout) ||
            timeout <= 0
        ) {
            throw new ChainAPIError(
                "Invalid request timeout.",
                { code: "INVALID_TIMEOUT" }
            );
        }

        const controller = new AbortController();
        const externalSignal = options.signal;

        let timedOut = false;
        let slotAcquired = false;
        let externalAbortHandler = null;
        let timeoutId = null;

        const requestId = ++this._requestSequence;

        this._requestControllers.add(controller);

        const abortRequest = () => {
            controller.abort();
        };

        if (externalSignal) {
            if (externalSignal.aborted) {
                this._requestControllers.delete(controller);

                throw new ChainAPIError(
                    "Request was cancelled.",
                    {
                        code: "REQUEST_ABORTED",
                        url: url.href,
                        method: httpMethod
                    }
                );
            }

            externalAbortHandler = abortRequest;

            externalSignal.addEventListener(
                "abort",
                externalAbortHandler,
                { once: true }
            );
        }

        timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, timeout);

        try {
            await this.acquireSlot(controller.signal);
            slotAcquired = true;

            if (controller.signal.aborted) {
                throw new ChainAPIError(
                    "Request was cancelled.",
                    { code: "REQUEST_ABORTED" }
                );
            }

            this._assertAlive();

            const headers = {
                ...this.defaultHeaders,
                ...(options.headers ?? {})
            };

            let token = null;

            if (this.tokenProvider) {
                token = await this.tokenProvider();

                if (controller.signal.aborted) {
                    throw new ChainAPIError(
                        "Request was cancelled.",
                        { code: "REQUEST_ABORTED" }
                    );
                }
            }

            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            const hasBody =
                options.body !== undefined &&
                options.body !== null &&
                !["GET", "HEAD"].includes(httpMethod);

            let body;

            if (hasBody) {
                if (this._isBodyCompatible(options.body)) {
                    body = options.body;
                } else {
                    try {
                        body = JSON.stringify(options.body);
                    } catch (error) {
                        throw new ChainAPIError(
                            "Request body could not be serialized.",
                            {
                                code: "BODY_SERIALIZATION_FAILED",
                                cause: error
                            }
                        );
                    }

                    if (body === undefined) {
                        throw new ChainAPIError(
                            "Request body is not serializable.",
                            { code: "INVALID_BODY" }
                        );
                    }

                    if (
                        !Object.keys(headers).some(
                            key => key.toLowerCase() === "content-type"
                        )
                    ) {
                        headers["Content-Type"] = "application/json";
                    }
                }
            }

            const fetchFunction = this._getFetch();

            const response = await fetchFunction(url.href, {
                method: httpMethod,
                headers,
                body,
                signal: controller.signal,
                credentials: options.credentials ?? this.credentials,
                cache: options.cache ?? "no-store",
                redirect: options.redirect ?? "error"
            });

            if (!response || typeof response.ok !== "boolean") {
                throw new ChainAPIError(
                    "Invalid HTTP response.",
                    {
                        code: "INVALID_HTTP_RESPONSE",
                        url: url.href,
                        method: httpMethod
                    }
                );
            }

            if (
                response.status === 204 ||
                httpMethod === "HEAD"
            ) {
                if (!response.ok) {
                    throw new ChainAPIError(
                        `HTTP request failed (${response.status}).`,
                        {
                            status: response.status,
                            code: "HTTP_ERROR",
                            url: url.href,
                            method: httpMethod
                        }
                    );
                }

                return null;
            }

            const contentType =
                response.headers?.get?.("content-type") ?? "";

            let payload;

            if (contentType.toLowerCase().includes("json")) {
                try {
                    payload = await response.json();
                } catch (error) {
                    throw new ChainAPIError(
                        "Server returned invalid JSON.",
                        {
                            status: response.status,
                            code: "INVALID_JSON",
                            url: url.href,
                            method: httpMethod,
                            cause: error
                        }
                    );
                }
            } else {
                payload = await response.text();
            }

            if (!response.ok) {
                const serverMessage =
                    payload &&
                    typeof payload === "object" &&
                    typeof payload.message === "string"
                        ? payload.message
                        : `HTTP request failed (${response.status}).`;

                throw new ChainAPIError(serverMessage, {
                    status: response.status,
                    code:
                        payload?.code ??
                        "HTTP_ERROR",
                    details: payload,
                    url: url.href,
                    method: httpMethod
                });
            }

            if (options.validateResponse !== undefined) {
                if (typeof options.validateResponse !== "function") {
                    throw new ChainAPIError(
                        "validateResponse must be a function.",
                        { code: "INVALID_VALIDATOR" }
                    );
                }

                const valid = await options.validateResponse(payload);

                if (!valid) {
                    throw new ChainAPIError(
                        "Server response did not pass validation.",
                        {
                            status: response.status,
                            code: "INVALID_RESPONSE",
                            url: url.href,
                            method: httpMethod
                        }
                    );
                }
            }

            return payload;
        } catch (error) {
            if (error instanceof ChainAPIError) {
                throw error;
            }

            if (timedOut) {
                throw new ChainAPIError(
                    "API request timed out.",
                    {
                        code: "REQUEST_TIMEOUT",
                        url: url.href,
                        method: httpMethod,
                        cause: error
                    }
                );
            }

            if (
                externalSignal?.aborted ||
                controller.signal.aborted ||
                error?.name === "AbortError"
            ) {
                throw new ChainAPIError(
                    "API request was cancelled.",
                    {
                        code: "REQUEST_ABORTED",
                        url: url.href,
                        method: httpMethod,
                        cause: error
                    }
                );
            }

            if (this.destroyed) {
                throw new ChainAPIError(
                    "API client has been destroyed.",
                    {
                        code: "CLIENT_DESTROYED",
                        url: url.href,
                        method: httpMethod,
                        cause: error
                    }
                );
            }

            throw new ChainAPIError(
                error?.message || "Network request failed.",
                {
                    code: "NETWORK_ERROR",
                    url: url.href,
                    method: httpMethod,
                    cause: error
                }
            );
        } finally {
            clearTimeout(timeoutId);

            if (externalSignal && externalAbortHandler) {
                externalSignal.removeEventListener(
                    "abort",
                    externalAbortHandler
                );
            }

            this._requestControllers.delete(controller);

            if (slotAcquired) {
                this.releaseSlot();
            }
        }
    }

    // ==============================================
    // HTTP SHORTCUTS
    // ==============================================

    get(path, options = {}) {
        return this.request("GET", path, options);
    }

    post(path, body, options = {}) {
        return this.request("POST", path, {
            ...options,
            body
        });
    }

    put(path, body, options = {}) {
        return this.request("PUT", path, {
            ...options,
            body
        });
    }

    patch(path, body, options = {}) {
        return this.request("PATCH", path, {
            ...options,
            body
        });
    }

    delete(path, options = {}) {
        return this.request("DELETE", path, options);
    }

    // ==============================================
    // CHAIN
    // ==============================================

    blockchain(options = {}) {
        return this.get("blockchain", options);
    }

    chainInfo(options = {}) {
        return this.get("", options);
    }

    // ==============================================
    // BLOCKS - V3 API
    // ==============================================

    blocks(query = {}, options = {}) {
        return this.get("blocks", {
            ...options,
            query
        });
    }

    block(height, options = {}) {
        this.requireIdentifier(height, "block height");

        return this.get(
            `blocks/${this.encodeIdentifier(height)}`,
            options
        );
    }

    blockByHash(hash, options = {}) {
        this.requireIdentifier(hash, "block hash");

        return this.get(
            `blocks/hash/${this.encodeIdentifier(hash)}`,
            options
        );
    }

    latestBlock(options = {}) {
        return this.get("blocks/latest", options);
    }

    // ==============================================
    // BLOCKS - V4 COMPATIBILITY
    // ==============================================

    getBlocks(options = {}) {
        const query = options.query ?? options;

        return this.blocks(query, {
            signal: options.signal,
            timeout: options.timeout
        });
    }

    getBlock(identifier, options = {}) {
        return this.block(identifier, options);
    }

    getBlockByHash(hash, options = {}) {
        return this.blockByHash(hash, options);
    }

    getLatestBlock(options = {}) {
        return this.latestBlock(options);
    }

    // ==============================================
    // TRANSACTIONS
    // ==============================================

    transactions(query = {}, options = {}) {
        return this.get("transactions", {
            ...options,
            query
        });
    }

    transaction(hash, options = {}) {
        this.requireIdentifier(hash, "transaction hash");

        return this.get(
            `transactions/${this.encodeIdentifier(hash)}`,
            options
        );
    }

    submitTransaction(data, options = {}) {
        return this.post("transactions", data, options);
    }

    getTransactions(options = {}) {
        return this.transactions(
            options.query ?? options,
            options
        );
    }

    getTransaction(hash, options = {}) {
        return this.transaction(hash, options);
    }

    // ==============================================
    // MEMPOOL
    // ==============================================

    mempool(query = {}, options = {}) {
        return this.get("mempool", {
            ...options,
            query
        });
    }

    mempoolStats(options = {}) {
        return this.get("mempool/statistics", options);
    }

    getMempool(options = {}) {
        return this.mempool(
            options.query ?? options,
            options
        );
    }

    // ==============================================
    // VALIDATORS - V3 API
    // ==============================================

    validators(query = {}, options = {}) {
        return this.get("validators", {
            ...options,
            query
        });
    }

    validator(id, options = {}) {
        this.requireIdentifier(id, "validator ID");

        return this.get(
            `validators/${this.encodeIdentifier(id)}`,
            options
        );
    }

    // ==============================================
    // VALIDATORS - V4 COMPATIBILITY
    // ==============================================

    getValidators(options = {}) {
        return this.validators(
            options.query ?? options,
            options
        );
    }

    getValidator(id, options = {}) {
        return this.validator(id, options);
    }

    // ==============================================
    // CONSENSUS
    // ==============================================

    consensus(options = {}) {
        return this.get("consensus", options);
    }

    consensusStats(options = {}) {
        return this.get("consensus/statistics", options);
    }

    getConsensus(options = {}) {
        return this.consensus(options);
    }

    // ==============================================
    // GENESIS
    // ==============================================

    genesis(options = {}) {
        return this.get("genesis", options);
    }

    getGenesis(options = {}) {
        return this.genesis(options);
    }

    // ==============================================
    // NETWORK
    // ==============================================

    network(options = {}) {
        return this.get("network", options);
    }

    getNetwork(options = {}) {
        return this.network(options);
    }

    // ==============================================
    // SYNCHRONIZATION
    // ==============================================

    synchronization(options = {}) {
        return this.get("synchronization", options);
    }

    startSynchronization(data = {}, options = {}) {
        return this.post(
            "synchronization/start",
            data,
            options
        );
    }

    stopSynchronization(options = {}) {
        return this.post(
            "synchronization/stop",
            {},
            options
        );
    }

    getSynchronization(options = {}) {
        return this.synchronization(options);
    }

    // ==============================================
    // FORKS
    // ==============================================

    forks(query = {}, options = {}) {
        return this.get("forks", {
            ...options,
            query
        });
    }

    fork(id, options = {}) {
        this.requireIdentifier(id, "fork ID");

        return this.get(
            `forks/${this.encodeIdentifier(id)}`,
            options
        );
    }

    // ==============================================
    // CHECKPOINTS
    // ==============================================

    checkpoints(query = {}, options = {}) {
        return this.get("checkpoints", {
            ...options,
            query
        });
    }

    checkpoint(id, options = {}) {
        this.requireIdentifier(id, "checkpoint ID");

        return this.get(
            `checkpoints/${this.encodeIdentifier(id)}`,
            options
        );
    }

    // ==============================================
    // STATISTICS / ANALYTICS
    // ==============================================

    statistics(options = {}) {
        return this.get("statistics", options);
    }

    analytics(query = {}, options = {}) {
        return this.get("analytics", {
            ...options,
            query
        });
    }

    getStatistics(options = {}) {
        return this.statistics(options);
    }

    getAnalytics(options = {}) {
        return this.analytics(
            options.query ?? options,
            options
        );
    }

    // ==============================================
    // HEALTH / NOTIFICATIONS
    // ==============================================

    health(options = {}) {
        return this.get("health", options);
    }

    notifications(query = {}, options = {}) {
        return this.get("notifications", {
            ...options,
            query
        });
    }

    getHealth(options = {}) {
        return this.health(options);
    }

    getNotifications(options = {}) {
        return this.notifications(
            options.query ?? options,
            options
        );
    }

    // ==============================================
    // IDENTIFIER HELPERS
    // ==============================================

    requireIdentifier(value, label) {
        if (
            value === undefined ||
            value === null ||
            String(value).trim() === ""
        ) {
            throw new ChainAPIError(
                `${label} is required.`,
                { code: "INVALID_ARGUMENT" }
            );
        }
    }

    encodeIdentifier(value) {
        return encodeURIComponent(String(value));
    }

    // ==============================================
    // CLIENT STATUS
    // ==============================================

    healthStatus() {
        return {
            module: "chain-api",
            version: this.version,
            baseURL: this.baseURL,
            activeRequests: this.activeRequests,
            queuedRequests: this.requestQueue.length,
            maxConcurrent: this.maxConcurrent,
            status: this.destroyed
                ? "destroyed"
                : "ready"
        };
    }

    // ==============================================
    // DESTROY
    // ==============================================

    destroy() {
        if (this.destroyed) {
            return;
        }

        this.destroyed = true;

        // Reject requests still waiting for a slot.
        for (const entry of this.requestQueue.splice(0)) {
            if (entry.settled) continue;

            entry.settled = true;

            if (entry.signal && entry.abortHandler) {
                entry.signal.removeEventListener(
                    "abort",
                    entry.abortHandler
                );
            }

            entry.reject(
                new ChainAPIError(
                    "API client has been destroyed.",
                    { code: "CLIENT_DESTROYED" }
                )
            );
        }

        // Abort active requests.
        for (const controller of this._requestControllers) {
            try {
                controller.abort();
            } catch {
                // Continue destroying remaining requests.
            }
        }
    }
}

// ==================================================
// DEFAULT INSTANCE
// ==================================================

const ChainAPI = new ChainAPIClient({
    baseURL: "/api/chain",
    timeout: 15000,
    maxConcurrent: 10
});

// ==================================================
// GLOBAL EXPORTS
// ==================================================

if (typeof window !== "undefined") {
    window.ChainAPI = ChainAPI;
    window.ChainAPIClient = ChainAPIClient;
    window.ChainAPIError = ChainAPIError;
}

// ==================================================
// COMMONJS EXPORTS
// ==================================================

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        ChainAPI,
        ChainAPIClient,
        ChainAPIError
    };
}
