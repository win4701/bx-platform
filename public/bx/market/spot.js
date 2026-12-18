"use strict";

(() => {
  if (window.BLOXIO_SPOT) return;

  const $ = (id) => document.getElementById(id);

  const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const CONFIG = {
    endpoints: {
      order: "/market/order",
      market: "/market/market",
      cancel: "/market/cancel",
      orders: "/market/orders",
      balance: "/wallet/balance",
      trades: "/market/my-trades",
    },
    bxLaunchPrice: 2,
    bxAirdrop: {
      total: 50000000,
      phases: [
        { phase: 1, allocation: 25000000, price: 2 },
        { phase: 2, allocation: 25000000, price: 5 },
      ],
    },
    eubxEurPrice: 1,
    refreshInterval: 8000,
  };

  const SPOT = {
    initialized: false,
    submitting: false,
    cancelling: false,
    loadingBalance: false,
    pair: "BX_USDT",
    balance: null,
    openOrders: [],
    myTrades: [],
    listeners: [],
    heartbeat: null,

    init() {
      if (this.initialized) return true;
      this.initialized = true;
      this.pair = window.MARKET?.pair || this.pair;
      this.bind();
      this.refreshBalance();
      this.refreshOpenOrders(this.pair);
      this.startHeartbeat();
      this.dispatch("bloxio:spot-ready", { pair: this.pair });
      return true;
    },

    destroy() {
      this.initialized = false;
      clearInterval(this.heartbeat);
      this.listeners.forEach(({ event, handler }) => document.removeEventListener(event, handler));
      this.listeners = [];
    },

    bind() {
      this.on("bloxio:spot-submit", (event) => this.submitOrder(event.detail));
      this.on("bloxio:spot-cancel", (event) => this.cancelOrder(event.detail?.orderId));
      this.on("bloxio:market-pair-changed", (event) => {
        if (event.detail?.pair) this.pair = String(event.detail.pair).toUpperCase();
        this.refreshOpenOrders(this.pair);
      });
      this.on("bloxio:auth-changed", () => {
        this.refreshBalance();
        this.refreshOpenOrders(this.pair);
      });
    },

    on(event, handler) {
      document.addEventListener(event, handler);
      this.listeners.push({ event, handler });
    },

    dispatch(name, detail = {}) {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    },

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
          pair: String(order.pair).toUpperCase(),
          side: order.side,
          type: order.type,
          amount: number(order.amount),
          timeInForce: order.timeInForce || "GTC",
        };
        if (order.type === "limit") payload.price = number(order.price);
        if (order.takeProfit) payload.takeProfit = number(order.takeProfit);
        if (order.stopLoss) payload.stopLoss = number(order.stopLoss);

        const endpoint = order.type === "limit" ? CONFIG.endpoints.order : CONFIG.endpoints.market;
        const response = await this.apiPost(endpoint, payload);

        this.notify("Spot order submitted", "success");
        this.dispatch("bloxio:spot-submitted", { order: response.order || response, payload });

        await Promise.allSettled([this.refreshBalance(), this.refreshOpenOrders(payload.pair)]);
        return { ok: true, order: response.order || response };
      } catch (error) {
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
        await this.refreshOpenOrders(this.pair);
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
          pair: pair || this.pair || undefined,
        });
        this.notify("All orders cancelled", "success");
        await this.refreshOpenOrders(pair || this.pair);
        return { ok: true, response };
      } catch (error) {
        this.notify(error.message || "Cancel all failed", "error");
        return { ok: false, error: error.message };
      }
    },

    async refreshBalance() {
      if (this.loadingBalance || !this.isAuthenticated()) return null;
      this.loadingBalance = true;
      try {
        const data = await this.apiGet(CONFIG.endpoints.balance);
        this.balance = data;
        const [base, quote] = String(this.pair || "BX_USDT").split(/[_/:-]/);
        window.BLOXIO_SPOT_AVAILABLE_BALANCE = this.getAvailableBalance(data, quote || base || "USDT");
        this.dispatch("bloxio:spot-balance", { balance: data });
        return data;
      } catch {
        return null;
      } finally {
        this.loadingBalance = false;
      }
    },

    getAvailableBalance(data, asset) {
      if (!data || !asset) return 0;
      const wanted = String(asset).toUpperCase();
      if (Array.isArray(data)) {
        const found = data.find((item) =>
          String(item?.asset || item?.currency || "").toUpperCase() === wanted
        );
        return found ? number(found.available ?? found.free ?? found.balance) : 0;
      }
      if (typeof data === "object") {
        if (String(data.asset || data.currency || "").toUpperCase() === wanted) {
          return number(data.available ?? data.free ?? data.balance);
        }
        const entry = data[wanted];
        if (entry && typeof entry === "object") {
          return number(entry.available ?? entry.free ?? entry.balance);
        }
        if (typeof entry === "number") return number(entry);
      }
      return 0;
    },

    async refreshOpenOrders(pair = this.pair) {
      if (!this.isAuthenticated()) return [];
      try {
        const data = await this.apiGet(CONFIG.endpoints.orders, {
          pair: pair || undefined,
          status: "open",
        });
        this.openOrders = Array.isArray(data) ? data : [];
        this.dispatch("bloxio:spot-orders", { orders: this.openOrders });
        return this.openOrders;
      } catch {
        return [];
      }
    },

    startHeartbeat() {
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (document.hidden) return;
        this.refreshBalance();
        this.refreshOpenOrders(this.pair);
      }, CONFIG.refreshInterval);
    },

    notify(message, type = "info") {
      const status = $("marketStatus");
      if (status) {
        status.textContent = message;
        status.dataset.type = type;
        status.hidden = false;
      }
      this.dispatch("bloxio:spot-message", { message, type });
    },

    getState() {
      return {
        initialized: this.initialized,
        authenticated: this.isAuthenticated(),
        pair: this.pair,
        balance: this.balance,
        openOrders: [...this.openOrders],
        submitting: this.submitting,
        cancelling: this.cancelling,
        tokenomics: CONFIG,
      };
    },
  };

  window.BLOXIO_SPOT = SPOT;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => SPOT.init(), { once: true });
  } else {
    SPOT.init();
  }
})();
