
"use strict";

/*
====================================================
BXS NETWORK
BX-CHAIN API CLIENT
Version: 3.0.0
====================================================

Responsibilities:
- Centralized HTTP requests
- JSON serialization and parsing
- Request timeout and cancellation
- Consistent error handling
- Query-string construction
- Optional authentication
- Request concurrency control
- Chain-specific API methods

Compatibility:
- Browser: window.ChainAPI
- CommonJS: module.exports

Security:
- Never store private keys or secrets here.
- Authentication is opt-in.
- Use HTTPS in production.
*/

class ChainAPIError extends Error {
    constructor(message, options = {}) {
        super(message);

        this.name = "ChainAPIError";
        this.status = options.status ?? 0;
        this.code = options.code ?? "API_ERROR";
        this.details = options.details ?? null;
        this.url = options.url ?? null;
        this.method = options.method ?? null;
    }
}

class ChainAPIClient {
    constructor(options = {}) {
        this.version = "3.0.0";

        this.baseURL = this.normalizeBaseURL(
            options.baseURL ?? "/api/chain"
        );

        this.timeout = this.toPositiveNumber(
            options.timeout,
            15000
        );

        this.maxConcurrent = this.toPositiveNumber(
            options.maxConcurrent,
            10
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

        this.activeRequests = 0;
        this.requestQueue = [];
        this.destroyed = false;
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    toPositiveNumber(value, fallback) {
        return Number.isFinite(value) && value > 0
            ? value
            : fallback;
    }

    normalizeBaseURL(value) {
        if (typeof value !== "string" || !value.trim()) {
            throw new TypeError("API baseURL must be a non-empty string.");
        }

        return value.trim().replace(/\/+$/, "");
    }

    setBaseURL(value) {
        this.baseURL = this.normalizeBaseURL(value);
        return this;
    }

    setTimeout(milliseconds) {
        this.timeout = this.toPositiveNumber(milliseconds, 15000);
        return this;
    }

    setTokenProvider(provider) {
        if (provider !== null && typeof provider !== "function") {
            throw new TypeError("tokenProvider must be a function or null.");
        }

        this.tokenProvider = provider;
        return this;
    }

    setHeader(name, value) {
        if (typeof name !== "string" || !name.trim()) {
            throw new TypeError("Header name is required.");
        }

        if (value === null || value === undefined) {
            delete this.defaultHeaders[name];
        } else {
            this.defaultHeaders[name] = String(value);
        }

        return this;
    }

    /*
    ==========================================
    URL BUILDING
    ==========================================
    */

    buildURL(path = "", query = {}) {
        if (typeof path !== "string") {
            throw new TypeError("API path must be a string.");
        }

        const normalizedPath = path
            .split("/")
            .filter(Boolean)
            .map(segment => encodeURIComponent(
                decodeURIComponent(segment)
            ))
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

        for (const [key, value] of Object.entries(query ?? {})) {
            if (value === undefined || value === null) {
                continue;
            }

            if (Array.isArray(value)) {
                for (const item of value) {
                    url.searchParams.append(key, String(item));
                }
            } else if (typeof value === "object") {
                url.searchParams.set(key, JSON.stringify(value));
            } else {
                url.searchParams.set(key, String(value));
            }
        }

        return url;
    }

    /*
    ==========================================
    CONCURRENCY QUEUE
    ==========================================
    */

    async acquireSlot() {
        if (this.destroyed) {
            throw new ChainAPIError("API client has been destroyed.", {
                code: "CLIENT_DESTROYED"
            });
        }

        if (this.activeRequests < this.maxConcurrent) {
            this.activeRequests++;
            return;
        }

        await new Promise((resolve, reject) => {
            this.requestQueue.push({ resolve, reject });
        });

        if (this.destroyed) {
            throw new ChainAPIError("API client has been destroyed.", {
                code: "CLIENT_DESTROYED"
            });
        }
    }

    releaseSlot() {
        if (this.requestQueue.length > 0 && !this.destroyed) {
            const next = this.requestQueue.shift();
            next.resolve();
            return;
        }

        this.activeRequests = Math.max(0, this.activeRequests - 1);
    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(method, path = "", options = {}) {
        if (this.destroyed) {
            throw new ChainAPIError("API client has been destroyed.", {
                code: "CLIENT_DESTROYED"
            });
        }

        const httpMethod = String(method).toUpperCase();
        const allowedMethods = [
            "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"
        ];

        if (!allowedMethods.includes(httpMethod)) {
            throw new ChainAPIError("Unsupported HTTP method.", {
                code: "INVALID_METHOD",
                method: httpMethod
            });
        }

        const url = this.buildURL(path, options.query);
        const controller = new AbortController();
        const externalSignal = options.signal;

        let timedOut = false;
        let externalAbortHandler;

        const timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, options.timeout ?? this.timeout);

        if (externalSignal) {
            if (externalSignal.aborted) {
                clearTimeout(timeoutId);
                throw new ChainAPIError("Request was cancelled.", {
                    code: "REQUEST_ABORTED",
                    url: url.href,
                    method: httpMethod
                });
            }

            externalAbortHandler = () => controller.abort();

            externalSignal.addEventListener(
                "abort",
                externalAbortHandler,
                { once: true }
            );
        }

        let slotAcquired = false;

        try {
            await this.acquireSlot();
            slotAcquired = true;

            const headers = {
                ...this.defaultHeaders,
                ...(options.headers ?? {})
            };

            let token = null;

            if (this.tokenProvider) {
                token = await this.tokenProvider();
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
                if (
                    typeof options.body === "string" ||
                    options.body instanceof FormData ||
                    options.body instanceof Blob ||
                    options.body instanceof URLSearchParams ||
                    options.body instanceof ArrayBuffer
                ) {
                    body = options.body;
                } else {
                    body = JSON.stringify(options.body);

                    if (!headers["Content-Type"]) {
                        headers["Content-Type"] = "application/json";
                    }
                }
            }

            const response = await fetch(url.href, {
                method: httpMethod,
                headers,
                body,
                signal: controller.signal,
                credentials: options.credentials ?? this.credentials,
                cache: options.cache ?? "no-store",
                redirect: "error"
            });

            if (response.status === 204 || httpMethod === "HEAD") {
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
                response.headers.get("content-type") ?? "";

            let payload;

            if (contentType.includes("application/json")) {
                try {
                    payload = await response.json();
                } catch {
                    throw new ChainAPIError(
                        "Server returned invalid JSON.",
                        {
                            status: response.status,
                            code: "INVALID_JSON",
                            url: url.href,
                            method: httpMethod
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

            if (options.validateResponse) {
                const valid = options.validateResponse(payload);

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
                throw new ChainAPIError("API request timed out.", {
                    code: "REQUEST_TIMEOUT",
                    url: url.href,
                    method: httpMethod
                });
            }

            if (externalSignal?.aborted || error?.name === "AbortError") {
                throw new ChainAPIError("API request was cancelled.", {
                    code: "REQUEST_ABORTED",
                    url: url.href,
                    method: httpMethod
                });
            }

            throw new ChainAPIError(
                error?.message || "Network request failed.",
                {
                    code: "NETWORK_ERROR",
                    url: url.href,
                    method: httpMethod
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

            if (slotAcquired) {
                this.releaseSlot();
            }
        }
    }

    /*
    ==========================================
    HTTP SHORTCUTS
    ==========================================
    */

    get(path, options = {}) {
        return this.request("GET", path, options);
    }

    post(path, body, options = {}) {
        return this.request("POST", path, { ...options, body });
    }

    put(path, body, options = {}) {
        return this.request("PUT", path, { ...options, body });
    }

    patch(path, body, options = {}) {
        return this.request("PATCH", path, { ...options, body });
    }

    delete(path, options = {}) {
        return this.request("DELETE", path, options);
    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    blockchain(options = {}) {
        return this.get("blockchain", options);
    }

    chainInfo(options = {}) {
        return this.get("", options);
    }

    /*
    ==========================================
    BLOCKS
    ==========================================
    */

    blocks(query = {}, options = {}) {
        return this.get("blocks", { ...options, query });
    }

    block(height, options = {}) {
        this.requireIdentifier(height, "block height");
        return this.get(`blocks/${this.encodeIdentifier(height)}`, options);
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

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    transactions(query = {}, options = {}) {
        return this.get("transactions", { ...options, query });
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

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    mempool(query = {}, options = {}) {
        return this.get("mempool", { ...options, query });
    }

    mempoolStats(options = {}) {
        return this.get("mempool/statistics", options);
    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    validators(query = {}, options = {}) {
        return this.get("validators", { ...options, query });
    }

    validator(id, options = {}) {
        this.requireIdentifier(id, "validator ID");
        return this.get(
            `validators/${this.encodeIdentifier(id)}`,
            options
        );
    }

    /*
    ==========================================
    CONSENSUS
    ==========================================
    */

    consensus(options = {}) {
        return this.get("consensus", options);
    }

    consensusStats(options = {}) {
        return this.get("consensus/statistics", options);
    }

    /*
    ==========================================
    GENESIS
    ==========================================
    */

    genesis(options = {}) {
        return this.get("genesis", options);
    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network(options = {}) {
        return this.get("network", options);
    }

    /*
    ==========================================
    SYNCHRONIZATION
    ==========================================
    */

    synchronization(options = {}) {
        return this.get("synchronization", options);
    }

    startSynchronization(data = {}, options = {}) {
        return this.post("synchronization/start", data, options);
    }

    stopSynchronization(options = {}) {
        return this.post("synchronization/stop", {}, options);
    }

    /*
    ==========================================
    FORKS
    ==========================================
    */

    forks(query = {}, options = {}) {
        return this.get("forks", { ...options, query });
    }

    fork(id, options = {}) {
        this.requireIdentifier(id, "fork ID");
        return this.get(`forks/${this.encodeIdentifier(id)}`, options);
    }

    /*
    ==========================================
    CHECKPOINTS
    ==========================================
    */

    checkpoints(query = {}, options = {}) {
        return this.get("checkpoints", { ...options, query });
    }

    checkpoint(id, options = {}) {
        this.requireIdentifier(id, "checkpoint ID");
        return this.get(
            `checkpoints/${this.encodeIdentifier(id)}`,
            options
        );
    }

    /*
    ==========================================
    STATISTICS / ANALYTICS
    ==========================================
    */

    statistics(options = {}) {
        return this.get("statistics", options);
    }

    analytics(query = {}, options = {}) {
        return this.get("analytics", { ...options, query });
    }

    /*
    ==========================================
    HEALTH / NOTIFICATIONS
    ==========================================
    */

    health(options = {}) {
        return this.get("health", options);
    }

    notifications(query = {}, options = {}) {
        return this.get("notifications", { ...options, query });
    }

    /*
    ==========================================
    UTILITIES
    ==========================================
    */

    requireIdentifier(value, label) {
        if (
            value === undefined ||
            value === null ||
            String(value).trim() === ""
        ) {
            throw new ChainAPIError(`${label} is required.`, {
                code: "INVALID_ARGUMENT"
            });
        }
    }

    encodeIdentifier(value) {
        return encodeURIComponent(String(value));
    }

    /*
    ==========================================
    CLIENT STATUS
    ==========================================
    */

    healthStatus() {
        return {
            module: "chain-api",
            version: this.version,
            baseURL: this.baseURL,
            activeRequests: this.activeRequests,
            queuedRequests: this.requestQueue.length,
            maxConcurrent: this.maxConcurrent,
            status: this.destroyed ? "destroyed" : "ready"
        };
    }

    destroy() {
        this.destroyed = true;

        for (const queued of this.requestQueue.splice(0)) {
            queued.reject(
                new ChainAPIError("API client has been destroyed.", {
                    code: "CLIENT_DESTROYED"
                })
            );
        }
    }
}

/*
====================================================
DEFAULT INSTANCE
====================================================
*/

const ChainAPI = new ChainAPIClient({
    baseURL: "/api/chain",
    timeout: 15000,
    maxConcurrent: 10
});

if (typeof window !== "undefined") {
    window.ChainAPI = ChainAPI;
    window.ChainAPIClient = ChainAPIClient;
    window.ChainAPIError = ChainAPIError;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        ChainAPI,
        ChainAPIClient,
        ChainAPIError
    };
}
