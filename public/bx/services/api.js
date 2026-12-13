
/* =========================================================
   BLOXIO API ENGINE V9
   Production-Oriented Network Layer

   - Vanilla JavaScript
   - Global window.API compatibility
   - Guest / Auth aware
   - Request queue and timeout
   - Safe retries
   - GET cache and deduplication
   - AbortSignal support
   - JSON / FormData / Blob support
   - Structured errors
   - Session management
   - API events and metrics

   Backend: BLOXIO API
========================================================= */

"use strict";

(function (window, document) {

    if (window.API?.__BLOXIO_API_V9__) return;

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    const CONFIG = Object.freeze({

        BASE:
            window.BLOXIO_API_BASE ||
            (
                location.hostname === "localhost" ||
                location.hostname === "127.0.0.1"
                    ? "http://localhost:3000/api"
                    : location.origin + "/api"
            ),

        TIMEOUT: 15000,

        RETRIES: 2,

        BACKOFF: 500,

        CACHE_TTL: 15000,

        MAX_CACHE: 150,

        MAX_QUEUE: 250,

        CONCURRENCY: 4,

        MAX_RESPONSE_SIZE: 5 * 1024 * 1024,

        CACHEABLE_METHODS: ["GET", "HEAD"],

        RETRYABLE_METHODS: ["GET", "HEAD"],

        PUBLIC_ROUTES: [
            "/auth/login",
            "/auth/register",
            "/auth/refresh",
            "/health"
        ]

    });

    /* =====================================================
       INTERNAL STATE
    ===================================================== */

    const cache = new Map();

    const pending = new Map();

    const listeners = new Map();

    const activeControllers = new Set();

    const queue = [];

    let active = 0;

    let loggedOut = false;

    let requestSequence = 0;

    const metrics = {

        requests: 0,
        success: 0,
        failed: 0,
        network: 0,
        retries: 0,
        cached: 0,
        unauthorized: 0,
        cancelled: 0,
        timeouts: 0

    };

    /* =====================================================
       ERROR CLASS
    ===================================================== */

    class APIError extends Error {

        constructor(message, options = {}) {

            super(message);

            this.name = "APIError";

            this.status = options.status || 0;

            this.code = options.code || message;

            this.data = options.data ?? null;

            this.network = options.network === true;

            this.cancelled = options.cancelled === true;

            this.timeout = options.timeout === true;

            this.url = options.url || null;

            this.requestId = options.requestId || null;

        }

    }

    /* =====================================================
       EVENT BUS
    ===================================================== */

    function on(event, callback) {

        if (
            typeof event !== "string" ||
            typeof callback !== "function"
        ) {
            return () => {};
        }

        if (!listeners.has(event)) {
            listeners.set(event, new Set());
        }

        const handlers = listeners.get(event);

        handlers.add(callback);

        return () => {
            handlers.delete(callback);

            if (!handlers.size) {
                listeners.delete(event);
            }
        };

    }

    function emit(event, payload = {}) {

        const handlers = listeners.get(event);

        if (!handlers) return;

        for (const callback of [...handlers]) {

            try {

                callback(payload);

            } catch (error) {

                console.error(
                    "[BLOXIO API EVENT]",
                    error
                );

            }

        }

    }

    /* =====================================================
       AUTHENTICATION
    ===================================================== */

    function token() {

        try {

            return (
                localStorage.getItem("accessToken") ||
                localStorage.getItem("token") ||
                null
            );

        } catch {

            return null;

        }

    }

    function refreshToken() {

        try {

            return localStorage.getItem("refreshToken");

        } catch {

            return null;

        }

    }

    function setToken(value) {

        const normalized =
            typeof value === "string"
                ? value.trim()
                : "";

        if (!normalized) {

            clearToken();

            clearCache();

            return false;

        }

        try {

            localStorage.setItem(
                "accessToken",
                normalized
            );

            localStorage.setItem(
                "token",
                normalized
            );

            loggedOut = false;

            clearCache();

            emit("auth:login", {
                authenticated: true
            });

            return true;

        } catch (error) {

            throw new APIError(
                "token_storage_failed",
                {
                    code: "token_storage_failed"
                }
            );

        }

    }

    function clearToken() {

        try {

            localStorage.removeItem("token");

            localStorage.removeItem("accessToken");

            localStorage.removeItem("refreshToken");

            localStorage.removeItem("user");

        } catch (error) {

            console.warn(
                "[BLOXIO AUTH]",
                error
            );

        }

    }

    function clearSession(reason = "manual") {

        clearToken();

        clearCache();

        loggedOut = true;

        emit("auth:logout", {
            reason,
            expired: reason === "expired"
        });

    }

    function isPublicRoute(url) {

        const path = normalizePath(url);

        return CONFIG.PUBLIC_ROUTES.some(route => {

            return (
                path === route ||
                path.startsWith(route + "/")
            );

        });

    }

    function requiresAuth(url, options = {}) {

        if (options.auth === false) return false;

        if (options.auth === true) return true;

        return !isPublicRoute(url);

    }

    /* =====================================================
       URL HANDLING
    ===================================================== */

    function normalizePath(url) {

        return String(url || "")
            .split("?")[0]
            .split("#")[0]
            .replace(/\/+$/, "");

    }

    function buildURL(path, params) {

        if (
            typeof path !== "string" ||
            !path.trim()
        ) {

            throw new APIError(
                "api_url_required"
            );

        }

        const value = path.trim();

        if (
            /^https?:\/\//i.test(value) ||
            value.startsWith("//") ||
            /^[a-z][a-z0-9+.-]*:/i.test(value)
        ) {

            throw new APIError(
                "external_api_url_blocked"
            );

        }

        if (
            value.includes("\\") ||
            /[\u0000-\u001f]/.test(value)
        ) {

            throw new APIError(
                "invalid_api_path"
            );

        }

        const base = CONFIG.BASE.replace(/\/+$/, "");

        const endpoint = value.replace(/^\/+/, "");

        const url = new URL(
            base + "/" + endpoint,
            location.origin
        );

        if (url.origin !== new URL(base).origin) {

            throw new APIError(
                "api_origin_mismatch"
            );

        }

        if (params && typeof params === "object") {

            for (const [key, value] of Object.entries(params)) {

                if (value === undefined || value === null) {
                    continue;
                }

                if (Array.isArray(value)) {

                    value.forEach(item => {
                        url.searchParams.append(key, item);
                    });

                } else {

                    url.searchParams.set(key, String(value));

                }

            }

        }

        return url;

    }

    /* =====================================================
       HEADERS
    ===================================================== */

    function buildHeaders(options, authenticated) {

        const headers = new Headers(
            options.headers || {}
        );

        if (!headers.has("Accept")) {

            headers.set(
                "Accept",
                "application/json"
            );

        }

        const body = options.body;

        const isFormData =
            typeof FormData !== "undefined" &&
            body instanceof FormData;

        const isBlob =
            typeof Blob !== "undefined" &&
            body instanceof Blob;

        const isSearchParams =
            typeof URLSearchParams !== "undefined" &&
            body instanceof URLSearchParams;

        if (
            body !== undefined &&
            body !== null &&
            !isFormData &&
            !isBlob &&
            !isSearchParams &&
            !headers.has("Content-Type")
        ) {

            headers.set(
                "Content-Type",
                "application/json"
            );

        }

        if (isFormData) {

            headers.delete("Content-Type");

        }

        if (authenticated) {

            const currentToken = token();

            if (currentToken) {

                headers.set(
                    "Authorization",
                    `Bearer ${currentToken}`
                );

            }

        } else {

            headers.delete("Authorization");

        }

        return headers;

    }

    /* =====================================================
       RESPONSE PARSER
    ===================================================== */

    async function parseResponse(response) {

        if (response.status === 204) {
            return null;
        }

        const contentType =
            response.headers.get("content-type") || "";

        if (
            contentType.includes("application/json") ||
            contentType.includes("+json")
        ) {

            try {

                return await response.json();

            } catch {

                throw new APIError(
                    "invalid_json_response",
                    {
                        status: response.status
                    }
                );

            }

        }

        const text = await response.text();

        if (
            text.length > CONFIG.MAX_RESPONSE_SIZE
        ) {

            throw new APIError(
                "response_too_large"
            );

        }

        return text;

    }

    /* =====================================================
       REQUEST QUEUE
    ===================================================== */

    function enqueue(task) {

        return new Promise((resolve, reject) => {

            if (queue.length >= CONFIG.MAX_QUEUE) {

                reject(
                    new APIError(
                        "api_queue_full"
                    )
                );

                return;

            }

            queue.push({
                task,
                resolve,
                reject
            });

            pump();

        });

    }

    function pump() {

        while (
            active < CONFIG.CONCURRENCY &&
            queue.length > 0
        ) {

            const job = queue.shift();

            active++;

            Promise.resolve()

                .then(job.task)

                .then(job.resolve)

                .catch(job.reject)

                .finally(() => {

                    active--;

                    pump();

                });

        }

    }

    /* =====================================================
       CACHE
    ===================================================== */

    function cacheKey(url, method, currentToken) {

        return [
            method,
            url,
            currentToken || "guest"
        ].join("|");

    }

    function getCache(key) {

        const item = cache.get(key);

        if (!item) return null;

        if (Date.now() >= item.expires) {

            cache.delete(key);

            return null;

        }

        metrics.cached++;

        return item.value;

    }

    function setCache(key, value, ttl) {

        if (ttl <= 0) return;

        if (cache.size >= CONFIG.MAX_CACHE) {

            const oldest = cache.keys().next().value;

            if (oldest) cache.delete(oldest);

        }

        cache.set(key, {

            value,

            expires: Date.now() + ttl

        });

    }

    function clearCache() {

        cache.clear();

    }

    function invalidateCache(path) {

        if (!path) {

            clearCache();

            return;

        }

        const target = String(path);

        for (const key of cache.keys()) {

            if (key.includes(target)) {
                cache.delete(key);
            }

        }

    }

    /* =====================================================
       ERROR NORMALIZATION
    ===================================================== */

    function errorFromResponse(response, data, url) {

        const message =
            data?.error ||
            data?.message ||
            `http_${response.status}`;

        return new APIError(message, {

            status: response.status,

            code: data?.code || message,

            data,

            url

        });

    }

    /* =====================================================
       SINGLE HTTP REQUEST
    ===================================================== */

    async function rawRequest(url, options) {

        const controller = new AbortController();

        const requestId =
            `bx-${Date.now()}-${++requestSequence}`;

        const externalSignal = options.signal;

        let timer;

        let timedOut = false;

        const abortFromExternal = () => {
            controller.abort();
        };

        if (externalSignal?.aborted) {

            throw new APIError(
                "request_cancelled",
                {
                    cancelled: true,
                    requestId
                }
            );

        }

        if (externalSignal) {

            externalSignal.addEventListener(
                "abort",
                abortFromExternal,
                { once: true }
            );

        }

        activeControllers.add(controller);

        try {

            timer = setTimeout(() => {

                timedOut = true;

                controller.abort();

            }, options.timeout || CONFIG.TIMEOUT);

            const response = await fetch(url, {

                method: options.method,

                headers: buildHeaders(
                    options,
                    options.authenticated
                ),

                body: options.body,

                credentials: "include",

                cache: "no-store",

                redirect: "error",

                signal: controller.signal

            });

            const data = await parseResponse(response);

            if (response.status === 401) {

                metrics.unauthorized++;

                const hasSession = Boolean(
                    options.authenticated &&
                    options.tokenAtStart
                );

                if (hasSession) {

                    clearSession("expired");

                }

                emit("api:error", {

                    status: 401,

                    url,

                    data,

                    requestId

                });

                throw errorFromResponse(
                    response,
                    data,
                    url
                );

            }

            if (!response.ok) {

                const error = errorFromResponse(
                    response,
                    data,
                    url
                );

                emit("api:error", {
                    status: response.status,
                    url,
                    data,
                    requestId
                });

                throw error;

            }

            emit("api:success", {

                status: response.status,

                url,

                requestId

            });

            return data;

        } catch (error) {

            if (error instanceof APIError) {
                throw error;
            }

            if (error.name === "AbortError") {

                if (timedOut) {

                    metrics.timeouts++;

                    throw new APIError(
                        "request_timeout",
                        {
                            timeout: true,
                            network: true,
                            requestId
                        }
                    );

                }

                metrics.cancelled++;

                throw new APIError(
                    "request_cancelled",
                    {
                        cancelled: true,
                        requestId
                    }
                );

            }

            metrics.network++;

            throw new APIError(
                "network_error",
                {
                    network: true,
                    requestId
                }
            );

        } finally {

            clearTimeout(timer);

            activeControllers.delete(controller);

            if (externalSignal) {

                externalSignal.removeEventListener(
                    "abort",
                    abortFromExternal
                );

            }

        }

    }

    /* =====================================================
       RETRY POLICY
    ===================================================== */

    function shouldRetry(error, options) {

        if (!(error instanceof APIError)) {
            return false;
        }

        if (
            error.cancelled ||
            error.timeout && !error.network
        ) {
            return false;
        }

        if (
            !CONFIG.RETRYABLE_METHODS.includes(
                options.method
            )
        ) {
            return false;
        }

        if (options.retry === false) {
            return false;
        }

        if (
            [400, 401, 403, 404, 409, 422]
                .includes(error.status)
        ) {
            return false;
        }

        return (
            error.network ||
            error.timeout ||
            error.status === 408 ||
            error.status === 429 ||
            error.status >= 500
        );

    }

    function delay(ms, signal) {

        return new Promise((resolve, reject) => {

            if (signal?.aborted) {

                reject(
                    new APIError(
                        "request_cancelled",
                        { cancelled: true }
                    )
                );

                return;

            }

            const timer = setTimeout(resolve, ms);

            if (signal) {

                signal.addEventListener(
                    "abort",
                    () => {

                        clearTimeout(timer);

                        reject(
                            new APIError(
                                "request_cancelled",
                                { cancelled: true }
                            )
                        );

                    },
                    { once: true }
                );

            }

        });

    }

    /* =====================================================
       REQUEST EXECUTION
    ===================================================== */

    async function execute(url, options) {

        let attempt = 0;

        while (true) {

            metrics.requests++;

            try {

                const result = await rawRequest(
                    url,
                    options
                );

                metrics.success++;

                return result;

            } catch (error) {

                if (
                    !shouldRetry(error, options) ||
                    attempt >= options.retries
                ) {

                    metrics.failed++;

                    throw error;

                }

                attempt++;

                metrics.retries++;

                emit("api:retry", {

                    attempt,

                    url,

                    error

                });

                await delay(
                    CONFIG.BACKOFF * attempt,
                    options.signal
                );

            }

        }

    }

    /* =====================================================
       MAIN REQUEST
    ===================================================== */

    async function request(path, options = {}) {

        const method = String(
            options.method || "GET"
        ).toUpperCase();

        const urlObject = buildURL(
            path,
            options.params
        );

        const url = urlObject.toString();

        const authenticated = requiresAuth(
            path,
            options
        );

        const currentToken = authenticated
            ? token()
            : null;

        if (
            authenticated &&
            !currentToken &&
            options.requireAuth === true
        ) {

            throw new APIError(
                "authentication_required",
                { status: 401 }
            );

        }

        const requestOptions = {

            ...options,

            method,

            authenticated,

            tokenAtStart: currentToken,

            retries:
                Number.isInteger(options.retries)
                    ? Math.max(0, options.retries)
                    : CONFIG.RETRIES

        };

        const canCache =
            CONFIG.CACHEABLE_METHODS.includes(method) &&
            !authenticated &&
            options.cache !== false &&
            options.noStore !== true;

        const key = cacheKey(
            url,
            method,
            currentToken
        );

        if (canCache) {

            const hit = getCache(key);

            if (hit !== null) return hit;

        }

        /*
         * Deduplicate only safe read requests.
         * Never deduplicate POST / PATCH / DELETE.
         */

        const canDeduplicate =
            method === "GET" &&
            options.dedupe !== false;

        if (
            canDeduplicate &&
            pending.has(key)
        ) {

            return pending.get(key);

        }

        const promise = enqueue(async () => {

            const result = await execute(
                url,
                requestOptions
            );

            if (canCache) {

                setCache(
                    key,
                    result,
                    options.cacheTTL || CONFIG.CACHE_TTL
                );

            }

            if (!["GET", "HEAD"].includes(method)) {

                invalidateCache();

            }

            return result;

        });

        if (canDeduplicate) {

            pending.set(key, promise);

        }

        try {

            return await promise;

        } finally {

            if (pending.get(key) === promise) {
                pending.delete(key);
            }

        }

    }

    /* =====================================================
       HTTP METHODS
    ===================================================== */

    function get(path, options = {}) {

        return request(path, {
            ...options,
            method: "GET"
        });

    }

    function head(path, options = {}) {

        return request(path, {
            ...options,
            method: "HEAD"
        });

    }

    function post(path, body = {}, options = {}) {

        return request(path, {
            ...options,
            method: "POST",
            body: serializeBody(body)
        });

    }

    function put(path, body = {}, options = {}) {

        return request(path, {
            ...options,
            method: "PUT",
            body: serializeBody(body)
        });

    }

    function patch(path, body = {}, options = {}) {

        return request(path, {
            ...options,
            method: "PATCH",
            body: serializeBody(body)
        });

    }

    function del(path, options = {}) {

        return request(path, {
            ...options,
            method: "DELETE"
        });

    }

    function serializeBody(body) {

        if (
            body === null ||
            body === undefined
        ) {
            return undefined;
        }

        if (
            typeof FormData !== "undefined" &&
            body instanceof FormData
        ) {
            return body;
        }

        if (
            typeof Blob !== "undefined" &&
            body instanceof Blob
        ) {
            return body;
        }

        if (
            typeof URLSearchParams !== "undefined" &&
            body instanceof URLSearchParams
        ) {
            return body;
        }

        if (typeof body === "string") {
            return body;
        }

        return JSON.stringify(body);

    }

    /* =====================================================
       API MODULES
       Existing route compatibility
    ===================================================== */

    function wallet(options = {}) {

        return get("/wallet", {
            ...options
        });

    }

    function market(options = {}) {

        return get("/market", {
            auth: false,
            ...options
        });

    }

    function mining(options = {}) {

        return get("/mining/status", {
            ...options
        });

    }

    function casino(options = {}) {

        return get("/casino", {
            auth: false,
            ...options
        });

    }

    function airdrop(options = {}) {

        return get("/airdrop/status", {
            ...options
        });

    }

    /* =====================================================
       PARALLEL SYNC
    ===================================================== */

    async function syncAll() {

        const tasks = {

            wallet,

            mining,

            market,

            airdrop

        };

        const names = Object.keys(tasks);

        const results = await Promise.allSettled(

            names.map(name => tasks[name]())

        );

        const output = {};

        results.forEach((result, index) => {

            output[names[index]] =

                result.status === "fulfilled"

                    ? {
                        success: true,
                        data: result.value
                    }

                    : {
                        success: false,
                        error: normalizeError(result.reason)
                    };

        });

        emit("api:sync", output);

        return output;

    }

    /* =====================================================
       ERROR SERIALIZATION
    ===================================================== */

    function normalizeError(error) {

        return {

            name: error?.name || "Error",

            message:
                error?.message ||
                "unknown_error",

            status: error?.status || 0,

            code:
                error?.code ||
                "unknown_error",

            network:
                error?.network === true,

            cancelled:
                error?.cancelled === true,

            timeout:
                error?.timeout === true,

            data:
                error?.data ?? null

        };

    }

    /* =====================================================
       CANCELLATION
    ===================================================== */

    function cancelAll() {

        for (const controller of activeControllers) {

            try {
                controller.abort();
            } catch {}

        }

        activeControllers.clear();

        while (queue.length) {

            const job = queue.shift();

            metrics.cancelled++;

            job.reject(
                new APIError(
                    "request_cancelled",
                    { cancelled: true }
                )
            );

        }

        clearCache();

        emit("api:cancelled", {});

    }

    /* =====================================================
       LOGOUT
    ===================================================== */

    function logout() {

        cancelAll();

        clearSession("manual");

        emit("api:logout", {});

    }

    /* =====================================================
       STATE / DIAGNOSTICS
    ===================================================== */

    function getState() {

        return {

            base: CONFIG.BASE,

            authenticated: Boolean(token()),

            loggedOut,

            active,

            queued: queue.length,

            pending: pending.size,

            cache: cache.size,

            controllers: activeControllers.size,

            metrics: {
                ...metrics
            }

        };

    }

    /* =====================================================
       API EXPORT
    ===================================================== */

    const API = {

        __BLOXIO_API_V9__: true,

        version: "9.0.0",

        Error: APIError,

        get,
        head,
        post,
        put,
        patch,

        delete: del,

        request,

        wallet,
        market,
        mining,
        casino,
        airdrop,

        syncAll,

        on,
        emit,

        setToken,
        token,
        refreshToken,

        clearToken,
        logout,

        cancelAll,

        clearCache,
        invalidateCache,

        getState,

        normalizeError,

        metrics,

        config: CONFIG

    };

    window.API = API;

    emit("api:ready", {
        version: API.version,
        base: CONFIG.BASE
    });

    console.info(
        "[BLOXIO API]",
        `Engine V${API.version} initialized`,
        CONFIG.BASE
    );

})(window, document);
