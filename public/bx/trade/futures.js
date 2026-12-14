/* =========================================================
   BLOXIO FUTURES ENGINE
   public/bx/futures.js
   - Perpetual contracts: orders, positions, margin, funding
   - Integrates with market.js (window.MARKET) and trade.js
   - Exposes window.BLOXIO_FUTURES
========================================================= */
"use strict";

(() => {
  if (window.BLOXIO_FUTURES) return; // already loaded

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

  const CONFIG = {
    endpoints: {
      order:        "/futures/order",
      market:       "/futures/market",
      cancel:       "/futures/cancel",
      cancelAll:    "/futures/cancel-all",
      positions:    "/futures/positions",
      orders:       "/futures/orders",
      balance:      "/futures/balance",
      funding:      "/futures/funding",
      openInterest: "/futures/open-interest",
      leverage:     "/futures/leverage",
      marginMode:   "/futures/margin-mode",
      adjustMargin: "/futures/margin",
    },
    refreshInterval: 8000,
    maxLeverage: 125,
    minLeverage: 1,
  };

  const FUTURES = {
    initialized: false,
    submitting: false,
    cancelling: false,
    loadingBalance: false,
    adjustingLeverage: false,

    /* Selected pair context */
    pair: null,
    leverage: 1,
    marginMode: "isolated",

    /* Account state */
    balance: null,
    positions: [],
    openOrders: [],

    /* Market info */
    funding: null,
    openInterest: 0,

    listeners: [],
    heartbeat: null,

    /* ---------- lifecycle ---------- */
    init() {
      if (this.initialized) return true;
      this.initialized = true;

      this.bind();
      this.syncFromMarket();
      this.refreshAll();

      console.log("[BLOXIO FUTURES] READY");
      this.dispatch("bloxio:futures-ready", {});
      return true;
    },

    destroy() {
      this.initialized = false;
      clearInterval(this.heartbeat);
      this.listeners.forEach(({ event, handler }) => {
        document.removeEventListener(event, handler);
      });
      this.listeners = [];
      console.log("[BLOXIO FUTURES] DESTROYED");
    },

    /* ---------- binding ---------- */
    bind() {
      this.on("bloxio:futures-submit", (event) => this.submitOrder(event.detail));
      this.on("bloxio:futures-cancel", (event) => this.cancelOrder(event.detail?.orderId));
      this.on("bloxio:futures-cancel-all", (event) => this.cancelAllOrders(event.detail?.pair));
      this.on("bloxio:futures-leverage-change", (event) => this.setLeverage(event.detail?.leverage));
      this.on("bloxio:futures-margin-mode-change", (event) => this.setMarginMode(event.detail?.marginMode));
      this.on("bloxio:market-pair-changed", (event) => {
        this.pair = event.detail?.pair || window.MARKET?.pair || null;
        this.refreshAll();
      });
      this.on("bloxio:auth-changed", () => this.refreshAll());

      this.startHeartbeat();
    },

    on(event, handler) {
      document.addEventListener(event, handler);
      this.listeners.push({ event, handler });
    },

    dispatch(name, detail = {}) {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    },

    /* ---------- market context ---------- */
    syncFromMarket() {
      if (window.MARKET) {
        this.pair = window.MARKET.pair || null;
      }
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
      this.notify("Login required to place a futures order", "warning");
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

      const leverage = number(order.leverage || this.leverage);
      if (leverage < CONFIG.minLeverage || leverage > CONFIG.maxLeverage) {
        throw new Error(`Leverage must be between ${CONFIG.minLeverage}x and ${CONFIG.maxLeverage}x`);
      }

      const marginMode = order.marginMode || this.marginMode;
      if (!["isolated", "cross"].includes(marginMode)) throw new Error("INVALID_MARGIN_MODE");

      const tif = order.timeInForce || "GTC";
      if (!["GTC", "IOC", "FOK", "PostOnly"].includes(tif)) throw new Error("INVALID_TIF");

      return true;
    },

    /* ---------- leverage / margin mode ---------- */
    async setLeverage(leverage) {
      if (this.adjustingLeverage) return { ok: false, error: "BUSY" };
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };

      const value = number(leverage);
      if (value < CONFIG.minLeverage || value > CONFIG.maxLeverage) {
        this.notify("Invalid leverage", "error");
        return { ok: false, error: "INVALID_LEVERAGE" };
      }
      if (!this.pair) {
        this.notify("No pair selected", "error");
        return { ok: false, error: "NO_PAIR" };
      }

      this.adjustingLeverage = true;
      try {
        const response = await this.apiPost(CONFIG.endpoints.leverage, {
          pair: this.pair,
          leverage: value,
        });
        this.leverage = value;
        this.notify(`Leverage updated to ${value}x`, "success");
        this.dispatch("bloxio:futures-leverage-updated", { leverage: value, response });
        return { ok: true, leverage: value };
      } catch (error) {
        this.notify(error.message || "Leverage update failed", "error");
        return { ok: false, error: error.message };
      } finally {
        this.adjustingLeverage = false;
      }
    },

    async setMarginMode(marginMode) {
      if (this.adjustingLeverage) return { ok: false, error: "BUSY" };
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };

      const value = String(marginMode || "").toLowerCase();
      if (!["isolated", "cross"].includes(value)) {
        this.notify("Invalid margin mode", "error");
        return { ok: false, error: "INVALID_MARGIN_MODE" };
      }
      if (!this.pair) {
        this.notify("No pair selected", "error");
        return { ok: false, error: "NO_PAIR" };
      }

      this.adjustingLeverage = true;
      try {
        const response = await this.apiPost(CONFIG.endpoints.marginMode, {
          pair: this.pair,
          marginMode: value,
        });
        this.marginMode = value;
        this.notify(`Margin mode: ${value}`, "success");
        this.dispatch("bloxio:futures-margin-mode-updated", { marginMode: value, response });
        return { ok: true, marginMode: value };
      } catch (error) {
        this.notify(error.message || "Margin mode update failed", "error");
        return { ok: false, error: error.message };
      } finally {
        this.adjustingLeverage = false;
      }
    },

    /* ---------- order placement ---------- */
    async submitOrder(order) {
      if (this.submitting) return { ok: false, error: "BUSY" };
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };

      try {
        this.validateOrder(order);
      } catch (error) {
        this.notify(error.message, "error");
        this.dispatch("bloxio:futures-error", { error: error.message });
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
          leverage: number(order.leverage || this.leverage),
          marginMode: order.marginMode || this.marginMode,
          timeInForce: order.timeInForce || "GTC",
        };
        if (order.type === "limit") payload.price = number(order.price);

        const endpoint = order.type === "limit" ? CONFIG.endpoints.order : CONFIG.endpoints.market;
        const response = await this.apiPost(endpoint, payload);

        this.notify("Futures order submitted", "success");
        this.dispatch("bloxio:futures-submitted", {
          order: response.order || response,
          payload,
        });

        await Promise.allSettled([
          this.refreshBalance(),
          this.refreshPositions(),
          this.refreshOpenOrders(),
        ]);
        return { ok: true, order: response.order || response };
      } catch (error) {
        console.error("[FUTURES ORDER]", error);
        const message = error.message || "Order submission failed";
        this.notify(message, "error");
        this.dispatch("bloxio:futures-error", { error: message });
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
        this.dispatch("bloxio:futures-cancelled", { orderId: id });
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
        const response = await this.apiPost(CONFIG.endpoints.cancelAll, {
          pair: pair || this.pair || undefined,
        });
        this.notify("All orders cancelled", "success");
        await this.refreshOpenOrders();
        return { ok: true, response };
      } catch (error) {
        this.notify(error.message || "Cancel all failed", "error");
        return { ok: false, error: error.message };
      }
    },

    async closePosition(positionId) {
      if (!this.requireAuth()) return { ok: false, error: "UNAUTHENTICATED" };
      const id = String(positionId || "").trim();
      if (!id) {
        this.notify("Invalid position ID", "error");
        return { ok: false, error: "INVALID_POSITION_ID" };
      }
      try {
        const response = await this.apiPost("/futures/position/close", { positionId: id });
        this.notify("Position closed", "success");
        await this.refreshPositions();
        return { ok: true, response };
      } catch (error) {
        this.notify(error.message || "Close failed", "error");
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
        window.BLOXIO_FUTURES_AVAILABLE_BALANCE = this.getAvailableBalance(data);
        this.dispatch("bloxio:futures-balance", { balance: data });
        return data;
      } catch (error) {
        console.warn("[FUTURES BALANCE]", error);
        return null;
      } finally {
        this.loadingBalance = false;
      }
    },

    getAvailableBalance(data) {
      if (!data) return 0;
      return number(
        data.availableMargin ??
        data.available ??
        data.availableBalance ??
        data.free ??
        data.balance
      );
    },

    getTotalEquity(data) {
      if (!data) return 0;
      return number(
        data.totalEquity ??
        data.equity ??
        data.walletBalance ??
        data.balance
      );
    },

    /* ---------- positions ---------- */
    async refreshPositions() {
      if (!this.isAuthenticated()) return [];
      try {
        const data = await this.apiGet(CONFIG.endpoints.positions, {
          pair: this.pair || undefined,
        });
        this.positions = Array.isArray(data) ? data : [];
        this.dispatch("bloxio:futures-positions", { positions: this.positions });
        return this.positions;
      } catch (error) {
        console.warn("[FUTURES POSITIONS]", error);
        return [];
      }
    },

    /* ---------- open orders ---------- */
    async refreshOpenOrders() {
      if (!this.isAuthenticated()) return [];
      try {
        const data = await this.apiGet(CONFIG.endpoints.orders, {
          pair: this.pair || undefined,
          status: "open",
        });
        this.openOrders = Array.isArray(data) ? data : [];
        this.dispatch("bloxio:futures-orders", { orders: this.openOrders });
        return this.openOrders;
      } catch (error) {
        console.warn("[FUTURES ORDERS]", error);
        return [];
      }
    },

    /* ---------- market info ---------- */
    async refreshFunding() {
      if (!this.pair) return null;
      try {
        const data = await this.apiGet(CONFIG.endpoints.funding, { pair: this.pair });
        this.funding = data;
        this.dispatch("bloxio:futures-funding", { funding: data });
        return data;
      } catch (error) {
        console.warn("[FUTURES FUNDING]", error);
        return null;
      }
    },

    async refreshOpenInterest() {
      if (!this.pair) return 0;
      try {
        const data = await this.apiGet(CONFIG.endpoints.openInterest, { pair: this.pair });
        this.openInterest = number(data?.openInterest ?? data);
        this.dispatch("bloxio:futures-open-interest", { openInterest: this.openInterest });
        return this.openInterest;
      } catch (error) {
        console.warn("[FUTURES OI]", error);
        return 0;
      }
    },

    /* ---------- bulk refresh ---------- */
    async refreshAll() {
      await Promise.allSettled([
        this.refreshBalance(),
        this.refreshPositions(),
        this.refreshOpenOrders(),
        this.refreshFunding(),
        this.refreshOpenInterest(),
      ]);
    },

    /* ---------- helpers ---------- */
    calcRequiredMargin(amount, price, leverage) {
      const a = number(amount);
      const p = number(price);
      const l = number(leverage || this.leverage);
      if (a <= 0 || p <= 0 || l <= 0) return 0;
      return (a * p) / l;
    },

    calcLiquidationPrice(side, entryPrice, leverage, marginMode = "isolated") {
      const entry = number(entryPrice);
      const l = number(leverage);
      if (entry <= 0 || l <= 0) return 0;
      const maintenanceMargin = 0.005; // 0.5%
      if (side === "buy") {
        return entry * (1 - 1 / l + maintenanceMargin);
      }
      return entry * (1 + 1 / l - maintenanceMargin);
    },

    /* ---------- heartbeat ---------- */
    startHeartbeat() {
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (document.hidden) return;
        this.refreshAll();
      }, CONFIG.refreshInterval);
    },

    /* ---------- notify ---------- */
    notify(message, type = "info") {
      console[type === "error" ? "error" : "log"]("[FUTURES]", message);
      const status = $("marketStatus");
      if (status) {
        status.textContent = message;
        status.dataset.type = type;
        status.hidden = false;
      }
      this.dispatch("bloxio:futures-message", { message, type });
    },

    /* ---------- state ---------- */
    getState() {
      return {
        initialized: this.initialized,
        authenticated: this.isAuthenticated(),
        pair: this.pair,
        leverage: this.leverage,
        marginMode: this.marginMode,
        balance: this.balance,
        positions: [...this.positions],
        openOrders: [...this.openOrders],
        funding: this.funding,
        openInterest: this.openInterest,
        submitting: this.submitting,
        cancelling: this.cancelling,
      };
    },
  };

  window.BLOXIO_FUTURES = FUTURES;

  function boot() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => FUTURES.init(), { once: true });
    } else {
      FUTURES.init();
    }
  }
  boot();
})();
