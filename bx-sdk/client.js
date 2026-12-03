"use strict";

/*
====================================================
BXS NETWORK
SDK CLIENT
Version: 4.2.0
====================================================
*/

class Client {

    constructor(options = {}) {
        this.endpoint = this.normalizeEndpoint(
            options.endpoint || "http://localhost:3000"
        );
        this.timeout = Number.isFinite(options.timeout) && options.timeout > 0
            ? options.timeout : 30000;
        this.retries = Number.isInteger(options.retries) && options.retries >= 0
            ? options.retries : 0;
        this.headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            ...(options.headers || {})
        };
        this.authToken = options.authentication?.token || null;
        this.isConnected = false;
        this.lastRequestAt = null;
        this.lastError = null;
    }

    normalizeEndpoint(endpoint) {
        if (typeof endpoint !== "string" || !endpoint.trim()) {
            throw new TypeError("SDK endpoint must be a non-empty URL.");
        }
        const parsed = new URL(endpoint);
        if (!["http:", "https:"].includes(parsed.protocol)) {
            throw new TypeError("SDK endpoint must use HTTP or HTTPS.");
        }
        return endpoint.replace(/\/+$/, "");
    }

    async connect(endpoint) {
        if (endpoint !== undefined) {
            this.endpoint = this.normalizeEndpoint(endpoint);
        }
        this.isConnected = true;
        return this.health();
    }

    async disconnect() {
        this.isConnected = false;
        return true;
    }

    token(value) {
        if (value !== null && value !== undefined &&
            typeof value !== "string") {
            throw new TypeError("Authentication token must be a string or null.");
        }
        this.authToken = value || null;
        return this;
    }

    header(name, value) {
        if (typeof name !== "string" || !name.trim()) {
            throw new TypeError("Header name must be a non-empty string.");
        }
        if (value === undefined || value === null) {
            delete this.headers[name];
        } else {
            this.headers[name] = String(value);
        }
        return this;
    }

    async request(method, path, body, requestOptions = {}) {
        if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
            throw new TypeError("API path must be an absolute path beginning with one slash.");
        }
        const fetchImpl = requestOptions.fetch || globalThis.fetch;
        if (typeof fetchImpl !== "function") {
            throw new Error("Fetch is unavailable in this runtime.");
        }

        const url = `${this.endpoint}${path}`;
        const headers = { ...this.headers, ...(requestOptions.headers || {}) };
        if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
        else delete headers.Authorization;

        const controller = new AbortController();
        const timeoutMs = requestOptions.timeout ?? this.timeout;
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const init = {
            method: String(method || "GET").toUpperCase(),
            headers,
            signal: controller.signal
        };

        if (body !== undefined && !["GET", "HEAD"].includes(init.method)) {
            init.body = typeof body === "string" ? body : JSON.stringify(body);
        }

        try {
            let response;
            let attempt = 0;
            while (true) {
                try {
                    response = await fetchImpl(url, init);
                    if (response.status >= 500 && attempt < this.retries &&
                        ["GET", "HEAD", "PUT", "DELETE"].includes(init.method)) {
                        attempt++;
                        continue;
                    }
                    break;
                } catch (error) {
                    if (attempt >= this.retries ||
                        !["GET", "HEAD", "PUT", "DELETE"].includes(init.method)) {
                        throw error;
                    }
                    attempt++;
                }
            }

            const contentType = response.headers?.get?.("content-type") || "";
            let data = null;
            if (response.status !== 204) {
                if (contentType.includes("application/json")) {
                    data = await response.json();
                } else {
                    const text = await response.text();
                    data = text || null;
                }
            }

            if (!response.ok) {
                const error = new Error(
                    data && typeof data === "object" && data.message
                        ? data.message
                        : `SDK request failed with HTTP ${response.status}`
                );
                error.status = response.status;
                error.data = data;
                error.method = init.method;
                error.path = path;
                throw error;
            }

            this.isConnected = true;
            this.lastRequestAt = Date.now();
            this.lastError = null;
            return data;
        } catch (error) {
            this.lastError = {
                message: error.message,
                timestamp: Date.now()
            };
            if (error.name === "AbortError") {
                const timeoutError = new Error(`SDK request timed out after ${timeoutMs}ms`);
                timeoutError.cause = error;
                throw timeoutError;
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    get(path, options) { return this.request("GET", path, undefined, options); }
    post(path, body, options) { return this.request("POST", path, body, options); }
    put(path, body, options) { return this.request("PUT", path, body, options); }
    patch(path, body, options) { return this.request("PATCH", path, body, options); }
    delete(path, options) { return this.request("DELETE", path, undefined, options); }

    connected() { return this.isConnected; }

    health() {
        return {
            module: "client",
            version: "4.2.0",
            endpoint: this.endpoint,
            connected: this.connected(),
            timeout: this.timeout,
            retries: this.retries,
            lastRequestAt: this.lastRequestAt,
            lastError: this.lastError
        };
    }
}

module.exports = Client;
