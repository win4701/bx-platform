
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE API
Version: 4.2.0
====================================================

Features:
- Backward-compatible API methods
- Browser and Node.js support
- Injectable fetch implementation
- HTTP error handling
- JSON response handling
- Request timeout
- AbortSignal support
- URL-safe proposal IDs
- Custom headers
- Request diagnostics
- Lifecycle management

====================================================
*/

(function initializeGovernanceAPI(root) {

    const VERSION = "4.2.0";

    const DEFAULT_ENDPOINT = "/api/governance";

    class GovernanceAPIError extends Error {

        constructor(message, details = {}) {
            super(message);

            this.name = "GovernanceAPIError";

            this.status = details.status ?? null;

            this.statusText = details.statusText ?? null;

            this.method = details.method ?? null;

            this.path = details.path ?? null;

            this.data = details.data ?? null;

            this.code = details.code ?? "API_ERROR";
        }
    }

    class GovernanceAPI {

        constructor(options = {}) {
            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "API options must be an object"
                );
            }

            this.endpoint =
                options.endpoint === undefined
                    ? DEFAULT_ENDPOINT
                    : options.endpoint;

            this._validateEndpoint(this.endpoint);

            this.fetch =
                options.fetch ||
                (
                    typeof root?.fetch === "function"
                        ? root.fetch.bind(root)
                        : typeof globalThis !== "undefined" &&
                          typeof globalThis.fetch === "function"
                            ? globalThis.fetch.bind(globalThis)
                            : null
                );

            this.timeout =
                options.timeout === undefined
                    ? 30000
                    : options.timeout;

            if (
                !Number.isFinite(this.timeout) ||
                this.timeout < 0
            ) {
                throw new TypeError(
                    "timeout must be a non-negative number"
                );
            }

            this.headers = {
                "Content-Type": "application/json",
                Accept: "application/json",
                ...(options.headers || {})
            };

            this.version = VERSION;

            this.destroyed = false;

            this.requestCount = 0;

            this.successCount = 0;

            this.failureCount = 0;

            this.activeRequests = 0;

            this.lastRequestAt = null;

            this.lastError = null;

            this.createdAt = Date.now();
        }

        // ============================================
        // VALIDATION
        // ============================================

        _validateEndpoint(endpoint) {
            if (
                typeof endpoint !== "string" ||
                !endpoint.trim()
            ) {
                throw new TypeError(
                    "API endpoint must be a non-empty string"
                );
            }

            if (/[\u0000-\u001f\u007f]/.test(endpoint)) {
                throw new TypeError(
                    "Invalid API endpoint"
                );
            }
        }

        _assertActive() {
            if (this.destroyed) {
                throw new Error(
                    "Governance API has been destroyed"
                );
            }
        }

        _validateMethod(method) {
            if (
                typeof method !== "string" ||
                !/^[A-Za-z]+$/.test(method)
            ) {
                throw new TypeError(
                    "Invalid HTTP method"
                );
            }

            return method.toUpperCase();
        }

        _validatePath(path) {
            if (typeof path !== "string") {
                throw new TypeError(
                    "API path must be a string"
                );
            }

            if (
                path.startsWith("//") ||
                /^[a-z][a-z0-9+.-]*:/i.test(path) ||
                /[\u0000-\u001f\u007f]/.test(path)
            ) {
                throw new TypeError(
                    "Invalid API path"
                );
            }

            return path;
        }

        _buildURL(path) {
            const endpoint = this.endpoint.replace(/\/+$/, "");

            const normalizedPath = path
                ? path.startsWith("/")
                    ? path
                    : `/${path}`
                : "";

            return `${endpoint}${normalizedPath}`;
        }

        _buildHeaders(customHeaders = {}) {
            if (
                !customHeaders ||
                typeof customHeaders !== "object" ||
                Array.isArray(customHeaders)
            ) {
                throw new TypeError(
                    "Request headers must be an object"
                );
            }

            return {
                ...this.headers,
                ...customHeaders
            };
        }

        // ============================================
        // RESPONSE PARSING
        // ============================================

        async _parseResponse(response) {
            if (response.status === 204 || response.status === 205) {
                return null;
            }

            if (typeof response.text === "function") {
                const text = await response.text();

                if (!text || !text.trim()) {
                    return null;
                }

                try {
                    return JSON.parse(text);
                } catch (_) {
                    return {
                        raw: text
                    };
                }
            }

            if (typeof response.json === "function") {
                try {
                    return await response.json();
                } catch (_) {
                    return null;
                }
            }

            return null;
        }

        // ============================================
        // REQUEST
        // ============================================

        async request(
            method,
            path = "",
            body,
            options = {}
        ) {
            this._assertActive();

            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "Request options must be an object"
                );
            }

            if (typeof this.fetch !== "function") {
                throw new GovernanceAPIError(
                    "Fetch implementation is unavailable",
                    {
                        code: "FETCH_UNAVAILABLE",
                        method,
                        path
                    }
                );
            }

            const httpMethod = this._validateMethod(method);

            const requestPath = this._validatePath(path);

            const url = this._buildURL(requestPath);

            const timeout =
                options.timeout === undefined
                    ? this.timeout
                    : options.timeout;

            if (
                !Number.isFinite(timeout) ||
                timeout < 0
            ) {
                throw new TypeError(
                    "Request timeout must be non-negative"
                );
            }

            const externalSignal = options.signal;

            if (
                externalSignal !== undefined &&
                (
                    !externalSignal ||
                    typeof externalSignal.addEventListener !== "function"
                )
            ) {
                throw new TypeError(
                    "Invalid AbortSignal"
                );
            }

            if (externalSignal?.aborted) {
                throw new GovernanceAPIError(
                    "Request was aborted before execution",
                    {
                        method: httpMethod,
                        path: requestPath,
                        code: "REQUEST_ABORTED"
                    }
                );
            }

            const headers = this._buildHeaders(
                options.headers
            );

            const controller =
                typeof AbortController !== "undefined"
                    ? new AbortController()
                    : null;

            let timer = null;

            let timedOut = false;

            let externalAbortHandler = null;

            let requestSignal = externalSignal;

            if (controller) {
                requestSignal = controller.signal;

                if (externalSignal) {
                    externalAbortHandler = () => {
                        controller.abort(externalSignal.reason);
                    };

                    externalSignal.addEventListener(
                        "abort",
                        externalAbortHandler,
                        { once: true }
                    );
                }
            }

            if (timeout > 0 && controller) {
                timer = setTimeout(() => {
                    timedOut = true;

                    controller.abort(
                        new Error("Request timeout")
                    );
                }, timeout);
            }

            const requestOptions = {
                method: httpMethod,
                headers,
                signal: requestSignal
            };

            if (
                body !== undefined &&
                !["GET", "HEAD"].includes(httpMethod)
            ) {
                try {
                    requestOptions.body = JSON.stringify(body);
                } catch (error) {
                    if (timer !== null) {
                        clearTimeout(timer);
                    }

                    if (externalSignal && externalAbortHandler) {
                        externalSignal.removeEventListener(
                            "abort",
                            externalAbortHandler
                        );
                    }

                    throw new GovernanceAPIError(
                        `Unable to serialize request body: ${error.message}`,
                        {
                            method: httpMethod,
                            path: requestPath,
                            code: "SERIALIZATION_ERROR"
                        }
                    );
                }

                if (requestOptions.body === undefined) {
                    throw new GovernanceAPIError(
                        "Request body is not JSON serializable",
                        {
                            method: httpMethod,
                            path: requestPath,
                            code: "SERIALIZATION_ERROR"
                        }
                    );
                }
            }

            this.requestCount++;

            this.activeRequests++;

            this.lastRequestAt = Date.now();

            try {
                const response = await this.fetch(
                    url,
                    requestOptions
                );

                const data = await this._parseResponse(response);

                if (!response.ok) {
                    throw new GovernanceAPIError(
                        data?.message ||
                        data?.error ||
                        `HTTP request failed: ${response.status}`,
                        {
                            status: response.status,
                            statusText: response.statusText,
                            method: httpMethod,
                            path: requestPath,
                            data,
                            code: "HTTP_ERROR"
                        }
                    );
                }

                this.successCount++;

                this.lastError = null;

                return data;

            } catch (error) {
                this.failureCount++;

                let apiError;

                if (error instanceof GovernanceAPIError) {
                    apiError = error;
                } else if (timedOut) {
                    apiError = new GovernanceAPIError(
                        `Request timed out after ${timeout}ms`,
                        {
                            method: httpMethod,
                            path: requestPath,
                            code: "REQUEST_TIMEOUT"
                        }
                    );
                } else if (
                    externalSignal?.aborted ||
                    error?.name === "AbortError"
                ) {
                    apiError = new GovernanceAPIError(
                        "Request was aborted",
                        {
                            method: httpMethod,
                            path: requestPath,
                            code: "REQUEST_ABORTED"
                        }
                    );
                } else {
                    apiError = new GovernanceAPIError(
                        error?.message || "Network request failed",
                        {
                            method: httpMethod,
                            path: requestPath,
                            code: "NETWORK_ERROR"
                        }
                    );
                }

                this.lastError = {
                    message: apiError.message,
                    code: apiError.code,
                    status: apiError.status,
                    timestamp: Date.now()
                };

                throw apiError;

            } finally {
                this.activeRequests--;

                if (timer !== null) {
                    clearTimeout(timer);
                }

                if (externalSignal && externalAbortHandler) {
                    externalSignal.removeEventListener(
                        "abort",
                        externalAbortHandler
                    );
                }
            }
        }

        // ============================================
        // PROPOSALS
        // ============================================

        proposals(options) {
            return this.request(
                "GET",
                "/proposals",
                undefined,
                options
            );
        }

        // ============================================
        // PROPOSAL
        // ============================================

        proposal(id, options) {
            return this.request(
                "GET",
                `/proposals/${encodeURIComponent(this._validateId(id))}`,
                undefined,
                options
            );
        }

        // ============================================
        // CREATE
        // ============================================

        create(data, options) {
            return this.request(
                "POST",
                "/proposals",
                data,
                options
            );
        }

        // ============================================
        // VOTE
        // ============================================

        vote(id, data, options) {
            return this.request(
                "POST",
                `/proposals/${encodeURIComponent(this._validateId(id))}/vote`,
                data,
                options
            );
        }

        // ============================================
        // TREASURY
        // ============================================

        treasury(options) {
            return this.request(
                "GET",
                "/treasury",
                undefined,
                options
            );
        }

        // ============================================
        // MEMBERS
        // ============================================

        members(options) {
            return this.request(
                "GET",
                "/members",
                undefined,
                options
            );
        }

        // ============================================
        // DELEGATES
        // ============================================

        delegates(options) {
            return this.request(
                "GET",
                "/delegates",
                undefined,
                options
            );
        }

        // ============================================
        // STATISTICS
        // ============================================

        statistics(options) {
            return this.request(
                "GET",
                "/statistics",
                undefined,
                options
            );
        }

        // ============================================
        // ANALYTICS
        // ============================================

        analytics(options) {
            return this.request(
                "GET",
                "/analytics",
                undefined,
                options
            );
        }

        // ============================================
        // ACTIVITY
        // ============================================

        activity(options) {
            return this.request(
                "GET",
                "/activity",
                undefined,
                options
            );
        }

        // ============================================
        // HEALTH
        // ============================================

        health(options) {
            return this.request(
                "GET",
                "/health",
                undefined,
                options
            );
        }

        // ============================================
        // ID VALIDATION
        // ============================================

        _validateId(id) {
            if (
                typeof id !== "string" &&
                typeof id !== "number"
            ) {
                throw new TypeError(
                    "Proposal ID must be a string or number"
                );
            }

            const value = String(id);

            if (
                !value ||
                value.length > 256 ||
                /[\u0000-\u001f\u007f]/.test(value)
            ) {
                throw new TypeError(
                    "Invalid proposal ID"
                );
            }

            return value;
        }

        // ============================================
        // UPDATE CONFIGURATION
        // ============================================

        configure(options = {}) {
            this._assertActive();

            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "Configuration must be an object"
                );
            }

            if (options.endpoint !== undefined) {
                this._validateEndpoint(options.endpoint);
                this.endpoint = options.endpoint;
            }

            if (options.timeout !== undefined) {
                if (
                    !Number.isFinite(options.timeout) ||
                    options.timeout < 0
                ) {
                    throw new TypeError(
                        "Invalid timeout"
                    );
                }

                this.timeout = options.timeout;
            }

            if (options.headers !== undefined) {
                if (
                    !options.headers ||
                    typeof options.headers !== "object" ||
                    Array.isArray(options.headers)
                ) {
                    throw new TypeError(
                        "Headers must be an object"
                    );
                }

                this.headers = {
                    ...this.headers,
                    ...options.headers
                };
            }

            if (options.fetch !== undefined) {
                if (typeof options.fetch !== "function") {
                    throw new TypeError(
                        "fetch must be a function"
                    );
                }

                this.fetch = options.fetch;
            }

            return this;
        }

        // ============================================
        // HEALTH INFORMATION
        // ============================================

        getStats() {
            return {
                version: VERSION,
                endpoint: this.endpoint,
                requestCount: this.requestCount,
                successCount: this.successCount,
                failureCount: this.failureCount,
                activeRequests: this.activeRequests,
                lastRequestAt: this.lastRequestAt,
                lastError: this.lastError
            };
        }

        // ============================================
        // HEALTH
        // ============================================

        getHealth() {
            return {
                module: "api",
                version: VERSION,
                status: this.destroyed
                    ? "destroyed"
                    : typeof this.fetch === "function"
                        ? "ready"
                        : "degraded",
                endpoint: this.endpoint,
                fetchAvailable: typeof this.fetch === "function",
                activeRequests: this.activeRequests,
                requestCount: this.requestCount,
                successCount: this.successCount,
                failureCount: this.failureCount,
                lastError: this.lastError,
                timestamp: Date.now()
            };
        }

        // ============================================
        // DESTROY
        // ============================================

        destroy() {
            if (this.destroyed) {
                return true;
            }

            /*
             * Existing requests are not forcibly cancelled.
             * Each request owns its own AbortController.
             */
            this.destroyed = true;

            return true;
        }
    }

    // ================================================
    // DEFAULT INSTANCE
    // ================================================

    const instance = new GovernanceAPI();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceAPI = instance;
        root.GovernanceAPIClass = GovernanceAPI;
        root.GovernanceAPIError = GovernanceAPIError;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;

        module.exports.API = instance;
        module.exports.GovernanceAPI = GovernanceAPI;
        module.exports.GovernanceAPIError = GovernanceAPIError;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
