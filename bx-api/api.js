
"use strict";

/**
 * =========================================================
 * BXS NETWORK
 * CENTRAL API CLIENT
 * Version: 4.2.0
 * =========================================================
 *
 * Responsibilities:
 * - Central HTTP API client
 * - Authentication and token management
 * - Request lifecycle and cancellation
 * - Timeout and concurrency management
 * - Response parsing and normalized errors
 * - Service endpoint helpers
 * - Event handling
 * - Browser and CommonJS compatibility
 *
 * Usage:
 * const BXApi = require("./api");
 * const api = new BXApi({ baseURL: "http://localhost:3000/api" });
 *
 * =========================================================
 */

/* =========================================================
   ERROR CLASS
========================================================= */

class BXApiError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXApiError";
    this.code = options.code || "API_ERROR";
    this.status = options.status ?? null;
    this.endpoint = options.endpoint ?? null;
    this.method = options.method ?? null;
    this.details = options.details ?? null;

    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      status: this.status,
      endpoint: this.endpoint,
      method: this.method,
      details: this.details
    };
  }
}

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function requireObject(value, name = "Options") {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    throw new TypeError(`${name} must be an object`);
  }

  return value;
}

function normalizeBaseURL(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("baseURL must be a non-empty string");
  }

  const normalized = value.trim().replace(/\/+$/, "");

  if (
    normalized.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(normalized)
  ) {
    throw new TypeError("Invalid baseURL");
  }

  if (/^https?:\/\//i.test(normalized)) {
    const parsed = new URL(normalized);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new TypeError("Unsupported API URL protocol");
    }

    if (parsed.username || parsed.password) {
      throw new TypeError(
        "Credentials must not be embedded in baseURL"
      );
    }

    return parsed.toString().replace(/\/+$/, "");
  }

  if (
    normalized.startsWith("//") ||
    /^[a-z][a-z0-9+.-]*:/i.test(normalized)
  ) {
    throw new TypeError("Invalid API baseURL");
  }

  return normalized.startsWith("/")
    ? normalized
    : `/${normalized}`;
}

function validateEndpoint(endpoint) {
  if (
    typeof endpoint !== "string" ||
    !endpoint.trim()
  ) {
    throw new TypeError(
      "Endpoint must be a non-empty string"
    );
  }

  const value = endpoint.trim();

  if (
    value.startsWith("//") ||
    /^[a-z][a-z0-9+.-]*:/i.test(value) ||
    value.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(value)
  ) {
    throw new TypeError("Invalid API endpoint");
  }

  const path = value.split(/[?#]/, 1)[0];

  for (const segment of path.split("/")) {
    let decoded;

    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new TypeError("Invalid endpoint encoding");
    }

    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\")
    ) {
      throw new TypeError(
        "API endpoint traversal is not allowed"
      );
    }
  }

  return value;
}

function normalizeHeaders(headers) {
  if (
    typeof Headers !== "undefined" &&
    headers instanceof Headers
  ) {
    const result = {};

    headers.forEach((value, key) => {
      result[key] = value;
    });

    return result;
  }

  if (
    !headers ||
    typeof headers !== "object" ||
    Array.isArray(headers)
  ) {
    throw new TypeError("headers must be an object");
  }

  return { ...headers };
}

function isFormData(value) {
  return (
    typeof FormData !== "undefined" &&
    value instanceof FormData
  );
}

function isBlob(value) {
  return (
    typeof Blob !== "undefined" &&
    value instanceof Blob
  );
}

/* =========================================================
   BX API CLASS
========================================================= */

class BXApi {
  static version = "4.2.0";

  static defaults = {
    baseURL: "/api",
    version: "v1",
    timeout: 15000,
    maxConcurrent: 100,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    retry: {
      enabled: false,
      attempts: 0,
      delay: 500,
      maxDelay: 5000,
      methods: ["GET", "HEAD", "OPTIONS"],
      statuses: [408, 429, 500, 502, 503, 504]
    }
  };

  constructor(options = {}) {
    requireObject(options);

    this.config = {
      ...BXApi.defaults,
      ...options,
      headers: {
        ...BXApi.defaults.headers,
        ...(options.headers || {})
      },
      retry: {
        ...BXApi.defaults.retry,
        ...(options.retry || {})
      }
    };

    this.baseURL = normalizeBaseURL(
      this.config.baseURL
    );

    this.version = String(
      this.config.version || "v1"
    ).replace(/^\/+|\/+$/g, "");

    if (
      !this.version ||
      this.version.includes("/") ||
      this.version === "." ||
      this.version === ".."
    ) {
      throw new TypeError("Invalid API version");
    }

    this.timeout = Number(this.config.timeout);
    this.maxConcurrent = Number(
      this.config.maxConcurrent
    );

    if (
      !Number.isFinite(this.timeout) ||
      this.timeout < 0
    ) {
      throw new TypeError("Invalid API timeout");
    }

    if (
      !Number.isInteger(this.maxConcurrent) ||
      this.maxConcurrent < 1
    ) {
      throw new TypeError("Invalid maxConcurrent");
    }

    this.headers = normalizeHeaders(
      this.config.headers
    );

    this.token = null;
    this.destroyed = false;

    this.requestId = 0;
    this.activeRequests = new Map();
    this.listeners = new Map();

    this.createdAt = Date.now();
  }

  /* =======================================================
     CONFIGURATION
  ======================================================= */

  configure(options = {}) {
    this.assertActive();
    requireObject(options);

    if (options.baseURL !== undefined) {
      this.baseURL = normalizeBaseURL(
        options.baseURL
      );
    }

    if (options.version !== undefined) {
      const version = String(options.version)
        .replace(/^\/+|\/+$/g, "");

      if (
        !version ||
        version.includes("/") ||
        version === "." ||
        version === ".."
      ) {
        throw new TypeError("Invalid API version");
      }

      this.version = version;
    }

    if (options.timeout !== undefined) {
      const timeout = Number(options.timeout);

      if (!Number.isFinite(timeout) || timeout < 0) {
        throw new TypeError("Invalid API timeout");
      }

      this.timeout = timeout;
    }

    if (options.maxConcurrent !== undefined) {
      const max = Number(options.maxConcurrent);

      if (!Number.isInteger(max) || max < 1) {
        throw new TypeError("Invalid maxConcurrent");
      }

      this.maxConcurrent = max;
    }

    if (options.headers !== undefined) {
      this.headers = {
        ...this.headers,
        ...normalizeHeaders(options.headers)
      };
    }

    this.config = {
      ...this.config,
      ...options
    };

    this.emit("configured", this.getStatus());

    return this;
  }

  assertActive() {
    if (this.destroyed) {
      throw new BXApiError(
        "API client has been destroyed",
        { code: "CLIENT_DESTROYED" }
      );
    }
  }

  /* =======================================================
     AUTHENTICATION
  ======================================================= */

  setToken(token) {
    this.assertActive();

    if (
      token !== null &&
      token !== undefined &&
      (
        typeof token !== "string" ||
        !token.trim()
      )
    ) {
      throw new TypeError(
        "Authentication token must be a non-empty string"
      );
    }

    this.token = token
      ? token.trim()
      : null;

    this.emit("auth:changed", {
      authenticated: Boolean(this.token)
    });

    return this;
  }

  clearToken() {
    this.token = null;

    this.emit("auth:changed", {
      authenticated: false
    });

    return this;
  }

  isAuthenticated() {
    return Boolean(this.token);
  }

  /* =======================================================
     URL BUILDER
  ======================================================= */

  buildURL(endpoint, query = null) {
    this.assertActive();

    const safeEndpoint = validateEndpoint(endpoint);

    const path = safeEndpoint.replace(/^\/+/, "");

    const base = new URL(
      `${this.baseURL}/${this.version}/`,
      typeof location !== "undefined"
        ? location.href
        : "http://localhost/"
    );

    const url = new URL(path, base);

    if (url.origin !== base.origin) {
      throw new BXApiError(
        "API endpoint origin mismatch",
        { code: "INVALID_ENDPOINT" }
      );
    }

    if (
      !url.pathname.startsWith(base.pathname)
    ) {
      throw new BXApiError(
        "API endpoint escaped its base path",
        { code: "INVALID_ENDPOINT" }
      );
    }

    if (query) {
      const params = new URLSearchParams();

      if (
        typeof URLSearchParams !== "undefined" &&
        query instanceof URLSearchParams
      ) {
        query.forEach((value, key) => {
          params.append(key, value);
        });
      } else {
        requireObject(query, "Query");

        for (const [key, value] of Object.entries(query)) {
          if (value === undefined || value === null) {
            continue;
          }

          if (Array.isArray(value)) {
            for (const item of value) {
              if (item !== undefined && item !== null) {
                params.append(key, String(item));
              }
            }
          } else if (typeof value === "object") {
            params.set(key, JSON.stringify(value));
          } else {
            params.set(key, String(value));
          }
        }
      }

      params.forEach((value, key) => {
        url.searchParams.append(key, value);
      });
    }

    return url.toString();
  }

  /* =======================================================
     HEADERS
  ======================================================= */

  buildHeaders(customHeaders = {}, body = null) {
    const headers = normalizeHeaders(this.headers);

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const custom = normalizeHeaders(customHeaders);

    for (const [name, value] of Object.entries(custom)) {
      const existing = Object.keys(headers).find(
        key => key.toLowerCase() === name.toLowerCase()
      );

      if (existing) {
        delete headers[existing];
      }

      if (value !== null && value !== undefined) {
        headers[name] = value;
      }
    }

    if (isFormData(body)) {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === "content-type") {
          delete headers[key];
        }
      }
    }

    return headers;
  }

  /* =======================================================
     RESPONSE PARSING
  ======================================================= */

  async parseResponse(response) {
    if (
      response.status === 204 ||
      response.status === 205 ||
      response.status === 304
    ) {
      return null;
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (
      contentType.toLowerCase().includes("application/json") ||
      contentType.toLowerCase().includes("+json")
    ) {
      try {
        return await response.json();
      } catch (cause) {
        throw new BXApiError(
          "Invalid JSON response",
          {
            code: "INVALID_JSON",
            status: response.status,
            cause
          }
        );
      }
    }

    const text = await response.text();

    return text || null;
  }

  /* =======================================================
     ERROR NORMALIZATION
  ======================================================= */

  createError(data, options = {}) {
    const status = options.status ?? null;

    const rawMessage =
      data?.message ||
      data?.error?.message ||
      (
        typeof data?.error === "string"
          ? data.error
          : null
      ) ||
      options.message ||
      (
        status
          ? `API request failed: HTTP ${status}`
          : "API request failed"
      );

    return new BXApiError(String(rawMessage), {
      code:
        data?.code ||
        data?.error?.code ||
        options.code ||
        (status ? "HTTP_ERROR" : "NETWORK_ERROR"),

      status,
      endpoint: options.endpoint,
      method: options.method,

      details:
        data?.details ??
        data?.errors ??
        null,

      cause: options.cause
    });
  }

  /* =======================================================
     REQUEST BODY
  ======================================================= */

  buildRequestBody(data, method) {
    if (
      data === null ||
      data === undefined ||
      method === "GET" ||
      method === "HEAD"
    ) {
      return undefined;
    }

    if (
      isFormData(data) ||
      isBlob(data) ||
      typeof data === "string" ||
      (
        typeof ArrayBuffer !== "undefined" &&
        (
          data instanceof ArrayBuffer ||
          ArrayBuffer.isView(data)
        )
      )
    ) {
      return data;
    }

    if (
      typeof ReadableStream !== "undefined" &&
      data instanceof ReadableStream
    ) {
      return data;
    }

    return JSON.stringify(data);
  }

  /* =======================================================
     CORE REQUEST
  ======================================================= */

  async request(method, endpoint, data = null, options = {}) {
    this.assertActive();
    requireObject(options, "Request options");

    if (typeof fetch !== "function") {
      throw new BXApiError(
        "Fetch is unavailable in this environment",
        { code: "FETCH_UNAVAILABLE" }
      );
    }

    const verb = String(method || "GET").toUpperCase();

    const allowedMethods = [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "HEAD",
      "OPTIONS"
    ];

    if (!allowedMethods.includes(verb)) {
      throw new TypeError(
        `Unsupported HTTP method: ${verb}`
      );
    }

    if (
      this.activeRequests.size >= this.maxConcurrent
    ) {
      throw new BXApiError(
        "Concurrent request limit reached",
        {
          code: "CONCURRENCY_LIMIT",
          endpoint,
          method: verb
        }
      );
    }

    const url = this.buildURL(
      endpoint,
      options.query
    );

    const timeout = Number(
      options.timeout ?? this.timeout
    );

    if (!Number.isFinite(timeout) || timeout < 0) {
      throw new TypeError(
        "timeout must be zero or greater"
      );
    }

    if (typeof AbortController === "undefined") {
      throw new BXApiError(
        "AbortController is unavailable",
        { code: "ABORT_CONTROLLER_UNAVAILABLE" }
      );
    }

    const externalSignal = options.signal;

    if (externalSignal?.aborted) {
      throw new BXApiError(
        "Request was cancelled",
        {
          code: "REQUEST_ABORTED",
          endpoint,
          method: verb
        }
      );
    }

    const controller = new AbortController();

    const id = ++this.requestId;
    const startedAt = Date.now();

    let timer = null;
    let timedOut = false;
    let externalAbortHandler = null;

    if (externalSignal) {
      externalAbortHandler = () => {
        controller.abort();
      };

      externalSignal.addEventListener(
        "abort",
        externalAbortHandler,
        { once: true }
      );
    }

    if (timeout > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeout);
    }

    const requestOptions = {
      method: verb,
      headers: this.buildHeaders(
        options.headers || {},
        data
      ),
      credentials:
        options.credentials ||
        this.config.credentials,

      signal: controller.signal,

      redirect: "error"
    };

    const body = this.buildRequestBody(data, verb);

    if (body !== undefined) {
      requestOptions.body = body;
    }

    this.activeRequests.set(id, {
      controller,
      method: verb,
      endpoint,
      startedAt
    });

    this.emit("request:start", {
      id,
      method: verb,
      endpoint
    });

    try {
      const response = await fetch(
        url,
        requestOptions
      );

      const result = await this.parseResponse(response);

      if (!response.ok) {
        throw this.createError(result, {
          status: response.status,
          endpoint,
          method: verb
        });
      }

      this.emit("request:success", {
        id,
        method: verb,
        endpoint,
        status: response.status,
        duration: Date.now() - startedAt
      });

      return result;
    } catch (error) {
      let normalizedError;

      if (error instanceof BXApiError) {
        normalizedError = error;
      } else if (timedOut) {
        normalizedError = this.createError(null, {
          code: "REQUEST_TIMEOUT",
          message: `Request timed out after ${timeout}ms`,
          endpoint,
          method: verb,
          cause: error
        });
      } else if (controller.signal.aborted) {
        normalizedError = this.createError(null, {
          code: "REQUEST_ABORTED",
          message: "Request was cancelled",
          endpoint,
          method: verb,
          cause: error
        });
      } else {
        normalizedError = this.createError(null, {
          code: "NETWORK_ERROR",
          message: error?.message || "Network request failed",
          endpoint,
          method: verb,
          cause: error
        });
      }

      this.emit("request:error", {
        id,
        method: verb,
        endpoint,
        error: normalizedError
      });

      if (options.silent === true) {
        return {
          success: false,
          status: normalizedError.status,
          code: normalizedError.code,
          message: normalizedError.message
        };
      }

      throw normalizedError;
    } finally {
      if (timer !== null) {
        clearTimeout(timer);
      }

      if (externalSignal && externalAbortHandler) {
        externalSignal.removeEventListener(
          "abort",
          externalAbortHandler
        );
      }

      this.activeRequests.delete(id);

      this.emit("request:finish", {
        id,
        method: verb,
        endpoint,
        duration: Date.now() - startedAt
      });
    }
  }

  /* =======================================================
     HTTP METHODS
  ======================================================= */

  get(endpoint, query = null, options = {}) {
    return this.request("GET", endpoint, null, {
      ...options,
      query
    });
  }

  post(endpoint, data = null, options = {}) {
    return this.request("POST", endpoint, data, options);
  }

  put(endpoint, data = null, options = {}) {
    return this.request("PUT", endpoint, data, options);
  }

  patch(endpoint, data = null, options = {}) {
    return this.request("PATCH", endpoint, data, options);
  }

  delete(endpoint, options = {}) {
    return this.request("DELETE", endpoint, null, options);
  }

  head(endpoint, options = {}) {
    return this.request("HEAD", endpoint, null, options);
  }

  options(endpoint, options = {}) {
    return this.request("OPTIONS", endpoint, null, options);
  }

  /* =======================================================
     AUTH
  ======================================================= */

  login(data, options = {}) {
    return this.post("/auth/login", data, options);
  }

  register(data, options = {}) {
    return this.post("/auth/register", data, options);
  }

  logout(options = {}) {
    return this.post("/auth/logout", null, options);
  }

  profile(options = {}) {
    return this.get("/auth/profile", null, options);
  }

  /* =======================================================
     WALLET
  ======================================================= */

  wallet(address, options = {}) {
    return this.get(
      `/wallet/${encodeURIComponent(address)}`,
      null,
      options
    );
  }

  walletBalance(address, options = {}) {
    return this.get(
      `/wallet/${encodeURIComponent(address)}/balance`,
      null,
      options
    );
  }

  walletHistory(address, query = {}, options = {}) {
    return this.get(
      `/wallet/${encodeURIComponent(address)}/history`,
      query,
      options
    );
  }

  sendTransaction(data, options = {}) {
    return this.post(
      "/wallet/send",
      data,
      options
    );
  }

  /* =======================================================
     CHAIN — LEGACY COMPATIBILITY
  ======================================================= */

  chainStatus(options = {}) {
    return this.get("/chain/status", null, options);
  }

  latestBlock(options = {}) {
    return this.get("/chain/latest-block", null, options);
  }

  blocks(limit = 20, query = {}, options = {}) {
    return this.get(
      "/chain/blocks",
      { ...query, limit },
      options
    );
  }

  transactions(limit = 20, query = {}, options = {}) {
    return this.get(
      "/chain/transactions",
      { ...query, limit },
      options
    );
  }

  /* =======================================================
     BX CHAIN
  ======================================================= */

  blockchain(options = {}) {
    return this.get("/chain/blockchain", null, options);
  }

  chainInfo(options = {}) {
    return this.get("/chain/info", null, options);
  }

  chainHealth(options = {}) {
    return this.get("/chain/health", null, options);
  }

  blockByHeight(height, options = {}) {
    return this.get(
      `/chain/blocks/${encodeURIComponent(height)}`,
      null,
      options
    );
  }

  blockByHash(hash, options = {}) {
    return this.get(
      `/chain/blocks/hash/${encodeURIComponent(hash)}`,
      null,
      options
    );
  }

  transactionByHash(hash, options = {}) {
    return this.get(
      `/chain/transactions/${encodeURIComponent(hash)}`,
      null,
      options
    );
  }

  submitChainTransaction(data, options = {}) {
    return this.post(
      "/chain/transactions",
      data,
      options
    );
  }

  mempool(query = {}, options = {}) {
    return this.get("/chain/mempool", query, options);
  }

  validators(query = {}, options = {}) {
    return this.get("/validators", query, options);
  }

  validator(address, options = {}) {
    return this.get(
      `/validators/${encodeURIComponent(address)}`,
      null,
      options
    );
  }

  consensus(options = {}) {
    return this.get("/chain/consensus", null, options);
  }

  genesis(options = {}) {
    return this.get("/chain/genesis", null, options);
  }

  network(options = {}) {
    return this.get("/chain/network", null, options);
  }

  peers(query = {}, options = {}) {
    return this.get("/chain/peers", query, options);
  }

  synchronization(options = {}) {
    return this.get(
      "/chain/synchronization",
      null,
      options
    );
  }

  forks(query = {}, options = {}) {
    return this.get("/chain/forks", query, options);
  }

  fork(id, options = {}) {
    return this.get(
      `/chain/forks/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  checkpoints(query = {}, options = {}) {
    return this.get("/chain/checkpoints", query, options);
  }

  checkpoint(id, options = {}) {
    return this.get(
      `/chain/checkpoints/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  chainStatistics(options = {}) {
    return this.get(
      "/chain/statistics",
      null,
      options
    );
  }

  chainAnalytics(query = {}, options = {}) {
    return this.get(
      "/chain/analytics",
      query,
      options
    );
  }

  chainNotifications(query = {}, options = {}) {
    return this.get(
      "/chain/notifications",
      query,
      options
    );
  }

  markChainNotificationRead(id, options = {}) {
    return this.patch(
      `/chain/notifications/${encodeURIComponent(id)}`,
      { read: true },
      options
    );
  }

  /* =======================================================
     EXPLORER
  ======================================================= */

  explorerSearch(query = {}, options = {}) {
    return this.get(
      "/explorer/search",
      query,
      options
    );
  }

  explorerBlock(id, options = {}) {
    return this.get(
      `/explorer/blocks/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  explorerTransaction(hash, options = {}) {
    return this.get(
      `/explorer/transactions/${encodeURIComponent(hash)}`,
      null,
      options
    );
  }

  explorerAddress(address, options = {}) {
    return this.get(
      `/explorer/addresses/${encodeURIComponent(address)}`,
      null,
      options
    );
  }

  explorerStats(options = {}) {
    return this.get(
      "/explorer/statistics",
      null,
      options
    );
  }

  /* =======================================================
     DEPLOYMENT
  ======================================================= */

  deployContract(data, options = {}) {
    return this.post(
      "/deploy/contract",
      data,
      options
    );
  }

  compileContract(data, options = {}) {
    return this.post(
      "/deploy/compile",
      data,
      options
    );
  }

  estimateDeployment(data, options = {}) {
    return this.post(
      "/deploy/estimate",
      data,
      options
    );
  }

  deployToken(data, options = {}) {
    return this.post(
      "/deploy/token",
      data,
      options
    );
  }

  deployProject(data, options = {}) {
    return this.post(
      "/deploy/project",
      data,
      options
    );
  }

  deployment(id, options = {}) {
    return this.get(
      `/deploy/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  deploymentStatus(id, options = {}) {
    return this.get(
      `/deploy/${encodeURIComponent(id)}/status`,
      null,
      options
    );
  }

  deployments(query = {}, options = {}) {
    return this.get(
      "/deployments",
      query,
      options
    );
  }

  /* =======================================================
     GOVERNANCE
  ======================================================= */

  proposals(query = {}, options = {}) {
    return this.get(
      "/governance/proposals",
      query,
      options
    );
  }

  proposal(id, options = {}) {
    return this.get(
      `/governance/proposals/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  createProposal(data, options = {}) {
    return this.post(
      "/governance/proposals",
      data,
      options
    );
  }

  voteProposal(id, data, options = {}) {
    return this.post(
      `/governance/proposals/${encodeURIComponent(id)}/vote`,
      data,
      options
    );
  }

  /* =======================================================
     BRIDGE
  ======================================================= */

  bridgeStatus(options = {}) {
    return this.get(
      "/bridge/status",
      null,
      options
    );
  }

  bridgeNetworks(query = {}, options = {}) {
    return this.get(
      "/bridge/networks",
      query,
      options
    );
  }

  bridgeTransfers(query = {}, options = {}) {
    return this.get(
      "/bridge/transfers",
      query,
      options
    );
  }

  bridgeTransfer(id, options = {}) {
    return this.get(
      `/bridge/transfers/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  createBridgeTransfer(data, options = {}) {
    return this.post(
      "/bridge/transfers",
      data,
      options
    );
  }

  /* =======================================================
     IDENTITY
  ======================================================= */

  identities(query = {}, options = {}) {
    return this.get("/identity", query, options);
  }

  createIdentity(data, options = {}) {
    return this.post("/identity", data, options);
  }

  domains(query = {}, options = {}) {
    return this.get(
      "/identity/domains",
      query,
      options
    );
  }

  registerDomain(data, options = {}) {
    return this.post(
      "/identity/domain",
      data,
      options
    );
  }

  /* =======================================================
     LAUNCHPAD
  ======================================================= */

  launchpads(query = {}, options = {}) {
    return this.get(
      "/launchpad",
      query,
      options
    );
  }

  launchpad(id, options = {}) {
    return this.get(
      `/launchpad/${encodeURIComponent(id)}`,
      null,
      options
    );
  }

  createLaunchpad(data, options = {}) {
    return this.post(
      "/launchpad",
      data,
      options
    );
  }

  /* =======================================================
     MONITORING
  ======================================================= */

  networkStats(options = {}) {
    return this.get(
      "/monitoring/network",
      null,
      options
    );
  }

  nodes(query = {}, options = {}) {
    return this.get(
      "/monitoring/nodes",
      query,
      options
    );
  }

  services(query = {}, options = {}) {
    return this.get(
      "/monitoring/services",
      query,
      options
    );
  }

  /* =======================================================
     TREASURY
  ======================================================= */

  treasury(options = {}) {
    return this.get(
      "/treasury",
      null,
      options
    );
  }

  treasuryHistory(query = {}, options = {}) {
    return this.get(
      "/treasury/history",
      query,
      options
    );
  }

  /* =======================================================
     MARKET
  ======================================================= */

  market(options = {}) {
    return this.get(
      "/market",
      null,
      options
    );
  }

  pairs(query = {}, options = {}) {
    return this.get(
      "/market/pairs",
      query,
      options
    );
  }

  /* =======================================================
     HEALTH
  ======================================================= */

  health(options = {}) {
    return this.get("/health", null, options);
  }

  ping(options = {}) {
    return this.get("/ping", null, options);
  }

  /* =======================================================
     EVENTS
  ======================================================= */

  on(eventName, callback) {
    this.assertActive();

    if (typeof callback !== "function") {
      throw new TypeError(
        "Event callback must be a function"
      );
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    this.listeners.get(eventName).add(callback);

    return () => this.off(eventName, callback);
  }

  once(eventName, callback) {
    let unsubscribe;

    unsubscribe = this.on(eventName, payload => {
      unsubscribe();
      callback(payload);
    });

    return unsubscribe;
  }

  off(eventName, callback) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) {
      return false;
    }

    const removed = callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  emit(eventName, payload) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) {
      return;
    }

    for (const callback of [...callbacks]) {
      try {
        callback(payload);
      } catch (error) {
        if (typeof console !== "undefined" &&
            typeof console.error === "function") {
          console.error(
            "[BXAPI] Event listener error:",
            error
          );
        }
      }
    }
  }

  /* =======================================================
     REQUEST MANAGEMENT
  ======================================================= */

  abortAll() {
    const count = this.activeRequests.size;

    for (const request of this.activeRequests.values()) {
      request.controller.abort();
    }

    return count;
  }

  abortRequest(id) {
    const request = this.activeRequests.get(id);

    if (!request) {
      return false;
    }

    request.controller.abort();

    return true;
  }

  getActiveRequests() {
    return Array.from(
      this.activeRequests.entries()
    ).map(([id, request]) => ({
      id,
      method: request.method,
      endpoint: request.endpoint,
      startedAt: request.startedAt,
      duration: Date.now() - request.startedAt
    }));
  }

  /* =======================================================
     STATUS
  ======================================================= */

  getStatus() {
    return {
      name: "BX API",
      version: "4.2.0",
      baseURL: this.baseURL,
      apiVersion: this.version,
      timeout: this.timeout,
      maxConcurrent: this.maxConcurrent,
      activeRequests: this.activeRequests.size,
      authenticated: Boolean(this.token),
      destroyed: this.destroyed,
      createdAt: this.createdAt
    };
  }

  /* =======================================================
     DESTROY
  ======================================================= */

  destroy() {
    if (this.destroyed) {
      return false;
    }

    this.abortAll();
    this.clearToken();

    this.destroyed = true;

    this.emit("destroy", {
      destroyed: true
    });

    this.listeners.clear();

    return true;
  }
}

/* =========================================================
   GLOBAL BROWSER INSTANCE
========================================================= */

let BXAPIInstance = null;

if (typeof window !== "undefined") {
  const existing = window.BXAPI;

  if (existing instanceof BXApi) {
    BXAPIInstance = existing;
  } else {
    const existingConfig = (
      existing &&
      typeof existing === "object"
    ) ? existing : {};

    BXAPIInstance = new BXApi({
      baseURL:
        existingConfig.baseURL ||
        window.BX_API_URL ||
        "/api",

      version:
        existingConfig.version ||
        "v1",

      timeout:
        existingConfig.timeout ||
        15000
    });

    if (
      typeof existingConfig.token === "string" &&
      existingConfig.token
    ) {
      BXAPIInstance.setToken(existingConfig.token);
    }
  }

  window.BXAPI = BXAPIInstance;
  window.$api = BXAPIInstance;
  window.BXApi = BXApi;
  window.BXApiError = BXApiError;
}

/* =========================================================
   COMMONJS EXPORTS
========================================================= */

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = BXApi;

  module.exports.BXApi = BXApi;
  module.exports.BXApiError = BXApiError;
  module.exports.version = "4.2.0";
}
