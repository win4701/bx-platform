
"use strict";

/**
 * BXS Network — BX API
 * Version 3.0.0
 *
 * Central HTTP client for BXS Network modules.
 * Browser + CommonJS compatible.
 *
 * Existing API method names are preserved where possible.
 */

class BXApiError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "BXApiError";
    this.code = options.code || "API_ERROR";
    this.status = options.status ?? null;
    this.endpoint = options.endpoint ?? null;
    this.method = options.method ?? null;
    this.details = options.details ?? null;
    this.cause = options.cause;
  }
}

class BXApi {
  constructor(config = {}) {
    const browserURL =
      typeof window !== "undefined"
        ? window.BX_API_URL
        : null;

    this.baseURL = (
      config.baseURL ||
      browserURL ||
      "http://localhost:3000/api"
    ).replace(/\/+$/, "");

    this.version = String(config.version || "v1")
      .replace(/^\/+|\/+$/g, "");

    this.timeout = config.timeout ?? 15000;
    this.maxConcurrent = config.maxConcurrent ?? 10;
    this.credentials = config.credentials || "same-origin";

    this.headers = {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(config.headers || {})
    };

    this.token = null;
    this.destroyed = false;
    this.requestId = 0;
    this.activeRequests = new Map();
    this.listeners = new Map();

    if (config.token) {
      this.setToken(config.token);
    }
  }

  /* ==========================================
     CONFIGURATION
  ========================================== */

  configure(config = {}) {
    if (config.baseURL !== undefined) {
      if (
        typeof config.baseURL !== "string" ||
        !config.baseURL.trim()
      ) {
        throw new TypeError("Invalid API baseURL");
      }

      this.baseURL = config.baseURL.replace(/\/+$/, "");
    }

    if (config.version !== undefined) {
      this.version = String(config.version)
        .replace(/^\/+|\/+$/g, "");
    }

    if (config.timeout !== undefined) {
      if (
        !Number.isFinite(config.timeout) ||
        config.timeout <= 0
      ) {
        throw new TypeError("timeout must be positive");
      }

      this.timeout = config.timeout;
    }

    if (config.maxConcurrent !== undefined) {
      if (
        !Number.isInteger(config.maxConcurrent) ||
        config.maxConcurrent < 1
      ) {
        throw new TypeError("maxConcurrent must be positive");
      }

      this.maxConcurrent = config.maxConcurrent;
    }

    if (config.credentials !== undefined) {
      this.credentials = config.credentials;
    }

    if (config.headers) {
      this.headers = {
        ...this.headers,
        ...config.headers
      };
    }

    return this;
  }

  setToken(token) {
    this.token = token ? String(token) : null;
    return this;
  }

  clearToken() {
    this.token = null;
    return this;
  }

  setHeader(name, value) {
    if (!name || typeof name !== "string") {
      throw new TypeError("Header name is required");
    }

    const existing = Object.keys(this.headers).find(
      key => key.toLowerCase() === name.toLowerCase()
    );

    if (existing) {
      delete this.headers[existing];
    }

    if (value !== null && value !== undefined) {
      this.headers[name] = String(value);
    }

    return this;
  }

  /* ==========================================
     URL HELPERS
  ========================================== */

  buildURL(endpoint, query = null) {
    if (typeof endpoint !== "string" || !endpoint.trim()) {
      throw new TypeError("Endpoint must be a non-empty string");
    }

    const path = endpoint.replace(/^\/+/, "");

    const url =
      `${this.baseURL}/${this.version}/${path}`;

    if (!query) {
      return url;
    }

    const params = new URLSearchParams();

    if (query instanceof URLSearchParams) {
      query.forEach((value, key) => {
        params.append(key, value);
      });
    } else {
      for (const [key, value] of Object.entries(query)) {
        if (value === null || value === undefined) {
          continue;
        }

        if (Array.isArray(value)) {
          value.forEach(item => {
            if (item !== null && item !== undefined) {
              params.append(key, String(item));
            }
          });
        } else if (typeof value === "object") {
          params.set(key, JSON.stringify(value));
        } else {
          params.set(key, String(value));
        }
      }
    }

    const search = params.toString();

    return search ? `${url}?${search}` : url;
  }

  buildHeaders(customHeaders = {}) {
    const headers = {
      ...this.headers
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    for (const [name, value] of Object.entries(customHeaders)) {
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

    return headers;
  }

  /* ==========================================
     RESPONSE PARSING
  ========================================== */

  async parseResponse(response) {
    if (response.status === 204 || response.status === 205) {
      return null;
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      try {
        return await response.json();
      } catch (cause) {
        throw new BXApiError("Invalid JSON response", {
          code: "INVALID_JSON",
          status: response.status,
          cause
        });
      }
    }

    const text = await response.text();

    if (!text) {
      return null;
    }

    return text;
  }

  createError(data, options = {}) {
    const status = options.status ?? null;

    const rawMessage =
      data?.message ||
      data?.error?.message ||
      (typeof data?.error === "string" ? data.error : null) ||
      options.message ||
      (status
        ? `API request failed: HTTP ${status}`
        : "API request failed");

    return new BXApiError(String(rawMessage), {
      code:
        data?.code ||
        data?.error?.code ||
        options.code ||
        (status ? "HTTP_ERROR" : "NETWORK_ERROR"),
      status,
      endpoint: options.endpoint,
      method: options.method,
      details: data?.details ?? data?.errors ?? null,
      cause: options.cause
    });
  }

  /* ==========================================
     CORE REQUEST
  ========================================== */

  async request(method, endpoint, data = null, options = {}) {
    if (this.destroyed) {
      throw new BXApiError("API client has been destroyed", {
        code: "CLIENT_DESTROYED",
        endpoint,
        method
      });
    }

    if (typeof fetch !== "function") {
      throw new BXApiError("Fetch is unavailable", {
        code: "FETCH_UNAVAILABLE",
        endpoint,
        method
      });
    }

    const verb = String(method).toUpperCase();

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
      throw new TypeError(`Unsupported method: ${verb}`);
    }

    if (this.activeRequests.size >= this.maxConcurrent) {
      throw new BXApiError("Concurrent request limit reached", {
        code: "CONCURRENCY_LIMIT",
        endpoint,
        method: verb
      });
    }

    const id = ++this.requestId;
    const controller = new AbortController();

    const timeout = options.timeout ?? this.timeout;

    if (!Number.isFinite(timeout) || timeout < 0) {
      throw new TypeError("timeout must be zero or greater");
    }

    const externalSignal = options.signal;

    if (externalSignal?.aborted) {
      throw new BXApiError("Request was cancelled", {
        code: "REQUEST_ABORTED",
        endpoint,
        method: verb
      });
    }

    let timer = null;
    let timedOut = false;
    let externalAbortHandler = null;

    if (externalSignal) {
      externalAbortHandler = () => controller.abort();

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

    const startedAt = Date.now();

    this.activeRequests.set(id, {
      controller,
      method: verb,
      endpoint,
      startedAt
    });

    try {
      const url = this.buildURL(endpoint, options.query);

      const requestOptions = {
        method: verb,
        headers: this.buildHeaders(options.headers),
        credentials: options.credentials ?? this.credentials,
        signal: controller.signal
      };

      if (
        data !== null &&
        data !== undefined &&
        verb !== "GET" &&
        verb !== "HEAD"
      ) {
        if (
          typeof FormData !== "undefined" &&
          data instanceof FormData
        ) {
          const contentType = Object.keys(
            requestOptions.headers
          ).find(key => key.toLowerCase() === "content-type");

          if (contentType) {
            delete requestOptions.headers[contentType];
          }

          requestOptions.body = data;
        } else if (
          typeof Blob !== "undefined" &&
          data instanceof Blob
        ) {
          requestOptions.body = data;
        } else if (typeof data === "string") {
          requestOptions.body = data;
        } else {
          requestOptions.body = JSON.stringify(data);
        }
      }

      this.emit("request:start", {
        id,
        method: verb,
        endpoint
      });

      const response = await fetch(url, requestOptions);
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

  /* ==========================================
     AUTH
  ========================================== */

  login(data) {
    return this.post("/auth/login", data);
  }

  register(data) {
    return this.post("/auth/register", data);
  }

  logout() {
    return this.post("/auth/logout");
  }

  profile() {
    return this.get("/auth/profile");
  }

  /* ==========================================
     WALLET
  ========================================== */

  wallet(address) {
    return this.get(`/wallet/${encodeURIComponent(address)}`);
  }

  walletBalance(address) {
    return this.get(
      `/wallet/${encodeURIComponent(address)}/balance`
    );
  }

  walletHistory(address, query = {}) {
    return this.get(
      `/wallet/${encodeURIComponent(address)}/history`,
      query
    );
  }

  sendTransaction(data) {
    return this.post("/wallet/send", data);
  }

  /* ==========================================
     CHAIN — LEGACY API
  ========================================== */

  chainStatus() {
    return this.get("/chain/status");
  }

  latestBlock() {
    return this.get("/chain/latest-block");
  }

  blocks(limit = 20, query = {}) {
    return this.get("/chain/blocks", {
      ...query,
      limit
    });
  }

  transactions(limit = 20, query = {}) {
    return this.get("/chain/transactions", {
      ...query,
      limit
    });
  }

  /* ==========================================
     BX-CHAIN V3
  ========================================== */

  blockchain() {
    return this.get("/chain/blockchain");
  }

  chainInfo() {
    return this.get("/chain/info");
  }

  chainHealth() {
    return this.get("/chain/health");
  }

  blockByHeight(height) {
    return this.get(
      `/chain/blocks/${encodeURIComponent(height)}`
    );
  }

  blockByHash(hash) {
    return this.get(
      `/chain/blocks/hash/${encodeURIComponent(hash)}`
    );
  }

  transactionByHash(hash) {
    return this.get(
      `/chain/transactions/${encodeURIComponent(hash)}`
    );
  }

  submitChainTransaction(data) {
    return this.post("/chain/transactions", data);
  }

  mempool(query = {}) {
    return this.get("/chain/mempool", query);
  }

  validators(query = {}) {
    return this.get("/validators", query);
  }

  validator(address) {
    return this.get(
      `/validators/${encodeURIComponent(address)}`
    );
  }

  consensus() {
    return this.get("/chain/consensus");
  }

  genesis() {
    return this.get("/chain/genesis");
  }

  network() {
    return this.get("/chain/network");
  }

  peers(query = {}) {
    return this.get("/chain/peers", query);
  }

  synchronization() {
    return this.get("/chain/synchronization");
  }

  forks(query = {}) {
    return this.get("/chain/forks", query);
  }

  fork(id) {
    return this.get(`/chain/forks/${encodeURIComponent(id)}`);
  }

  checkpoints(query = {}) {
    return this.get("/chain/checkpoints", query);
  }

  checkpoint(id) {
    return this.get(
      `/chain/checkpoints/${encodeURIComponent(id)}`
    );
  }

  chainStatistics() {
    return this.get("/chain/statistics");
  }

  chainAnalytics(query = {}) {
    return this.get("/chain/analytics", query);
  }

  chainNotifications(query = {}) {
    return this.get("/chain/notifications", query);
  }

  markChainNotificationRead(id) {
    return this.patch(
      `/chain/notifications/${encodeURIComponent(id)}`,
      { read: true }
    );
  }

  /* ==========================================
     EXPLORER
  ========================================== */

  search(query) {
    return this.get(
      `/explorer/search/${encodeURIComponent(query)}`
    );
  }

  block(height) {
    return this.get(
      `/explorer/block/${encodeURIComponent(height)}`
    );
  }

  transaction(hash) {
    return this.get(
      `/explorer/tx/${encodeURIComponent(hash)}`
    );
  }

  contract(address) {
    return this.get(
      `/explorer/contract/${encodeURIComponent(address)}`
    );
  }

  /* ==========================================
     TOKEN
  ========================================== */

  deployToken(data) {
    return this.post("/deploy/token", data);
  }

  token(address) {
    return this.get(`/token/${encodeURIComponent(address)}`);
  }

  tokens(query = {}) {
    return this.get("/token/list", query);
  }

  /* ==========================================
     PROJECTS
  ========================================== */

  projects(query = {}) {
    return this.get("/projects", query);
  }

  project(id) {
    return this.get(`/projects/${encodeURIComponent(id)}`);
  }

  createProject(data) {
    return this.post("/projects", data);
  }

  /* ==========================================
     DAO
  ========================================== */

  daos(query = {}) {
    return this.get("/dao", query);
  }

  createDAO(data) {
    return this.post("/dao", data);
  }

  vote(data) {
    return this.post("/dao/vote", data);
  }

  proposals(query = {}) {
    return this.get("/dao/proposals", query);
  }

  /* ==========================================
     VALIDATORS / STAKING
  ========================================== */

  stake(data) {
    return this.post("/validators/stake", data);
  }

  /* ==========================================
     BRIDGE
  ========================================== */

  bridgeAssets() {
    return this.get("/bridge/assets");
  }

  bridgeRoutes() {
    return this.get("/bridge/routes");
  }

  bridgeTransfer(data) {
    return this.post("/bridge/transfer", data);
  }

  /* ==========================================
     IDENTITY
  ========================================== */

  identities(query = {}) {
    return this.get("/identity", query);
  }

  createIdentity(data) {
    return this.post("/identity", data);
  }

  domains(query = {}) {
    return this.get("/identity/domains", query);
  }

  registerDomain(data) {
    return this.post("/identity/domain", data);
  }

  /* ==========================================
     LAUNCHPAD
  ========================================== */

  launchpads(query = {}) {
    return this.get("/launchpad", query);
  }

  launchpad(id) {
    return this.get(`/launchpad/${encodeURIComponent(id)}`);
  }

  createLaunchpad(data) {
    return this.post("/launchpad", data);
  }

  /* ==========================================
     MONITORING
  ========================================== */

  networkStats() {
    return this.get("/monitoring/network");
  }

  nodes(query = {}) {
    return this.get("/monitoring/nodes", query);
  }

  services(query = {}) {
    return this.get("/monitoring/services", query);
  }

  /* ==========================================
     TREASURY
  ========================================== */

  treasury() {
    return this.get("/treasury");
  }

  treasuryHistory(query = {}) {
    return this.get("/treasury/history", query);
  }

  /* ==========================================
     MARKET
  ========================================== */

  market() {
    return this.get("/market");
  }

  pairs(query = {}) {
    return this.get("/market/pairs", query);
  }

  /* ==========================================
     HEALTH
  ========================================== */

  health() {
    return this.get("/health");
  }

  ping() {
    return this.get("/ping");
  }

  /* ==========================================
     EVENTS
  ========================================== */

  on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Callback must be a function");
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

    if (!callbacks) return false;

    const removed = callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }

    return removed;
  }

  emit(eventName, payload) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) return;

    for (const callback of callbacks) {
      try {
        callback(payload);
      } catch (error) {
        if (typeof console !== "undefined") {
          console.error("[BXAPI] Event listener error:", error);
        }
      }
    }
  }

  /* ==========================================
     REQUEST MANAGEMENT
  ========================================== */

  abortAll() {
    const count = this.activeRequests.size;

    for (const request of this.activeRequests.values()) {
      request.controller.abort();
    }

    return count;
  }

  abortRequest(id) {
    const request = this.activeRequests.get(id);

    if (!request) return false;

    request.controller.abort();

    return true;
  }

  getStatus() {
    return {
      name: "BX API",
      version: "3.0.0",
      baseURL: this.baseURL,
      apiVersion: this.version,
      timeout: this.timeout,
      maxConcurrent: this.maxConcurrent,
      activeRequests: this.activeRequests.size,
      authenticated: Boolean(this.token),
      destroyed: this.destroyed
    };
  }

  destroy() {
    this.abortAll();
    this.listeners.clear();
    this.clearToken();
    this.destroyed = true;
  }
}

/* ==========================================
   GLOBAL INSTANCE
========================================== */

let BXAPIInstance = null;

if (typeof window !== "undefined") {
  const existing = window.BXAPI;

  BXAPIInstance = new BXApi({
    baseURL:
      existing?.baseURL ||
      window.BX_API_URL ||
      "/api",
    version: existing?.version || "v1",
    timeout: existing?.timeout || 15000
  });

  if (existing?.token) {
    BXAPIInstance.setToken(existing.token);
  }

  window.BXAPI = BXAPIInstance;
  window.$api = BXAPIInstance;
  window.BXApi = BXApi;
  window.BXApiError = BXApiError;
}

/* ==========================================
   COMMONJS
========================================== */

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXApi;
  module.exports.BXApi = BXApi;
  module.exports.BXApiError = BXApiError;
}
