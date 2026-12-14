/* =========================================================
   BLOXIO SPOT ENGINE
   public/bx/spot.js
   - Spot order placement, cancellation, balance query
   - Integrates with market.js (window.MARKET) and trade.js
   - Exposes window.BLOXIO_SPOT
========================================================= */
"use strict";

(() => {
  if (window.BLOXIO_SPOT) return; // already loaded

  const $ = (id) => document.getElementById(id);

  const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const format = (value, digits = 8) =>
    number(value).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    });

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
    })[char]);

  const CONFIG = {
    endpoints: {
      order:   "/market/order",
      market:  "/market/market",
      cancel:  "/market/cancel",
      orders:  "/market/orders",
      balance: "/wallet/balance",
      trades:  "/market/my-trades",
    },
    refreshInterval: 8000,
    maxRetries: 2,
  };

  const SPOT = {
    initialized: false,
    submitting: false,
    cancelling: false,
    loadingBalance: false,

    balance: null,
    openOrders: [],
    myTrades: [],

    listeners: [],
    heartbeat: null,

    /* ---------- lifecycle ---------- */
    init() {
      if (this.initialized) return true;
      this.initialized = true;

      this.bind();
      this.refreshBalance();
      this.refreshOpenOrders();
      this.startHeartbeat();

      console.log("[BLOXIO SPOT] READY");
      this.dispatch("bloxio:spot-ready", {});
      return true;
    },

    destroy() {
      this.initialized = false;
      clearInterval(this.heartbeat);
      this.listeners.forEach(({ event, handler }) => {
        document.removeEventListener(event, handler);
      });
      this.listeners = [];
      console.log("[BLOXIO SPOT] DESTROYED");
    },

    /* ---------- binding ---------- */
    bind() {
      this.on("bloxio:spot-submit", (event) => this.submitOrder(event.detail));
      this.on("bloxio:spot-cancel", (event) => this.cancelOrder(event.detail?.orderId));
      this.on("bloxio:auth-changed", () => {
        this.refreshBalance();
        this.refreshOpenOrders();
      });
    },

    on(event, handler) {
      document.addEventListener(event, handler);
      this.listeners.push({ event, handler });
    },

    dispatch(name, detail = {}) {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    },

    /* ---------- auth ---------- */
    isAuthenticated() {
      if (window.AUTH?.state?.authenticated === true) return true;
      try {
        return Boolean(
          window.API?.token?.() ||
          localStorage.getItem("accessToken") ||
          localStorage.getItem("token")
        );
      } catch {
        return false;
      }
    },

    requireAuth() {
      if (this.isAuthenticated()) return true;
      this.notify("Login required to place an order", "warning");
      if (window.AUTH?.openAuth) window.AUTH.openAuth("login");
      else if (window.AUTH?.showAuth) window.AUTH.showAuth("login");
      else $("headerLoginBtn")?.click();
      return false;
    },

    /* ---------- API ---------- */
    async apiGet(endpoint, params = {}) {
      if (!window.API?.get) throw new Error("API_UNAVAILABLE");
      const query = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) query.set(key, String(value));
      });
      const url = endpoint + (query.toString() ? "?" + query.toString() : "");
      const response = await window.API.get(url, { auth: true, cache: false });
      return this.unwrap(response);
    },

    async apiPost(endpoint, body) {
      if (!window.API?.post) throw new Error("API_UNAVAILABLE");
      const response = await window.API.post(endpoint, body, { auth: true, cache: false });
      return this.unwrap(response);
    },

    unwrap(response) {
      if (!response || typeof response !== "object") throw new Error("INVALID_SERVER_RESPONSE");
      if (response.error) {
        const message = typeof response.error === "string" ? response.error : response.error.message;
        throw new Error(message || "REQUEST_FAILED");
      }
      if (response.success === false) throw new Error(response.message || "REQUEST_FAILED");
      return response.data !== undefined ? response.data : response;
    },

    /* ---------- validation ---------- */
    validateOrder(order) {
      if (!order || typeof order !== "object") throw new Error("INVALID_ORDER");
      if (!order.pair) throw new Error("PAIR_REQUIRED");
      if (!["buy", "sell"].includes(order.side)) throw new Error("INVALID_SIDE");
      if (!["limit", "market"].includes(order.type)) throw new Error("INVALID_ORDER_TYPE");

      const amount = number(order.amount);
      if (amount <= 0) throw new Error("INVALID_AMOUNT");

      if (order.type === "limit") {
        const price = number(order.price);
        if (price <= 0) throw new Error("INVALID_PRICE");
      }

      const tif = order.timeInForce || "GTC";
      if (!["GTC", "IOC", "FOK"].includes(tif)) throw new Error("INVALID_TIF");

      return true;
    },

    /* ---------- order placement ---------- */
    async submitOrder(order) {
      if (this.submitting) return { ok: false, error: "BUSY" };
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };

      try {
        this.validateOrder(order);
      } catch (error) {
        this.notify(error.message, "error");
        this.dispatch("bloxio:spot-error", { error: error.message });
        return { ok: false, error: error.message };
      }

      const button = $("actionBtn");
      this.submitting = true;
      if (button) {
        button.dataset.previousText = button.textContent;
        button.disabled = true;
        button.textContent = "Placing…";
      }

      try {
        const payload = {
          pair: order.pair,
          side: order.side,
          type: order.type,
          amount: number(order.amount),
          timeInForce: order.timeInForce || "GTC",
        };
        if (order.type === "limit") payload.price = number(order.price);

        const endpoint = order.type === "limit" ? CONFIG.endpoints.order : CONFIG.endpoints.market;
        const response = await this.apiPost(endpoint, payload);

        this.notify("Spot order submitted", "success");
        this.dispatch("bloxio:spot-submitted", { order: response.order || response, payload });

        await Promise.allSettled([this.refreshBalance(), this.refreshOpenOrders()]);
        return { ok: true, order: response.order || response };
      } catch (error) {
        console.error("[SPOT ORDER]", error);
        const message = error.message || "Order submission failed";
        this.notify(message, "error");
        this.dispatch("bloxio:spot-error", { error: message });
        return { ok: false, error: message };
      } finally {
        this.submitting = false;
        if (button) {
          button.disabled = false;
          button.textContent = button.dataset.previousText || "PLACE ORDER";
        }
      }
    },

    /* ---------- cancellation ---------- */
    async cancelOrder(orderId) {
      if (this.cancelling) return { ok: false, error: "BUSY" };
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };

      const id = Number(orderId);
      if (!Number.isInteger(id) || id <= 0) {
        this.notify("Invalid order ID", "error");
        return { ok: false, error: "INVALID_ORDER_ID" };
      }

      this.cancelling = true;
      try {
        const response = await this.apiPost(CONFIG.endpoints.cancel, { orderId: id });
        this.notify("Order cancelled", "success");
        this.dispatch("bloxio:spot-cancelled", { orderId: id });
        await this.refreshOpenOrders();
        return { ok: true, response };
      } catch (error) {
        this.notify(error.message || "Cancel failed", "error");
        return { ok: false, error: error.message };
      } finally {
        this.cancelling = false;
      }
    },

    async cancelAllOrders(pair) {
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };
      try {
        const response = await this.apiPost(CONFIG.endpoints.cancel, {
          all: true,
          pair: pair || undefined,
        });
        this.notify("All orders cancelled", "success");
        await this.refreshOpenOrders();
        return { ok: true, response };
      } catch (error) {
        this.notify(error.message || "Cancel all failed", "error");
        return { ok: false, error: error.message };
      }
    },

    /* ---------- balance ---------- */
    async refreshBalance() {
      if (this.loadingBalance || !this.isAuthenticated()) return null;
      this.loadingBalance = true;
      try {
        const data = await this.apiGet(CONFIG.endpoints.balance);
        this.balance = data;
        window.BLOXIO_SPOT_AVAILABLE_BALANCE = this.getAvailableBalance(data);
        this.dispatch("bloxio:spot-balance", { balance: data });
        return data;
      } catch (error) {
        console.warn("[SPOT BALANCE]", error);
        return null;
      } finally {
        this.loadingBalance = false;
      }
    },

    getAvailableBalance(data, asset) {
      if (!data) return 0;
      if (Array.isArray(data)) {
        const wanted = String(asset || "").toUpperCase();
        const found = data.find((item) =>
          String(item.asset || item.currency || "").toUpperCase() === wanted
        );
        if (found) return number(found.available ?? found.free ?? found.balance);
        // Never aggregate different assets into one spendable balance.
        // Callers must request a specific asset (BTC, USDT, etc.).
        return 0;
      }
      if (typeof data === "object") {
        return number(data.available ?? data.free ?? data.balance);
      }
      return 0;
    },

    /* ---------- open orders ---------- */
    async refreshOpenOrders(pair) {
      if (!this.isAuthenticated()) return [];
      try {
        const data = await this.apiGet(CONFIG.endpoints.orders, {
          pair: pair || undefined,
          status: "open",
        });
        this.openOrders = Array.isArray(data) ? data : [];
        this.dispatch("bloxio:spot-orders", { orders: this.openOrders });
        return this.openOrders;
      } catch (error) {
        console.warn("[SPOT ORDERS]", error);
        return [];
      }
    },

    /* ---------- heartbeat ---------- */
    startHeartbeat() {
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (document.hidden) return;
        this.refreshBalance();
        this.refreshOpenOrders();
      }, CONFIG.refreshInterval);
    },

    /* ---------- notify ---------- */
    notify(message, type = "info") {
      console[type === "error" ? "error" : "log"]("[SPOT]", message);
      const status = $("marketStatus");
      if (status) {
        status.textContent = message;
        status.dataset.type = type;
        status.hidden = false;
      }
      this.dispatch("bloxio:spot-message", { message, type });
    },

    /* ---------- state ---------- */
    getState() {
      return {
        initialized: this.initialized,
        authenticated: this.isAuthenticated(),
        balance: this.balance,
        openOrders: [...this.openOrders],
        submitting: this.submitting,
        cancelling: this.cancelling,
      };
    },
  };

  window.BLOXIO_SPOT = SPOT;

  function boot() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => SPOT.init(), { once: true });
    } else {
      SPOT.init();
    }
  }
  boot();
})();
